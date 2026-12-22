import "server-only";
import { askEngine } from "@/lib/engines";
import type { Engine } from "@/lib/engines/types";
import { toLlmError } from "@/lib/llm";
import { bumpCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { readAnswer } from "./extract";
import { linksDomain, mentionsName, type Citation } from "./match";
import { buildReport } from "./report";
import { rollupCompetitors, rollupSources } from "./rollup";
import { computeScore } from "./score";

const BATCH = 4;
const ENGINE_TIMEOUT_MS = 45_000;
const MAX_ATTEMPTS = 2; // first try + one retry

export type BusinessRow = {
  id: string;
  owner_id: string | null;
  name: string;
  aliases: string[];
  domain: string | null;
  website: string | null;
  city: string;
  region: string | null;
  country: string | null;
  category: string;
  services: string[];
  phone: string | null;
};

type AnswerRow = {
  id: string;
  engine: Engine;
  question_no: number;
  question: string;
  attempts: number;
};

export type StepResult = {
  status: string;
  approved: boolean; // false = waiting for the user to review the questions
  total: number;
  completed: number;
  perEngine: Record<Engine, { done: number; total: number; named: number }>;
  namedSoFar: number;
  newest: { engine: Engine; question: string; text: string; mentioned: boolean | null; names: string[] } | null;
  answers: { engine: Engine; question: string; questionNo: number; status: string; hit: boolean; rank: number | null }[];
};

/**
 * Work through a scan's pending answers in batches of 4 until the time budget
 * is used. State lives in the database, so any later call carries on.
 * A batch only starts while inside `budgetMs`; each engine call is capped so
 * the whole call ends before `hardLimitMs`.
 */
export async function runPendingAnswers(scanId: string, budgetMs: number, hardLimitMs = budgetMs + 30_000): Promise<StepResult> {
  const db = supabaseAdmin();
  const t0 = Date.now();

  const scan = await db.from("scans").select("id, status, kind, business_id, started_at, approved_at").eq("id", scanId).single();
  if (scan.error) throw scan.error;
  if (["done", "partial", "failed"].includes(scan.data.status)) return progress(scanId);
  if (!scan.data.approved_at) return progress(scanId); // questions not reviewed yet: no engine calls

  const biz = await db.from("businesses").select("*").eq("id", scan.data.business_id).single<BusinessRow>();
  if (biz.error) throw biz.error;

  if (scan.data.status === "queued") {
    await db.from("scans").update({ status: "running", started_at: new Date().toISOString() }).eq("id", scanId).eq("status", "queued");
  }

  while (Date.now() - t0 < budgetMs) {
    const claimed = await db.rpc("claim_answers", { p_scan_id: scanId, p_limit: BATCH });
    if (claimed.error) throw claimed.error;
    const batch = (claimed.data ?? []) as AnswerRow[];
    if (batch.length === 0) break;

    const remaining = hardLimitMs - (Date.now() - t0) - 12_000; // leave time for extraction + writes
    const timeout = Math.max(10_000, Math.min(ENGINE_TIMEOUT_MS, remaining));
    await Promise.all(batch.map((a) => runOne(a, biz.data, timeout)));
  }

  await maybeFinalize(scanId, biz.data);
  return progress(scanId);
}

async function runOne(a: AnswerRow, biz: BusinessRow, timeoutMs: number) {
  const db = supabaseAdmin();
  try {
    await bumpCounter(keys.spend());
    const raw = await askEngine(a.engine, a.question, { city: biz.city, region: biz.region, country: biz.country }, AbortSignal.timeout(timeoutMs));
    if (!raw.text.trim()) throw new Error("Empty answer");
    // Save the raw answer as soon as it arrives; the live card reads it.
    await db.from("answers").update({ text: raw.text, citations: raw.citations, latency_ms: raw.latencyMs }).eq("id", a.id);

    const reading = await readAnswer(raw.text, raw.citations, { name: biz.name, aliases: biz.aliases, domain: biz.domain, online: !biz.city });
    await db
      .from("answers")
      .update({
        status: "done",
        mentioned: reading.mentioned,
        linked: reading.linked,
        rank: reading.rank,
        businesses: reading.businesses,
        disagreement: reading.disagreement,
        error: null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", a.id);
  } catch (e) {
    const err = toLlmError(e, `answer_${a.engine}`);
    const message = `${err.kind}: ${e instanceof Error ? e.message : String(e)}`;
    // Refusals and request errors fail the same way again: don't queue a retry.
    const final = a.attempts >= MAX_ATTEMPTS || err.kind === "refused" || err.kind === "bad_request";
    if (final) console.error(`[answers] ${a.id} failed for good:`, message);
    await db
      .from("answers")
      .update({
        status: final ? "failed" : "pending", // pending = retried by the next call
        error: message.slice(0, 500),
        claimed_at: null,
        finished_at: final ? new Date().toISOString() : null,
      })
      .eq("id", a.id);
  }
}

type FinalAnswer = {
  status: "pending" | "running" | "done" | "failed";
  mentioned: boolean | null;
  linked: boolean | null;
  businesses: { name: string; domain: string | null }[];
  citations: Citation[];
};

/** When every answer has settled: score, roll up, build the report. Leased so one worker does it. */
async function maybeFinalize(scanId: string, biz: BusinessRow) {
  const db = supabaseAdmin();
  const open = await db.from("answers").select("id", { count: "exact", head: true }).eq("scan_id", scanId).in("status", ["pending", "running"]);
  if ((open.count ?? 1) > 0) return;

  const leaseCutoff = new Date(Date.now() - 120_000).toISOString();
  const lease = await db
    .from("scans")
    .update({ finalizing_at: new Date().toISOString() })
    .eq("id", scanId)
    .is("finished_at", null)
    .or(`finalizing_at.is.null,finalizing_at.lt.${leaseCutoff}`)
    .select("id, kind, business_id")
    .maybeSingle();
  if (!lease.data) return; // someone else is finalizing, or it's done

  // Re-read the business: the name may have been corrected after early answers ran.
  const fresh = await db.from("businesses").select("name, aliases, domain").eq("id", biz.id).single();
  if (fresh.data) biz = { ...biz, ...fresh.data };

  const all = await db.from("answers").select("id, status, text, mentioned, linked, businesses, citations").eq("scan_id", scanId);
  const answers = (all.data ?? []) as (FinalAnswer & { id: string; text: string | null })[];
  for (const a of answers) {
    if (a.status !== "done" || !a.text) continue;
    const m = mentionsName(a.text, biz.name, biz.aliases);
    const l = linksDomain(a.text, a.citations, biz.domain);
    if (m !== a.mentioned || l !== a.linked) {
      a.mentioned = m;
      a.linked = l;
      await db.from("answers").update({ mentioned: m, linked: l }).eq("id", a.id);
    }
  }
  const s = computeScore(answers);
  const done = answers.filter((a) => a.status === "done");
  const self = { name: biz.name, aliases: biz.aliases, domain: biz.domain };

  const competitors = rollupCompetitors(done, self);
  const competitorDomains = competitors.map((c) => c.domain).filter((d): d is string => !!d);
  const sources = rollupSources(done, biz.domain, competitorDomains).filter((r) => !r.is_self);

  await db.from("scan_competitors").delete().eq("scan_id", scanId);
  await db.from("scan_sources").delete().eq("scan_id", scanId);
  if (competitors.length) await db.from("scan_competitors").insert(competitors.slice(0, 30).map((c) => ({ scan_id: scanId, ...c })));
  if (sources.length) {
    await db.from("scan_sources").insert(
      sources.slice(0, 30).map(({ is_self: _s, ...r }) => ({ scan_id: scanId, ...r })),
    );
  }

  if (lease.data.kind === "full" && done.length > 0) {
    try {
      await buildReport(scanId, biz, done);
    } catch (e) {
      console.error("buildReport failed", scanId, e);
    }
  }

  const failed = answers.filter((a) => a.status === "failed").length;
  const status = done.length === 0 ? "failed" : failed > 0 ? "partial" : "done";
  await db
    .from("scans")
    .update({
      status,
      completed: answers.length,
      score: s.score,
      mentions: s.mentions,
      links: s.links,
      answered: s.answered,
      finished_at: new Date().toISOString(),
    })
    .eq("id", scanId);
}

/** Progress summary for the scan page's live card. */
export async function progress(scanId: string): Promise<StepResult> {
  const db = supabaseAdmin();
  const [scan, rows] = await Promise.all([
    db.from("scans").select("status, total, approved_at").eq("id", scanId).single(),
    db.from("answers").select("engine, question, question_no, status, text, mentioned, linked, rank, businesses, finished_at").eq("scan_id", scanId).order("question_no"),
  ]);
  const answers = rows.data ?? [];
  const perEngine = {
    chatgpt: { done: 0, total: 0, named: 0 },
    gemini: { done: 0, total: 0, named: 0 },
  } as StepResult["perEngine"];
  let completed = 0;
  let named = 0;
  for (const a of answers) {
    const e = perEngine[a.engine as Engine];
    e.total++;
    if (a.status === "done" || a.status === "failed") {
      e.done++;
      completed++;
    }
    if (a.status === "done" && (a.mentioned || a.linked)) {
      e.named++;
      named++;
    }
  }
  const newestRow = answers
    .filter((a) => a.status === "done" && a.text)
    .sort((x, y) => String(y.finished_at).localeCompare(String(x.finished_at)))[0];
  return {
    status: scan.data?.status ?? "failed",
    approved: !!scan.data?.approved_at,
    total: scan.data?.total ?? answers.length,
    completed,
    perEngine,
    namedSoFar: named,
    newest: newestRow
      ? {
          engine: newestRow.engine as Engine,
          question: newestRow.question,
          text: String(newestRow.text).slice(0, 700),
          mentioned: newestRow.mentioned || newestRow.linked,
          names: ((newestRow.businesses ?? []) as { name: string }[]).map((b) => b.name),
        }
      : null,
    answers: answers.map((a) => ({
      engine: a.engine as Engine,
      question: a.question,
      questionNo: a.question_no,
      status: a.status,
      hit: a.status === "done" && !!(a.mentioned || a.linked),
      rank: a.rank,
    })),
  };
}

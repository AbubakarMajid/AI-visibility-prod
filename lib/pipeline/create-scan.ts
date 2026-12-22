import "server-only";
import { activeEngines } from "@/lib/engines";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CustomQuestions, FREE_QUESTIONS, FULL_QUESTIONS, getQuestionSet, questionsHash, type ThemeSource } from "./questions";
import type { ParsedLocation } from "./location";

export type ScanBusiness = {
  id: string;
  category: string;
  city: string;
  region: string | null;
  country: string | null;
  services: string[];
  domain?: string | null;
  custom_questions?: unknown;
};

function locOf(b: ScanBusiness, display?: string): ParsedLocation {
  return { city: b.city ?? "", region: b.region, country: b.country, display: display ?? [b.city, b.region, b.country].filter(Boolean).join(", ") };
}

/**
 * The questions a scan asks. Full scans use the owner's edited list when there
 * is one; otherwise (and for free checks) the shared set for category + city.
 */
export async function questionsFor(b: ScanBusiness, kind: "free" | "full", locDisplay?: string): Promise<{ setId: string | null; questions: string[] }> {
  const custom = kind === "full" ? CustomQuestions.safeParse(b.custom_questions) : null;
  if (custom?.success) return { setId: null, questions: custom.data };
  const set = await getQuestionSet(b.category, locOf(b, locDisplay), b.services, b.domain, async () => {
    // Only read when a new question set is written: the themes step uses what we read from the site.
    const { data } = await supabaseAdmin().from("businesses").select("name, website, site_facts").eq("id", b.id).maybeSingle();
    if (!data) return null;
    const f = (data.site_facts ?? null) as ThemeSource["facts"];
    return { name: data.name, website: data.website, facts: f };
  });
  return { setId: set.id, questions: set.questions.slice(0, kind === "free" ? FREE_QUESTIONS : FULL_QUESTIONS).map((q) => q.q) };
}

/** A full scan for this business is already queued or running (unique index). */
export class ScanInProgressError extends Error {
  constructor() {
    super("A full scan is already running for this business");
  }
}

const REUSE_WINDOW_MS = 24 * 3600 * 1000;
const COPIED = "text, citations, mentioned, linked, rank, businesses, disagreement, latency_ms, finished_at";

/**
 * Answers from the business's recent free check that a first full scan can
 * keep instead of asking again: same engine + same question, done, < 24 h old,
 * and no full scan since. Weekly re-scans always ask fresh.
 */
async function reusableFreeAnswers(businessId: string) {
  const db = supabaseAdmin();
  const free = await db.from("scans").select("id, finished_at").eq("business_id", businessId).eq("kind", "free").eq("status", "done")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!free.data?.finished_at || Date.now() - Date.parse(free.data.finished_at) > REUSE_WINDOW_MS) return new Map<string, Record<string, unknown>>();
  const later = await db.from("scans").select("id", { count: "exact", head: true }).eq("business_id", businessId).eq("kind", "full").gte("created_at", free.data.finished_at);
  if ((later.count ?? 0) > 0) return new Map<string, Record<string, unknown>>();
  const { data } = await db.from("answers").select(`engine, question, ${COPIED}`).eq("scan_id", free.data.id).eq("status", "done");
  const out = new Map<string, Record<string, unknown>>();
  for (const a of (data ?? []) as Record<string, unknown>[]) {
    const { engine, question, ...rest } = a;
    out.set(`${engine}|${String(question).trim().toLowerCase()}`, rest);
  }
  return out;
}

/**
 * Create a scan plus one answer row per question × engine (1 run each).
 * With `review`, nothing runs until the user approves the questions
 * (POST /api/scans/:id/approve).
 * A first full scan keeps the matching answers from a recent free check, so
 * unlocking only asks the questions that are left.
 */
export async function createScan(business: ScanBusiness, kind: "free" | "full", locDisplay?: string, opts: { review?: boolean } = {}): Promise<string> {
  const db = supabaseAdmin();
  const { setId, questions } = await questionsFor(business, kind, locDisplay);
  const engines = activeEngines();
  const reuse = kind === "full" ? await reusableFreeAnswers(business.id) : new Map<string, Record<string, unknown>>();

  const scan = await db
    .from("scans")
    .insert({
      business_id: business.id, question_set_id: setId, kind, status: "queued", total: questions.length * engines.length, questions_hash: questionsHash(questions),
      ...(opts.review ? { approved_at: null } : {}), // review: wait for the user to approve the questions
    })
    .select("id")
    .single();
  if (scan.error) {
    if (scan.error.code === "23505") throw new ScanInProgressError();
    throw scan.error;
  }

  // Two inserts: a bulk insert gives every row the union of columns, so mixing
  // kept and fresh rows would null out the fresh rows' defaults (status).
  const fresh: Record<string, unknown>[] = [];
  const kept: Record<string, unknown>[] = [];
  questions.forEach((q, i) =>
    engines.forEach((engine) => {
      const base = { scan_id: scan.data.id, engine, question_no: i + 1, question: q, run_no: 1 };
      const old = reuse.get(`${engine}|${q.trim().toLowerCase()}`);
      if (old) kept.push({ ...base, ...old, status: "done", attempts: 1 });
      else fresh.push(base);
    }),
  );
  for (const rows of [kept, fresh]) {
    if (!rows.length) continue;
    const ins = await db.from("answers").insert(rows);
    if (ins.error) {
      await db.from("scans").delete().eq("id", scan.data.id); // don't leave a queued scan blocking the next one
      throw ins.error;
    }
  }
  return scan.data.id;
}

/** Re-point a scan at a corrected category: swap its (still pending) answer rows. */
export async function resetScanQuestions(scanId: string, business: ScanBusiness) {
  const db = supabaseAdmin();
  const scan = await db.from("scans").select("kind, status").eq("id", scanId).single();
  if (scan.error) throw scan.error;
  const started = await db.from("answers").select("id", { count: "exact", head: true }).eq("scan_id", scanId).neq("status", "pending");
  if ((started.count ?? 0) > 0) return false;

  const { setId, questions } = await questionsFor(business, scan.data.kind as "free" | "full");
  const engines = activeEngines();
  await db.from("answers").delete().eq("scan_id", scanId).eq("status", "pending");
  await db.from("answers").insert(questions.flatMap((q, i) => engines.map((engine) => ({ scan_id: scanId, engine, question_no: i + 1, question: q, run_no: 1 }))));
  await db.from("scans").update({ question_set_id: setId, total: questions.length * engines.length, questions_hash: questionsHash(questions) }).eq("id", scanId);
  return true;
}

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { diffScans, type DiffInput } from "./diff";
import { buildFixPack } from "./fix-pack";
import type { BusinessRow } from "./run-answers";
import { computeScore } from "./score";
import { auditSite } from "./site-audit";
import { reviewSources, type ReviewedSource } from "./source-review";
import { buildTasks } from "./tasks";

const CUSTOMER_WORD: Record<string, string> = {
  dentist: "patients", orthodontist: "patients", dermatologist: "patients", skin_clinic: "clients", medspa: "clients",
  physiotherapist: "patients", veterinarian: "pet owners", hair_salon: "clients", barber: "clients", nail_salon: "clients",
  spa: "clients", gym: "members", yoga_pilates_studio: "members", law_firm: "clients", real_estate_agent: "clients",
};

/** Full scans only: source checks, website checks, fix pack, tasks and the week-on-week diff. */
export async function buildReport(scanId: string, biz: BusinessRow, done: { text?: string | null }[]) {
  const db = supabaseAdmin();
  const answers = await db.from("answers").select("engine, question, status, mentioned, linked, text").eq("scan_id", scanId);
  const answerTexts = (answers.data ?? []).map((a) => a.text ?? "").filter(Boolean);
  const totalAnswers = done.length;

  const [sourceRows, audit, fixPack] = await Promise.all([
    checkTopSources(scanId, biz),
    biz.website
      ? auditSite({ website: biz.website, city: biz.city, answerTexts, services: biz.services }).catch((e) => {
          console.error("buildReport: website checks failed", scanId, e);
          return { checks: [], facts: null };
        })
      : Promise.resolve({ checks: [], facts: null }),
    buildFixPack(biz),
  ]);

  const tasks = buildTasks({
    sources: sourceRows,
    checks: audit.checks,
    texts: fixPack,
    totalAnswers,
    customerWord: CUSTOMER_WORD[biz.category],
  });

  const changes = await diffWithPrevious(scanId, biz.id, answers.data ?? []);

  await db.from("reports").upsert({ scan_id: scanId, site_checks: audit.checks, fix_pack: fixPack, tasks, changes });
}

/** Read the most-cited pages, classify them and save kind, lists_you and how_to. */
async function checkTopSources(scanId: string, biz: BusinessRow) {
  const db = supabaseAdmin();
  const { data } = await db.from("scan_sources").select("id, domain, top_url, title, count, kind, lists_you, how_to").eq("scan_id", scanId).order("count", { ascending: false });
  const rows = (data ?? []) as ReviewedSource[];
  const before = new Map(rows.map((r) => [r.id, JSON.stringify(r)]));
  await reviewSources(rows, biz);
  await Promise.all(
    rows
      .filter((r) => before.get(r.id) !== JSON.stringify(r))
      .map((r) => db.from("scan_sources").update({ kind: r.kind, lists_you: r.lists_you, top_url: r.top_url, title: r.title, how_to: r.how_to }).eq("id", r.id)),
  );
  return rows;
}

async function diffWithPrevious(scanId: string, businessId: string, currentAnswers: DiffInput["answers"]) {
  const db = supabaseAdmin();
  const prev = await db
    .from("scans")
    .select("id, score, created_at")
    .eq("business_id", businessId)
    .eq("kind", "full")
    .neq("id", scanId)
    .in("status", ["done", "partial"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const curComps = await db.from("scan_competitors").select("name, count").eq("scan_id", scanId);
  const current: DiffInput = { score: computeScore(currentAnswers as never).score, answers: currentAnswers, competitors: curComps.data ?? [] };
  if (!prev.data) return diffScans(current, null);

  const [pa, pc] = await Promise.all([
    db.from("answers").select("engine, question, status, mentioned, linked").eq("scan_id", prev.data.id),
    db.from("scan_competitors").select("name, count").eq("scan_id", prev.data.id),
  ]);
  return diffScans(current, { score: prev.data.score, answers: pa.data ?? [], competitors: pc.data ?? [] });
}

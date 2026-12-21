import "server-only";
import { activeEngines } from "@/lib/engines";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { FREE_QUESTIONS, FULL_QUESTIONS, getQuestionSet } from "./questions";
import type { ParsedLocation } from "./location";

/** Create a scan plus one answer row per question × engine (1 run each). */
export async function createScan(
  business: { id: string; category: string; city: string; region: string | null; country: string | null; services: string[] },
  kind: "free" | "full",
  locDisplay?: string,
): Promise<string> {
  const db = supabaseAdmin();
  const loc: ParsedLocation = {
    city: business.city,
    region: business.region,
    country: business.country,
    display: locDisplay ?? [business.city, business.region, business.country].filter(Boolean).join(", "),
  };
  const set = await getQuestionSet(business.category, loc, business.services);
  const questions = set.questions.slice(0, kind === "free" ? FREE_QUESTIONS : FULL_QUESTIONS);

  const scan = await db
    .from("scans")
    .insert({ business_id: business.id, question_set_id: set.id, kind, status: "queued", total: questions.length * activeEngines().length })
    .select("id")
    .single();
  if (scan.error) throw scan.error;

  const rows = questions.flatMap((q, i) => activeEngines().map((engine) => ({ scan_id: scan.data.id, engine, question_no: i + 1, question: q.q, run_no: 1 })));
  const ins = await db.from("answers").insert(rows);
  if (ins.error) throw ins.error;
  return scan.data.id;
}

/** Re-point a scan at a corrected category: swap its (still pending) answer rows. */
export async function resetScanQuestions(scanId: string, business: Parameters<typeof createScan>[0]) {
  const db = supabaseAdmin();
  const scan = await db.from("scans").select("kind, status").eq("id", scanId).single();
  if (scan.error) throw scan.error;
  const started = await db.from("answers").select("id", { count: "exact", head: true }).eq("scan_id", scanId).neq("status", "pending");
  if ((started.count ?? 0) > 0) return false;

  const loc: ParsedLocation = { city: business.city, region: business.region, country: business.country, display: [business.city, business.region].filter(Boolean).join(", ") };
  const set = await getQuestionSet(business.category, loc, business.services);
  const questions = set.questions.slice(0, scan.data.kind === "free" ? FREE_QUESTIONS : FULL_QUESTIONS);
  await db.from("answers").delete().eq("scan_id", scanId).eq("status", "pending");
  await db.from("answers").insert(questions.flatMap((q, i) => activeEngines().map((engine) => ({ scan_id: scanId, engine, question_no: i + 1, question: q.q, run_no: 1 }))));
  await db.from("scans").update({ question_set_id: set.id }).eq("id", scanId);
  return true;
}

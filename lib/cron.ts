import "server-only";
import { sendScanAlert } from "@/lib/alerts";
import { createScan, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { adminEmails, isAdmin } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";

const WEEK_MS = 7 * 24 * 3600 * 1000;
const MAX_PER_RUN = 5;

/**
 * Daily job: finish any stalled full scans, then re-scan tracked businesses
 * whose week is up (paid plans only, at most 5 per run) within `budgetMs`.
 */
export async function runWeekly(budgetMs = 240_000) {
  const db = supabaseAdmin();
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  const log: Record<string, unknown>[] = [];

  // 1. Carry on unfinished full scans (closed tab, killed function, last run's overflow).
  const stale = await db
    .from("scans")
    .select("id")
    .eq("kind", "full")
    .in("status", ["queued", "running"])
    .not("approved_at", "is", null) // waiting for the user's review: not ours to run
    .lt("created_at", new Date(Date.now() - 120_000).toISOString())
    .order("created_at")
    .limit(MAX_PER_RUN);
  const queue: string[] = (stale.data ?? []).map((s) => s.id);

  // 2. Due businesses whose owner still has a paid plan.
  const due = await db
    .from("businesses")
    .select("id, owner_id, category, city, region, country, services, domain, custom_questions")
    .eq("tracked", true)
    .eq("tracking_paused", false)
    .lte("next_scan_at", new Date().toISOString())
    .not("owner_id", "is", null)
    .order("next_scan_at")
    .limit(MAX_PER_RUN * 2);

  for (const b of due.data ?? []) {
    if (queue.length >= MAX_PER_RUN) break;
    const plan = await db.from("user_plan").select("plan").eq("user_id", b.owner_id).maybeSingle();
    if ((!plan.data || plan.data.plan === "free") && !(await ownerIsAdmin(b.owner_id))) {
      await db.from("businesses").update({ tracked: false, next_scan_at: null }).eq("id", b.id);
      log.push({ business: b.id, skipped: "not paid" });
      continue;
    }
    // Move the date first so an overlapping run can't pick it twice.
    await db.from("businesses").update({ next_scan_at: new Date(Date.now() + WEEK_MS).toISOString() }).eq("id", b.id);
    try {
      queue.push(await createScan(b, "full"));
    } catch (e) {
      if (!(e instanceof ScanInProgressError)) throw e;
      log.push({ business: b.id, skipped: "scan already running" });
    }
  }

  // 3. Work through the queue; whatever doesn't finish is picked up tomorrow by step 1.
  for (const scanId of queue) {
    while (left() > 70_000) {
      const p = await runPendingAnswers(scanId, Math.min(60_000, left() - 65_000), left() - 5_000);
      if (["done", "partial", "failed"].includes(p.status)) break;
    }
    const { data } = await db.from("scans").select("status, score").eq("id", scanId).single();
    let alert: string | null = null;
    if (data && ["done", "partial"].includes(data.status)) {
      alert = await sendScanAlert(scanId).catch((e) => (console.error("alert failed", scanId, e), "error"));
    }
    log.push({ scan: scanId, status: data?.status, score: data?.score, alert });
    if (left() <= 70_000) break;
  }
  return { ran: log, ms: Date.now() - t0 };
}

/** Admin accounts (ADMIN_EMAILS) keep weekly tracking without a subscription. */
async function ownerIsAdmin(userId: string): Promise<boolean> {
  if (adminEmails().length === 0) return false;
  const { data } = await supabaseAdmin().auth.admin.getUserById(userId);
  return isAdmin(data.user?.email);
}

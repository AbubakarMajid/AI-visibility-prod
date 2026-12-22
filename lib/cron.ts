import "server-only";
import { sendScanAlert } from "@/lib/alerts";
import { createScan, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { ensureListings } from "@/lib/pipeline/listings-run";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { adminEmails, env, isAdmin } from "@/lib/env";
import { pruneLlmCache } from "@/lib/llm";
import { supabaseAdmin } from "@/lib/supabase/admin";

const WEEK_MS = 7 * 24 * 3600 * 1000;
/** Businesses whose week is up, taken per daily run (the rest wait for tomorrow). */
const MAX_DUE_PER_RUN = 300;
/** Scan workers started per run. Each runs scans one after another, so this caps parallel AI load. */
export const WORKERS = 6;
/** Each worker hands off to a fresh copy of itself before its time limit, this many times at most. */
const MAX_HOPS = 40;
/** Usage counters untouched this long are deleted (monthly limits need ~31 days). */
const COUNTER_TTL_DAYS = 62;

/**
 * Daily job. Only creates the work, so it stays fast however many businesses
 * are due: queues this week's re-scans, then starts the scan workers, which
 * run in their own functions (/api/cron/scan) with their own time limits.
 */
export async function runWeekly(origin: string, budgetMs = 240_000) {
  const db = supabaseAdmin();
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  const log: Record<string, unknown>[] = [];

  // 1. Due businesses, with their owners' plans in one query.
  const due = await db
    .from("businesses")
    .select("id, owner_id, category, city, region, country, services, domain, custom_questions")
    .eq("tracked", true)
    .eq("tracking_paused", false)
    .lte("next_scan_at", new Date().toISOString())
    .not("owner_id", "is", null)
    .order("next_scan_at")
    .limit(MAX_DUE_PER_RUN);
  const owners = [...new Set((due.data ?? []).map((b) => b.owner_id as string))];
  const plans = owners.length ? await db.from("user_plan").select("user_id, plan").in("user_id", owners) : { data: [] };
  const paid = new Set((plans.data ?? []).filter((p) => p.plan !== "free").map((p) => p.user_id as string));

  let queued = 0;
  for (const b of due.data ?? []) {
    if (left() < 30_000) break; // the rest stay due and are picked up tomorrow
    if (!paid.has(b.owner_id) && !(await ownerIsAdmin(b.owner_id))) {
      await db.from("businesses").update({ tracked: false, next_scan_at: null }).eq("id", b.id);
      log.push({ business: b.id, skipped: "not paid" });
      continue;
    }
    // Move the date first so an overlapping run can't pick it twice.
    await db.from("businesses").update({ next_scan_at: new Date(Date.now() + WEEK_MS).toISOString() }).eq("id", b.id);
    try {
      await createScan(b, "full");
      queued++;
    } catch (e) {
      if (!(e instanceof ScanInProgressError)) {
        console.error("cron: createScan failed", b.id, e);
        log.push({ business: b.id, error: e instanceof Error ? e.message : String(e) });
      } else log.push({ business: b.id, skipped: "scan already running" });
    }
  }

  // 2. Start the workers. They also finish any scan left unfinished before (closed tab, killed function).
  const waiting = await nextScans(WORKERS);
  const started = await Promise.all(Array.from({ length: Math.min(WORKERS, waiting.length) }, (_, i) => dispatchWorker(origin, i, 0)));

  // 3. Housekeeping.
  const [prunedCache, prunedCounters] = await Promise.all([
    pruneLlmCache().catch((e) => (console.error("pruneLlmCache failed", e), 0)),
    pruneCounters().catch((e) => (console.error("pruneCounters failed", e), 0)),
  ]);
  return { queued, workers: started.filter(Boolean).length, log, prunedCache, prunedCounters, ms: Date.now() - t0 };
}

/** Full scans with work left (approved, not finished), oldest first. */
async function nextScans(limit: number): Promise<string[]> {
  const { data } = await supabaseAdmin()
    .from("scans")
    .select("id")
    .eq("kind", "full")
    .in("status", ["queued", "running"])
    .not("approved_at", "is", null) // waiting for the user's review: not ours to run
    .order("created_at")
    .limit(limit);
  return (data ?? []).map((s) => s.id);
}

/** Start a worker in its own function. Resolves once it has accepted the work. */
export async function dispatchWorker(origin: string, worker: number, hop: number): Promise<boolean> {
  try {
    const res = await fetch(`${origin}/api/cron/scan`, {
      method: "POST",
      headers: { authorization: `Bearer ${env("CRON_SECRET")}`, "content-type": "application/json" },
      body: JSON.stringify({ worker, hop }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error("cron: worker dispatch refused", worker, res.status);
    return res.ok;
  } catch (e) {
    console.error("cron: worker dispatch failed", worker, e);
    return false;
  }
}

/**
 * One worker: run waiting full scans one after another until none are left
 * or time runs short, sending each finished scan's alert; then hand off to a
 * fresh copy if work remains. Two workers on one scan is safe: answers are
 * claimed one by one in the database (claim_answers), and finalizing takes a lease.
 */
export async function runWorker(origin: string, worker: number, hop: number, budgetMs = 250_000) {
  const t0 = Date.now();
  const left = () => budgetMs - (Date.now() - t0);
  const tried = new Set<string>();
  const done: Record<string, unknown>[] = [];

  while (left() > 90_000) {
    // Spread workers over the queue so they rarely start on the same scan.
    const candidates = (await nextScans(WORKERS * 3)).filter((id) => !tried.has(id));
    const scanId = candidates[worker % Math.max(1, candidates.length)] ?? candidates[0];
    if (!scanId) break;
    tried.add(scanId);

    const p = await runPendingAnswers(scanId, Math.min(150_000, left() - 80_000), left() - 10_000).catch((e) => {
      console.error("worker: scan failed", scanId, e);
      return null;
    });
    if (p && (p.status === "done" || p.status === "partial")) {
      if (left() > 70_000) await recheckListingFixes(scanId).catch((e) => console.error("worker: listing re-check failed", scanId, e));
      const alert = await sendScanAlert(scanId).catch((e) => (console.error("alert failed", scanId, e), "error"));
      done.push({ scan: scanId, status: p.status, alert });
    } else done.push({ scan: scanId, status: p?.status ?? "error" });
  }

  const more = (await nextScans(1)).length > 0;
  const handedOff = more && hop < MAX_HOPS ? await dispatchWorker(origin, worker, hop + 1) : false;
  return { worker, hop, done, handedOff };
}

async function pruneCounters(): Promise<number> {
  const cutoff = new Date(Date.now() - COUNTER_TTL_DAYS * 86_400_000).toISOString();
  const { count } = await supabaseAdmin().from("usage_counters").delete({ count: "exact" }).lt("updated_at", cutoff);
  return count ?? 0;
}

/** Admin accounts (ADMIN_EMAILS) keep weekly tracking without a subscription. */
async function ownerIsAdmin(userId: string): Promise<boolean> {
  if (adminEmails().length === 0) return false;
  const { data } = await supabaseAdmin().auth.admin.getUserById(userId);
  return isAdmin(data.user?.email);
}

/**
 * Fix tracker: when a business has "get listed" fixes marked done, re-check
 * listings for the new weekly scan so those fixes can be confirmed. Costs a
 * listing check (about 2-3 cents) only for businesses that need it.
 */
async function recheckListingFixes(scanId: string) {
  const db = supabaseAdmin();
  const { data: scan } = await db.from("scans").select("business_id, kind").eq("id", scanId).single();
  if (!scan || scan.kind !== "full") return;
  const { count } = await db.from("task_progress").select("task_key", { count: "exact", head: true })
    .eq("business_id", scan.business_id).eq("status", "done").like("task_key", "listing:%");
  if (count) await ensureListings(scanId, scan.business_id);
}

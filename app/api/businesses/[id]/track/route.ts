import { after } from "next/server";
import { apiError, routeError } from "@/lib/api";
import { getAccessPlan } from "@/lib/entitlements";
import { createScan, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { bumpCounter, keys, trackBlockReason } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

const WEEK_MS = 7 * 24 * 3600 * 1000;

/**
 * Start tracking a business the user already has (e.g. a free check run while
 * already on a paid plan): uses a plan slot and starts its first full scan.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/businesses/[id]/track">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const plan = await getAccessPlan(user);

  const db = supabaseAdmin();
  const { data: biz } = await db
    .from("businesses")
    .select("id, owner_id, is_check, tracked, category, city, region, country, services, domain, custom_questions")
    .eq("id", id)
    .maybeSingle();
  if (!biz || biz.owner_id !== user.id || biz.is_check) return apiError(404, "not_found", "Business not found");
  if (biz.tracked) return Response.json({ ok: true });

  const blocked = await trackBlockReason(user.id, plan);
  if (blocked) return apiError(403, blocked.code, blocked.message);

  const { data: running } = await db.from("scans").select("id").eq("business_id", id).eq("kind", "full").in("status", ["queued", "running"]).limit(1);
  await db.from("businesses").update({ tracked: true, tracking_paused: false, next_scan_at: new Date(Date.now() + WEEK_MS).toISOString() }).eq("id", id);
  await bumpCounter(keys.trackStarts(user.id));
  if (running?.length) return Response.json({ ok: true, scanId: running[0].id });

  let scanId: string;
  try {
    scanId = await createScan(biz, "full");
  } catch (e) {
    if (e instanceof ScanInProgressError) return Response.json({ ok: true });
    return routeError("POST /api/businesses/[id]/track", e, "Something went wrong. Please try again.");
  }
  after(() => runPendingAnswers(scanId, 30_000, 55_000).catch((e) => console.error("runPendingAnswers failed", scanId, e)));
  return Response.json({ ok: true, scanId });
}

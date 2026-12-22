import { after } from "next/server";
import { apiError, routeError } from "@/lib/api";
import { activeEngines } from "@/lib/engines";
import { getAccessPlan } from "@/lib/entitlements";
import { env } from "@/lib/env";
import { createScan, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { FULL_QUESTIONS } from "@/lib/pipeline/questions";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { bumpCounter, CHECKS_PER_MONTH, getCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * Turn a free check the user owns into a one-off full report (a Checker
 * check): uses one Checker credit, keeps the free answers, asks the rest.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/businesses/[id]/one-off">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const plan = await getAccessPlan(user);
  const limit = CHECKS_PER_MONTH[plan.plan];
  if (!plan.admin && limit === 0) return apiError(403, "plan_required", "Full reports come with Pro and Agency.");
  if (!plan.admin && (await getCounter(keys.checks(user.id))) >= limit) {
    return apiError(429, "check_limit", `You've used all ${limit} Checker reports this month. They reset on the 1st.`);
  }
  if ((await getCounter(keys.spend())) + FULL_QUESTIONS * activeEngines().length > env("MAX_ENGINE_CALLS_PER_DAY")) {
    return apiError(503, "busy", "We're busy right now. Please try again in an hour.");
  }

  const db = supabaseAdmin();
  const { data: biz } = await db
    .from("businesses")
    .select("id, owner_id, tracked, category, city, region, country, services, domain, custom_questions")
    .eq("id", id)
    .maybeSingle();
  if (!biz || biz.owner_id !== user.id) return apiError(404, "not_found", "Business not found");
  if (biz.tracked) return apiError(409, "already_tracked", "This business is tracked; its full report is in My businesses.");

  await db.from("businesses").update({ is_check: true }).eq("id", id);
  let scanId: string;
  try {
    scanId = await createScan(biz, "full");
  } catch (e) {
    if (e instanceof ScanInProgressError) return Response.json({ businessId: id });
    return routeError("POST /api/businesses/[id]/one-off", e, "Something went wrong. Please try again.");
  }
  await bumpCounter(keys.checks(user.id));
  after(() => runPendingAnswers(scanId, 30_000, 55_000).catch((e) => console.error("runPendingAnswers failed", scanId, e)));
  return Response.json({ businessId: id, scanId });
}

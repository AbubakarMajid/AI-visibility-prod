import { apiError } from "@/lib/api";
import { getUserPlan } from "@/lib/entitlements";
import { paddle } from "@/lib/paddle";
import { getUser } from "@/lib/supabase/server";

/** Undo a scheduled cancellation before the period ends. */
export async function POST() {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const plan = await getUserPlan(user.id);
  if (!plan.paddleSubscriptionId) return apiError(404, "no_subscription", "No active subscription.");
  try {
    await paddle().subscriptions.update(plan.paddleSubscriptionId, { scheduledChange: null });
    return Response.json({ ok: true, pending: true });
  } catch (e) {
    console.error("resume failed", e);
    return apiError(502, "paddle_error", "Paddle couldn't keep the plan. Try again in a minute.");
  }
}

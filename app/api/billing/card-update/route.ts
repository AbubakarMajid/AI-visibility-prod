import { apiError } from "@/lib/api";
import { getUserPlan } from "@/lib/entitlements";
import { paddle } from "@/lib/paddle";
import { getUser } from "@/lib/supabase/server";

/**
 * A Paddle "payment method change" transaction for the current subscription.
 * The browser opens it in Paddle's overlay, so the card is updated without leaving the site.
 */
export async function POST() {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const plan = await getUserPlan(user.id);
  if (!plan.paddleSubscriptionId) return apiError(404, "no_subscription", "No active subscription.");
  try {
    const txn = await paddle().subscriptions.getPaymentMethodChangeTransaction(plan.paddleSubscriptionId);
    return Response.json({ transactionId: txn.id });
  } catch (e) {
    console.error("card-update failed", e);
    return apiError(502, "paddle_error", "Couldn't open the card form. Try again in a minute.");
  }
}

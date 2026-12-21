import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { getUserPlan } from "@/lib/entitlements";
import { paddle, priceIdFor } from "@/lib/paddle";
import { getUser } from "@/lib/supabase/server";

const Body = z.object({ to: z.enum(["pro_monthly", "pro_yearly", "agency_monthly"]) });

/**
 * Switch price with prorated billing. Nothing changes here in our database:
 * the subscription.updated webhook applies the new plan.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const plan = await getUserPlan(user.id);
  if (!plan.paddleSubscriptionId) return apiError(404, "no_subscription", "No active subscription.");
  try {
    await paddle().subscriptions.update(plan.paddleSubscriptionId, {
      items: [{ priceId: priceIdFor(body.data.to), quantity: 1 }],
      prorationBillingMode: "prorated_immediately",
    });
    return Response.json({ ok: true, pending: true });
  } catch (e) {
    console.error("change-plan failed", e);
    return apiError(502, "paddle_error", "Paddle couldn't change the plan. Try again or use Manage.");
  }
}

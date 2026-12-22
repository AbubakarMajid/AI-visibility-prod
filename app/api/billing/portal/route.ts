import { apiError } from "@/lib/api";
import { getUserPlan } from "@/lib/entitlements";
import { paddle } from "@/lib/paddle";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

/** Create a Paddle customer-portal session and return its URL. */
export async function POST(req: Request) {
  const target = new URL(req.url).searchParams.get("to"); // "card" deep-links to the update-payment-method page
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  // Latest subscription of any status, so a cancelled user can still see invoices.
  const plan = await getUserPlan(user.id);
  let customerId = plan.paddleCustomerId;
  let subId = plan.paddleSubscriptionId;
  if (!customerId) {
    const { data } = await supabaseAdmin().from("subscriptions").select("paddle_customer_id, paddle_subscription_id").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
    customerId = data?.paddle_customer_id ?? null;
    subId = data?.paddle_subscription_id ?? null;
  }
  if (!customerId) return apiError(404, "no_customer", "No billing account yet.");
  try {
    const session = await paddle().customerPortalSessions.create(customerId, subId ? [subId] : []);
    const card = target === "card" ? session.urls.subscriptions?.[0]?.updateSubscriptionPaymentMethod : null;
    return Response.json({ url: card ?? session.urls.general.overview });
  } catch (e) {
    console.error("portal failed", e);
    return apiError(502, "paddle_error", "Couldn't open the billing portal. Try again.");
  }
}

import { apiError } from "@/lib/api";
import { getUserPlan } from "@/lib/entitlements";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

/** Who is signed in and their plan. Polled by "Confirming your payment" until the webhook has landed. */
export async function GET() {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const plan = await getUserPlan(user.id);
  const { data } = await supabaseAdmin().from("subscriptions").select("status, payment_failed_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  return Response.json({ id: user.id, email: user.email, plan: plan.plan, status: plan.status, lastStatus: data?.status ?? null, paymentFailed: !!data?.payment_failed_at });
}

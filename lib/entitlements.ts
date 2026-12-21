import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type Plan = "free" | "pro" | "agency";

export type UserPlan = {
  plan: Plan;
  businessLimit: number;
  status: string | null;
  interval: "month" | "year" | null;
  paddleSubscriptionId: string | null;
  paddleCustomerId: string | null;
};

/** Reads the `user_plan` view: latest active/trialing/past_due subscription. Webhooks are the only writer. */
export async function getUserPlan(userId: string): Promise<UserPlan> {
  const { data } = await supabaseAdmin().from("user_plan").select("*").eq("user_id", userId).maybeSingle();
  return {
    plan: (data?.plan as Plan) ?? "free",
    businessLimit: data?.business_limit ?? 0,
    status: data?.status ?? null,
    interval: data?.interval ?? null,
    paddleSubscriptionId: data?.paddle_subscription_id ?? null,
    paddleCustomerId: data?.paddle_customer_id ?? null,
  };
}

export const PLAN_LIMIT: Record<Plan, number> = { free: 0, pro: 1, agency: 5 };

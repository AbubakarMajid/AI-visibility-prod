import "server-only";
import { isAdmin } from "@/lib/env";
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

/** Business slots for admin accounts (ADMIN_EMAILS): effectively unlimited. */
export const ADMIN_BUSINESS_LIMIT = 50;

export type AccessPlan = UserPlan & { admin: boolean };

/**
 * The plan to enforce limits with. Admins get Agency features and 50 slots
 * without a subscription. Billing pages keep using getUserPlan (the real one).
 */
export async function getAccessPlan(user: { id: string; email?: string | null }): Promise<AccessPlan> {
  const plan = await getUserPlan(user.id);
  if (!isAdmin(user.email)) return { ...plan, admin: false };
  return {
    ...plan,
    plan: plan.plan === "free" ? "agency" : plan.plan,
    businessLimit: Math.max(plan.businessLimit, ADMIN_BUSINESS_LIMIT),
    admin: true,
  };
}

/** Competitors you can watch per tracked business. */
export const WATCH_LIMIT: Record<Plan, number> = { free: 0, pro: 3, agency: 5 };

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Free checks (6 questions). Paid plans have no free-check limit. */
export const FREE_CHECKS = {
  guestPerIp30Days: 3, // signed out, per IP address per 30-day window
  guestPerBrowser: 3, // signed out, per browser cookie, ever
  accountPerDay: 1, // free account, per account per day
  accountsPerIpPerDay: 5, // free accounts together, per IP per day (stops account farming)
};
/** One-off full reports from the Checker page, per calendar month (UTC). */
export const CHECKS_PER_MONTH: Record<"free" | "pro" | "agency", number> = { free: 0, pro: 20, agency: 75 };
/** Extra tracked-business swaps per calendar month, on top of the plan's slots. */
export const SWAPS_PER_MONTH: Record<"free" | "pro" | "agency", number> = { free: 0, pro: 2, agency: 10 };
/** Question edits that re-scan straight away, per business per day. */
export const QUESTION_RESCANS_PER_DAY = 3;
/** Location-field lookups per IP per hour; a person typing uses about 10-30. */
export const PLACE_LOOKUPS_PER_IP_PER_HOUR = 200;

export const dayStamp = (d = new Date()) => d.toISOString().slice(0, 10);
export const monthStamp = (d = new Date()) => d.toISOString().slice(0, 7);

export const keys = {
  ip: (ip: string) => `ip:${ip}:${dayStamp()}`,
  ip30: (ip: string) => `ip30:${ip}:${Math.floor(Date.now() / (30 * 86_400_000))}`,
  browser: (anonToken: string) => `anon:${anonToken}`,
  userDay: (userId: string) => `free:${userId}:${dayStamp()}`,
  places: (ip: string) => `places:${ip}:${new Date().toISOString().slice(0, 13)}`,
  spend: () => `spend:${dayStamp()}`,
  checks: (userId: string) => `checks:${userId}:${monthStamp()}`,
  questionRescans: (businessId: string) => `qrescan:${businessId}:${dayStamp()}`,
  trackStarts: (userId: string) => `track:${userId}:${monthStamp()}`,
};

export async function getCounter(key: string): Promise<number> {
  const { data } = await supabaseAdmin().from("usage_counters").select("count").eq("key", key).maybeSingle();
  return data?.count ?? 0;
}

export async function bumpCounter(key: string, by = 1): Promise<number> {
  const { data, error } = await supabaseAdmin().rpc("bump_counter", { p_key: key, p_by: by });
  if (error) throw error;
  return data as number;
}

export function clientIp(headers: Headers): string {
  return (
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/**
 * Each month a user can start tracking up to (plan slots + swaps) businesses.
 * Filling your slots is free; removing one and adding another uses a swap.
 */
export async function trackingAllowance(userId: string, plan: { plan: "free" | "pro" | "agency"; businessLimit: number; admin?: boolean }) {
  const used = await getCounter(keys.trackStarts(userId));
  const allowed = plan.businessLimit + SWAPS_PER_MONTH[plan.plan];
  return { used, allowed, left: plan.admin ? Infinity : Math.max(0, allowed - used), swaps: SWAPS_PER_MONTH[plan.plan] };
}

/**
 * Why this user can't start tracking another business right now, or null if
 * they can. Shared by the track route and the pages that show the button, so
 * the reason is visible before the click.
 */
export async function trackBlockReason(userId: string, plan: { plan: "free" | "pro" | "agency"; businessLimit: number; admin?: boolean }): Promise<{ code: "plan_required" | "plan_limit" | "swap_limit"; message: string } | null> {
  if (plan.plan === "free") return { code: "plan_required", message: "Tracking needs a paid plan." };
  const { count } = await supabaseAdmin().from("businesses").select("id", { count: "exact", head: true })
    .eq("owner_id", userId).eq("tracked", true).eq("tracking_paused", false).eq("is_check", false);
  if ((count ?? 0) >= plan.businessLimit) {
    const n = plan.businessLimit;
    return { code: "plan_limit", message: `Your plan tracks ${n} business${n === 1 ? "" : "es"}, and ${n === 1 ? "it's" : "they're all"} in use. Stop tracking one in Profile → Businesses to track this one.` };
  }
  const allowance = await trackingAllowance(userId, plan);
  if (allowance.left <= 0) return { code: "swap_limit", message: `You've used this month's ${allowance.swaps} business swaps. You can track another on the 1st.` };
  return null;
}

import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const FREE_SCANS_PER_IP_PER_DAY = 3;
/** One-off full reports from the Checker page, per calendar month (UTC). */
export const CHECKS_PER_MONTH: Record<"free" | "pro" | "agency", number> = { free: 0, pro: 15, agency: 25 };
/** Question edits that re-scan straight away, per business per day. */
export const QUESTION_RESCANS_PER_DAY = 3;

export const dayStamp = (d = new Date()) => d.toISOString().slice(0, 10);
export const monthStamp = (d = new Date()) => d.toISOString().slice(0, 7);

export const keys = {
  ip: (ip: string) => `ip:${ip}:${dayStamp()}`,
  spend: () => `spend:${dayStamp()}`,
  checks: (userId: string) => `checks:${userId}:${monthStamp()}`,
  questionRescans: (businessId: string) => `qrescan:${businessId}:${dayStamp()}`,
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

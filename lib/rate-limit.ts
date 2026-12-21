import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const FREE_SCANS_PER_IP_PER_DAY = 3;
export const AGENCY_PROSPECTS_PER_MONTH = 25;

export const dayStamp = (d = new Date()) => d.toISOString().slice(0, 10);
export const monthStamp = (d = new Date()) => d.toISOString().slice(0, 7);

export const keys = {
  ip: (ip: string) => `ip:${ip}:${dayStamp()}`,
  spend: () => `spend:${dayStamp()}`,
  prospects: (userId: string) => `prospects:${userId}:${monthStamp()}`,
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

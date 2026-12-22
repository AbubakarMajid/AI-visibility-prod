import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type ScanRow = {
  id: string; business_id: string; kind: "free" | "full"; status: string; score: number | null;
  total: number; completed: number; created_at: string;
};
export type BizLite = { id: string; name: string; domain: string; is_check: boolean };

/** Every business the user owns (tracked, stopped, checks) and their scans, newest first. */
export async function loadUserScans(userId: string, since?: string, limit = 500) {
  const db = supabaseAdmin();
  // Both at once: scans are filtered by owner through the businesses join, so they don't wait for the business list.
  let q = db
    .from("scans")
    .select("id, business_id, kind, status, score, total, completed, created_at, businesses!inner(owner_id)")
    .eq("businesses.owner_id", userId);
  if (since) q = q.gte("created_at", since);
  const [{ data: biz }, { data }] = await Promise.all([
    db.from("businesses").select("id, name, domain, is_check").eq("owner_id", userId),
    q.order("created_at", { ascending: false }).limit(limit),
  ]);
  const list = (biz ?? []) as BizLite[];
  const scans = (data ?? []).map(({ businesses: _b, ...r }) => r) as ScanRow[];
  return { biz: new Map(list.map((b) => [b.id, b])), scans };
}

/** "Free check" / "Full report" / "Weekly re-scan" / "Checker report". */
export function scanType(s: ScanRow, b: BizLite | undefined, firstFullId: Set<string>): string {
  if (s.kind === "free") return "Free check";
  if (b?.is_check) return "Checker report";
  return firstFullId.has(s.id) ? "Full report" : "Re-scan";
}

export function firstFullIds(scans: ScanRow[]): Set<string> {
  const first = new Map<string, ScanRow>();
  for (const s of scans) if (s.kind === "full") { const f = first.get(s.business_id); if (!f || s.created_at < f.created_at) first.set(s.business_id, s); }
  return new Set([...first.values()].map((s) => s.id));
}

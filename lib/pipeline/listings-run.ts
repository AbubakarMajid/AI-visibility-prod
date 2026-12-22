import "server-only";
import type { FixPack } from "@/lib/pipeline/fix-pack";
import { buildListings, type ListingBusiness } from "@/lib/pipeline/listings";
import { mergeListingTasks, type Task } from "@/lib/pipeline/tasks";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Check where the business is listed for a finished full scan, once. A lease
 * keeps concurrent callers (the report page, the weekly worker) to one run.
 * Listing tasks are folded into the report's top 5.
 */
export async function ensureListings(scanId: string, businessId: string): Promise<"done" | "running" | "not_ready" | "failed"> {
  const db = supabaseAdmin();
  const report = await db.from("reports").select("listings, fix_pack, tasks").eq("scan_id", scanId).maybeSingle();
  if (!report.data) return "not_ready";
  if (report.data.listings) return "done";

  const cutoff = new Date(Date.now() - 90_000).toISOString();
  const lease = await db.from("reports").update({ listings_started_at: new Date().toISOString() })
    .eq("scan_id", scanId).is("listings", null).or(`listings_started_at.is.null,listings_started_at.lt.${cutoff}`).select("scan_id");
  if (!lease.data?.length) return "running";

  const [biz, sources, comps] = await Promise.all([
    db.from("businesses").select("id, name, aliases, domain, website, category, city, region, country, services, niche").eq("id", businessId).single<ListingBusiness>(),
    db.from("scan_sources").select("domain, top_url, title, count, kind").eq("scan_id", scanId),
    db.from("scan_competitors").select("domain").eq("scan_id", scanId),
  ]);
  if (!biz.data) return "failed";

  const listings = await buildListings(biz.data, sources.data ?? [], (comps.data ?? []).map((c) => c.domain).filter(Boolean) as string[]);
  if (!listings) {
    await db.from("reports").update({ listings_started_at: null }).eq("scan_id", scanId);
    return "failed";
  }
  const texts = report.data.fix_pack as FixPack | null;
  const tasks = texts ? mergeListingTasks(report.data.tasks as Task[], [...listings.foundation, ...listings.nicheSites], texts) : report.data.tasks;
  await db.from("reports").update({ listings, tasks }).eq("scan_id", scanId);
  return "done";
}

import { apiError, checkScanAccess } from "@/lib/api";
import type { FixPack } from "@/lib/pipeline/fix-pack";
import { buildListings, type ListingBusiness } from "@/lib/pipeline/listings";
import { mergeListingTasks, type Task } from "@/lib/pipeline/tasks";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 60;

/**
 * Check where the business is listed, after its full report is saved. The
 * report page calls this when the section is empty; a lease keeps it to one
 * run. Listing tasks are folded into the report's top 5.
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/scans/[id]/listings">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  if (access.scan.kind !== "full" || !["done", "partial"].includes(access.scan.status)) return apiError(409, "not_ready", "The report isn't finished yet.");

  const db = supabaseAdmin();
  const report = await db.from("reports").select("listings, fix_pack, tasks").eq("scan_id", id).maybeSingle();
  if (!report.data) return apiError(409, "not_ready", "The report isn't saved yet.");
  if (report.data.listings) return Response.json({ ok: true, done: true });

  const cutoff = new Date(Date.now() - 90_000).toISOString();
  const lease = await db.from("reports").update({ listings_started_at: new Date().toISOString() })
    .eq("scan_id", id).is("listings", null).or(`listings_started_at.is.null,listings_started_at.lt.${cutoff}`).select("scan_id");
  if (!lease.data?.length) return Response.json({ ok: true, running: true });

  const [biz, sources, comps] = await Promise.all([
    db.from("businesses").select("id, name, aliases, domain, website, category, city, region, country, services, niche").eq("id", access.business.id).single<ListingBusiness>(),
    db.from("scan_sources").select("domain, top_url, title, count, kind").eq("scan_id", id),
    db.from("scan_competitors").select("domain").eq("scan_id", id),
  ]);
  if (!biz.data) return apiError(404, "not_found", "Business not found");

  const listings = await buildListings(biz.data, sources.data ?? [], (comps.data ?? []).map((c) => c.domain).filter(Boolean) as string[]);
  if (!listings) {
    await db.from("reports").update({ listings_started_at: null }).eq("scan_id", id);
    return apiError(502, "listings_failed", "Couldn't check listings right now.");
  }
  const texts = report.data.fix_pack as FixPack | null;
  const tasks = texts ? mergeListingTasks(report.data.tasks as Task[], [...listings.foundation, ...listings.nicheSites], texts) : report.data.tasks;
  await db.from("reports").update({ listings, tasks }).eq("scan_id", id);
  return Response.json({ ok: true, done: true });
}

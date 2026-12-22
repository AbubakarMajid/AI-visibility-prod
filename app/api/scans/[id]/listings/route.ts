import { apiError, checkScanAccess } from "@/lib/api";
import { ensureListings } from "@/lib/pipeline/listings-run";

export const maxDuration = 60;

/** Check where the business is listed, after its full report is saved. The report page calls this when the section is empty. */
export async function POST(_req: Request, ctx: RouteContext<"/api/scans/[id]/listings">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  if (access.scan.kind !== "full" || !["done", "partial"].includes(access.scan.status)) return apiError(409, "not_ready", "The report isn't finished yet.");

  const result = await ensureListings(id, access.business.id);
  if (result === "not_ready") return apiError(409, "not_ready", "The report isn't saved yet.");
  if (result === "failed") return apiError(502, "listings_failed", "Couldn't check listings right now.");
  return Response.json(result === "running" ? { ok: true, running: true } : { ok: true, done: true });
}

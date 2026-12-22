import { apiError, checkScanAccess } from "@/lib/api";
import { progress } from "@/lib/pipeline/run-answers";

export async function GET(_req: Request, ctx: RouteContext<"/api/scans/[id]">) {
  const { id } = await ctx.params;
  // Access check and progress in parallel; progress is only returned if access passes.
  const [access, p] = await Promise.all([checkScanAccess(id), progress(id).catch(() => null)]);
  if (!access || !p) return apiError(404, "not_found", "Scan not found");
  const { kind, score, mentions, links, answered, business_id } = access.scan;
  return Response.json({ ...p, kind, score, mentions, links, answered, business_id });
}

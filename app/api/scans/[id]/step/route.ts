import { apiError, checkScanAccess } from "@/lib/api";
import { progress, runPendingAnswers } from "@/lib/pipeline/run-answers";

export const maxDuration = 60;

/** Run one time-boxed batch of the scan. The scan page calls this in a loop. */
export async function POST(_req: Request, ctx: RouteContext<"/api/scans/[id]/step">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  try {
    return Response.json(await runPendingAnswers(id, 25_000, 55_000));
  } catch (e) {
    console.error("step failed", id, e);
    return apiError(500, "step_failed", "This batch failed; retrying will continue where it stopped.");
  }
}

/** Read-only progress, polled by the scan page while a POST batch is still running. */
export async function GET(_req: Request, ctx: RouteContext<"/api/scans/[id]/step">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  return Response.json(await progress(id), { headers: { "cache-control": "no-store" } });
}

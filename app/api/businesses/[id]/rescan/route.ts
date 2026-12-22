import { after } from "next/server";
import { apiError, routeError } from "@/lib/api";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { isAdmin } from "@/lib/env";
import { createScan, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Admin-only re-scan for demos and support. Users get the weekly scan only. */
export async function POST(_req: Request, ctx: RouteContext<"/api/businesses/[id]/rescan">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user || !isAdmin(user.email)) return apiError(403, "forbidden", "Admins only");
  const { data: biz } = await supabaseAdmin().from("businesses").select("id, category, city, region, country, services, domain, custom_questions").eq("id", id).maybeSingle();
  if (!biz) return apiError(404, "not_found", "Business not found");
  let scanId: string;
  try {
    scanId = await createScan(biz, "full");
  } catch (e) {
    if (e instanceof ScanInProgressError) return apiError(409, "scan_running", "A scan is already running for this business.");
    return routeError("POST /api/businesses/[id]/rescan", e, "Something went wrong. Please try again.");
  }
  after(() => runPendingAnswers(scanId, 30_000, 55_000).catch((e) => console.error("runPendingAnswers failed", scanId, e)));
  return Response.json({ scanId });
}

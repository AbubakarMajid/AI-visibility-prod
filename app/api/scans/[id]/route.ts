import { apiError, checkScanAccess } from "@/lib/api";
import { progress } from "@/lib/pipeline/run-answers";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function GET(_req: Request, ctx: RouteContext<"/api/scans/[id]">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  const [p, s] = await Promise.all([
    progress(id),
    supabaseAdmin().from("scans").select("kind, score, mentions, links, answered, business_id").eq("id", id).single(),
  ]);
  return Response.json({ ...p, ...s.data });
}

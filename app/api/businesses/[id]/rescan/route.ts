import { after } from "next/server";
import { apiError } from "@/lib/api";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { isAdmin } from "@/lib/env";
import { createScan } from "@/lib/pipeline/create-scan";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Admin-only re-scan for demos and support. Users get the weekly scan only. */
export async function POST(_req: Request, ctx: RouteContext<"/api/businesses/[id]/rescan">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user || !isAdmin(user.email)) return apiError(403, "forbidden", "Admins only");
  const { data: biz } = await supabaseAdmin().from("businesses").select("id, category, city, region, country, services").eq("id", id).maybeSingle();
  if (!biz) return apiError(404, "not_found", "Business not found");
  const scanId = await createScan(biz, "full");
  after(() => runPendingAnswers(scanId, 30_000, 55_000).catch(() => {}));
  return Response.json({ scanId });
}

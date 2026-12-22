import { apiError, routeError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const UUID = /^[0-9a-f-]{36}$/i;

/** Stop watching a competitor. */
export async function DELETE(_req: Request, ctx: RouteContext<"/api/businesses/[id]/competitors/[cid]">) {
  const { id, cid } = await ctx.params;
  if (!UUID.test(id) || !UUID.test(cid)) return apiError(404, "not_found", "Not found");
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const db = supabaseAdmin();
  const { data: biz } = await db.from("businesses").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!biz) return apiError(404, "not_found", "Business not found");
  const { error } = await db.from("watched_competitors").delete().eq("id", cid).eq("business_id", id);
  if (error) return routeError("DELETE /api/businesses/[id]/competitors/[cid]", error, "Couldn't remove that competitor. Please try again.");
  return Response.json({ ok: true });
}

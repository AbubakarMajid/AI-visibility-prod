import { apiError } from "@/lib/api";
import { getAccessPlan } from "@/lib/entitlements";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

/** After a downgrade: resume weekly scans for the business the user keeps. */
export async function POST(_req: Request, ctx: RouteContext<"/api/businesses/[id]/keep">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const db = supabaseAdmin();
  const plan = await getAccessPlan(user);
  const { data: rows } = await db.from("businesses").select("id, tracking_paused").eq("owner_id", user.id).eq("tracked", true);
  const target = rows?.find((b) => b.id === id);
  if (!target) return apiError(404, "not_found", "Business not found");
  const active = (rows ?? []).filter((b) => !b.tracking_paused && b.id !== id).length;
  if (active + 1 > plan.businessLimit) return apiError(403, "plan_limit", "Your plan's tracking slots are full.");
  await db.from("businesses").update({ tracking_paused: false }).eq("id", id);
  return Response.json({ ok: true });
}

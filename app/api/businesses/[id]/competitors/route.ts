import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { getAccessPlan, WATCH_LIMIT } from "@/lib/entitlements";
import { normalizeDomain } from "@/lib/pipeline/match";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const Body = z.object({
  name: z.string().trim().min(1).max(120),
  domain: z.string().trim().max(253).nullish(),
});

/** Watch a competitor for one of your tracked businesses. */
export async function POST(req: Request, ctx: RouteContext<"/api/businesses/[id]/competitors">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const db = supabaseAdmin();
  const [{ data: biz }, plan] = await Promise.all([
    db.from("businesses").select("id, name, is_check, tracked").eq("id", id).eq("owner_id", user.id).maybeSingle(),
    getAccessPlan(user),
  ]);
  if (!biz) return apiError(404, "not_found", "Business not found");
  if (biz.is_check || !biz.tracked) return apiError(400, "not_tracked", "Competitor watch is for businesses you track weekly.");
  const limit = WATCH_LIMIT[plan.plan];
  if (!limit) return apiError(403, "plan_required", "Competitor watch comes with Pro.");
  if (body.data.name.toLowerCase() === (biz.name as string).toLowerCase()) return apiError(400, "is_you", "That's your own business.");

  const domain = body.data.domain ? normalizeDomain(body.data.domain) : null;
  if (body.data.domain && !domain) return apiError(400, "bad_domain", "That website doesn't look right.");

  const { count } = await db.from("watched_competitors").select("id", { count: "exact", head: true }).eq("business_id", id);
  if ((count ?? 0) >= limit) return apiError(403, "watch_limit", `Your plan watches ${limit} competitors per business. Remove one first.`);

  const { data, error } = await db.from("watched_competitors").insert({ business_id: id, name: body.data.name, domain }).select("id").single();
  if (error?.code === "23505") return apiError(409, "already_watched", "You're already watching them.");
  if (error) return routeError("POST /api/businesses/[id]/competitors", error, "Couldn't add that competitor. Please try again.");
  return Response.json({ ok: true, id: data.id });
}

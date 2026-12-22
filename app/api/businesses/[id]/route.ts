import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { CATEGORY_KEYS } from "@/lib/pipeline/categories";
import { parseLocation } from "@/lib/pipeline/location";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const Body = z
  .object({
    name: z.string().trim().min(1).max(120),
    city: z.string().trim().max(120).nullable(),
    category: z.enum(CATEGORY_KEYS),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Nothing to update");

/** Edit a business's name, location or category. Applies from the next scan; the website can't change here. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/businesses/[id]">) {
  const { id } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const db = supabaseAdmin();
  const { data: biz } = await db.from("businesses").select("id, owner_id, is_check, name, aliases").eq("id", id).maybeSingle();
  if (!biz || biz.owner_id !== user.id || biz.is_check) return apiError(404, "not_found", "Business not found");

  const patch: Record<string, unknown> = {};
  if (body.data.name !== undefined && body.data.name !== biz.name) {
    patch.name = body.data.name;
    // Keep the old name so answers that still use it count as a mention.
    const aliases = new Set<string>([...((biz.aliases as string[] | null) ?? []), biz.name]);
    aliases.delete(body.data.name);
    patch.aliases = [...aliases].slice(0, 10);
  }
  if (body.data.city !== undefined) {
    const loc = parseLocation(body.data.city);
    Object.assign(patch, { city: loc.city, region: loc.region, country: loc.country });
  }
  if (body.data.category !== undefined) patch.category = body.data.category;
  if (Object.keys(patch).length === 0) return Response.json({ ok: true });
  const { error } = await db.from("businesses").update(patch).eq("id", id);
  if (error) return routeError("PATCH /api/businesses/[id]", error, "Couldn't save your changes. Please try again.");
  return Response.json({ ok: true });
}

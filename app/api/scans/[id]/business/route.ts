import { z } from "zod";
import { apiError, checkScanAccess, parseBody } from "@/lib/api";
import { CATEGORY_KEYS } from "@/lib/pipeline/categories";
import { resetScanQuestions } from "@/lib/pipeline/create-scan";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const maxDuration = 30;

const Body = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.enum(CATEGORY_KEYS).optional(),
});

/** Correct the inferred name or category before the first batch runs. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/scans/[id]/business">) {
  const { id } = await ctx.params;
  const access = await checkScanAccess(id);
  if (!access) return apiError(404, "not_found", "Scan not found");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const db = supabaseAdmin();
  const { data: biz } = await db.from("businesses").select("id, name, category, city, region, country, services, aliases, domain, custom_questions").eq("id", access.business.id).single();
  if (!biz) return apiError(404, "not_found", "Business not found");

  const patch: Record<string, unknown> = {};
  if (body.data.name && body.data.name !== biz.name) {
    patch.name = body.data.name;
    patch.aliases = [...new Set([biz.name, ...(biz.aliases ?? [])])].slice(0, 4); // keep the inferred name as an alias
  }
  const categoryChanged = !!body.data.category && body.data.category !== biz.category;
  if (categoryChanged) patch.category = body.data.category;
  if (Object.keys(patch).length) await db.from("businesses").update(patch).eq("id", biz.id);

  if (categoryChanged) {
    const ok = await resetScanQuestions(id, { ...biz, category: body.data.category! });
    if (!ok) return apiError(409, "already_started", "The check has already started; the name was saved.");
  }
  return Response.json({ ok: true });
}

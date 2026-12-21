import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const Body = z.object({ done: z.boolean() });

/** Tick or untick a weekly task. */
export async function PUT(req: Request, ctx: RouteContext<"/api/businesses/[id]/tasks/[key]">) {
  const { id, key } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const taskKey = decodeURIComponent(key);
  if (!/^[a-z]+:?[a-z0-9.\-]*$/i.test(taskKey) || taskKey.length > 120) return apiError(400, "bad_key", "Unknown task");

  const db = supabaseAdmin();
  const { data: biz } = await db.from("businesses").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!biz) return apiError(404, "not_found", "Business not found");
  if (body.data.done) await db.from("task_progress").upsert({ business_id: id, task_key: taskKey, done_at: new Date().toISOString() });
  else await db.from("task_progress").delete().eq("business_id", id).eq("task_key", taskKey);
  return Response.json({ ok: true });
}

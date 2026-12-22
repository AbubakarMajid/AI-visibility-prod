import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

// `done` is the report's tick box; `status` is the Fixes tab.
const Body = z.union([
  z.object({ done: z.boolean() }),
  z.object({ status: z.enum(["todo", "in_progress", "done", "skipped"]) }),
]);

/** Set a fix's state. "To do" removes the row; "done" records the score at that moment. */
export async function PUT(req: Request, ctx: RouteContext<"/api/businesses/[id]/tasks/[key]">) {
  const { id, key } = await ctx.params;
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const taskKey = decodeURIComponent(key);
  if (!/^[a-z]+(:[a-z0-9.\-]+)*$/i.test(taskKey) || taskKey.length > 120) return apiError(400, "bad_key", "Unknown task");
  const status = "status" in body.data ? body.data.status : body.data.done ? "done" : "todo";

  const db = supabaseAdmin();
  const { data: biz } = await db.from("businesses").select("id").eq("id", id).eq("owner_id", user.id).maybeSingle();
  if (!biz) return apiError(404, "not_found", "Business not found");

  const now = new Date().toISOString();
  let error;
  if (status === "todo") {
    ({ error } = await db.from("task_progress").delete().eq("business_id", id).eq("task_key", taskKey));
  } else {
    const { data: existing } = await db.from("task_progress").select("started_at").eq("business_id", id).eq("task_key", taskKey).maybeSingle();
    let score: number | null = null;
    if (status === "done") {
      const { data: last } = await db.from("scans").select("score").eq("business_id", id).eq("kind", "full").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
      score = (last?.score as number | null) ?? null;
    }
    ({ error } = await db.from("task_progress").upsert({
      business_id: id,
      task_key: taskKey,
      status,
      started_at: existing?.started_at ?? (status === "in_progress" ? now : null),
      done_at: status === "done" ? now : null,
      score_at_done: score,
      updated_at: now,
    }));
  }
  if (error) return routeError("PUT /api/businesses/[id]/tasks/[key]", error, "Couldn't save that. Please try again.");
  return Response.json({ ok: true });
}

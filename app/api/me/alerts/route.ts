import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const Body = z
  .object({ alert_score_drop: z.boolean(), alert_new_competitor: z.boolean(), alert_weekly_summary: z.boolean() })
  .partial()
  .refine((o) => Object.keys(o).length > 0, "Nothing to update");

export async function PATCH(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const { error } = await supabaseAdmin().from("profiles").update(body.data).eq("id", user.id);
  if (error) return routeError("PATCH /api/me/alerts", error, "Couldn't save your alert settings. Please try again.");
  return Response.json({ ok: true });
}

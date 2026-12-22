import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const Body = z.object({ full_name: z.string().trim().max(80).nullable() });

export async function PATCH(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const { error } = await supabaseAdmin().from("profiles").update({ full_name: body.data.full_name || null }).eq("id", user.id);
  if (error) return routeError("PATCH /api/me/profile", error, "Couldn't save your profile. Please try again.");
  return Response.json({ ok: true });
}

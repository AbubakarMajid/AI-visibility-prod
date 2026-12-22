import { z } from "zod";
import { apiError, parseBody } from "@/lib/api";
import { paddle } from "@/lib/paddle";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser, supabaseServer } from "@/lib/supabase/server";

const Body = z.object({ confirm: z.string().trim() });

/**
 * Permanently delete the signed-in account. Any live Paddle subscription is
 * cancelled immediately first; if Paddle refuses, nothing is deleted, so we
 * never leave a user being billed for an account that no longer exists.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  if (body.data.confirm.toLowerCase() !== (user.email ?? "").toLowerCase()) {
    return apiError(400, "confirm_mismatch", "Type your email address exactly to confirm.");
  }
  const db = supabaseAdmin();

  const { data: subs } = await db.from("subscriptions").select("paddle_subscription_id, status").eq("user_id", user.id);
  for (const s of subs ?? []) {
    if (!["active", "trialing", "past_due", "paused"].includes(s.status)) continue;
    try {
      await paddle().subscriptions.cancel(s.paddle_subscription_id, { effectiveFrom: "immediately" });
    } catch (e) {
      console.error("delete: cancel failed", s.paddle_subscription_id, e);
      return apiError(502, "paddle_error", "We couldn't cancel your subscription with Paddle, so nothing was deleted. Try again, or cancel it in Billing first.");
    }
  }

  // Businesses cascade to scans, answers, reports, sources and task progress.
  const del = await db.from("businesses").delete().eq("owner_id", user.id);
  if (del.error) return apiError(500, "delete_failed", "Couldn't delete your data. Nothing else was changed; try again.");
  await db.from("usage_counters").delete().like("key", `%:${user.id}:%`);
  // Profile and subscription rows cascade from the auth user.
  const gone = await db.auth.admin.deleteUser(user.id);
  if (gone.error) return apiError(500, "delete_failed", "Your data was removed but the login couldn't be. Contact support.");

  const sb = await supabaseServer();
  await sb.auth.signOut({ scope: "local" }).catch(() => {});
  return Response.json({ ok: true });
}

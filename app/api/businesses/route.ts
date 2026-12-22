import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { getAccessPlan } from "@/lib/entitlements";
import { createScan } from "@/lib/pipeline/create-scan";
import { bumpCounter, keys, trackingAllowance } from "@/lib/rate-limit";
import { parseLocation } from "@/lib/pipeline/location";
import { resolveBusiness, SiteUnavailableError } from "@/lib/pipeline/resolve-business";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

const Body = z.object({
  website: z.string().trim().min(3).max(300),
  city: z.string().trim().max(120).nullable().optional(),
  /** Settings → "Replace website": stop tracking this one and add the new site in its slot. */
  replaces: z.string().uuid().optional(),
});

/** Add a tracked business from the empty state and start its full scan. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const db = supabaseAdmin();
  const plan = await getAccessPlan(user);
  if (plan.plan === "free") return apiError(403, "plan_limit", "Tracking needs a paid plan.");
  const allowance = await trackingAllowance(user.id, plan);
  if (allowance.left <= 0) {
    return apiError(403, "swap_limit", `You've used this month's ${allowance.swaps} business swaps. You can add another on the 1st, or use the Checker for a one-off report.`);
  }
  let replaced: string | null = null;
  if (body.data.replaces) {
    const { data: old } = await db.from("businesses").select("id, owner_id, is_check").eq("id", body.data.replaces).maybeSingle();
    if (!old || old.owner_id !== user.id || old.is_check) return apiError(404, "not_found", "Business not found");
    replaced = old.id;
  }
  const { count } = await db.from("businesses").select("id", { count: "exact", head: true })
    .eq("owner_id", user.id).eq("tracked", true).eq("is_check", false).neq("id", replaced ?? "00000000-0000-0000-0000-000000000000");
  if ((count ?? 0) >= plan.businessLimit) {
    return apiError(403, "plan_limit", `Your plan tracks ${plan.businessLimit} business${plan.businessLimit > 1 ? "es" : ""}. Stop tracking one in Profile → Businesses first.`);
  }

  const loc = parseLocation(body.data.city);
  let r;
  try {
    r = await resolveBusiness(body.data.website, loc.display);
  } catch (e) {
    if (e instanceof SiteUnavailableError) return apiError(422, "no_website", "We couldn't open that website. Check the address and try again.");
    return routeError("POST /api/businesses", e, "Something went wrong. Please try again.");
  }
  const ins = await db
    .from("businesses")
    .insert({
      owner_id: user.id, name: r.name, aliases: r.aliases, category: r.category, services: r.services, phone: r.phone,
      website: r.website, domain: r.domain, site_facts: r.facts, city: loc.city, region: loc.region, country: loc.country,
      tracked: true, next_scan_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    })
    .select("id, category, city, region, country, services, domain, custom_questions")
    .single();
  if (ins.error) return routeError("POST /api/businesses", ins.error, "Couldn't add that business. Please try again.");
  // Only after the new site was read and saved, so a typo doesn't cost the old slot.
  if (replaced) await db.from("businesses").update({ tracked: false, tracking_paused: false, next_scan_at: null }).eq("id", replaced);
  await bumpCounter(keys.trackStarts(user.id));
  const scanId = await createScan(ins.data, "full", loc.display, { review: true });
  return Response.json({ businessId: ins.data.id, scanId });
}

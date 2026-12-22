import { z } from "zod";
import { apiError, parseBody, routeError } from "@/lib/api";
import { activeEngines } from "@/lib/engines";
import { getAccessPlan } from "@/lib/entitlements";
import { env, isAdmin } from "@/lib/env";
import { createScan } from "@/lib/pipeline/create-scan";
import { parseLocation } from "@/lib/pipeline/location";
import { FULL_QUESTIONS } from "@/lib/pipeline/questions";
import { resolveBusiness, SiteUnavailableError } from "@/lib/pipeline/resolve-business";
import { bumpCounter, CHECKS_PER_MONTH, getCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

const Body = z.object({
  website: z.string().trim().min(3).max(300),
  city: z.string().trim().max(120).nullable().optional(), // blank = no location
});

/**
 * Checker: a one-off full report on any website, outside the tracked
 * businesses. Pro 15 and Agency 25 a month; admins are unlimited for testing.
 * Never re-scanned weekly and never counted against the tracking limit.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const plan = await getAccessPlan(user);
  const admin = isAdmin(user.email);
  const limit = CHECKS_PER_MONTH[plan.plan];
  if (!admin && limit === 0) return apiError(403, "plan_required", "Extra checks come with Pro and Agency.");
  if (!admin && (await getCounter(keys.checks(user.id))) >= limit) {
    return apiError(429, "check_limit", `You've used all ${limit} checks this month. They reset on the 1st.`);
  }
  if ((await getCounter(keys.spend())) + FULL_QUESTIONS * activeEngines().length > env("MAX_ENGINE_CALLS_PER_DAY")) {
    return apiError(503, "busy", "We're busy right now. Please try again in an hour.");
  }

  const loc = parseLocation(body.data.city);
  let r;
  try {
    r = await resolveBusiness(body.data.website, loc.display);
  } catch (e) {
    if (e instanceof SiteUnavailableError) return apiError(422, "no_website", "We couldn't open that website. Check the address and try again.");
    return routeError("POST /api/checks", e, "Something went wrong. Please try again.");
  }

  const db = supabaseAdmin();
  const ins = await db
    .from("businesses")
    .insert({
      owner_id: user.id, is_check: true, tracked: false, name: r.name, aliases: r.aliases, category: r.category, services: r.services,
      phone: r.phone, website: r.website, domain: r.domain, site_facts: r.facts, city: loc.city, region: loc.region, country: loc.country,
    })
    .select("id, category, city, region, country, services, domain, custom_questions")
    .single();
  if (ins.error) return routeError("POST /api/checks", ins.error, "Couldn't start that check. Please try again.");

  const scanId = await createScan(ins.data, "full", loc.display, { review: true });
  await bumpCounter(keys.checks(user.id));
  return Response.json({ businessId: ins.data.id, scanId });
}

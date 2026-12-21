import { z } from "zod";
import { after } from "next/server";
import { apiError, parseBody } from "@/lib/api";
import { getUserPlan } from "@/lib/entitlements";
import { createScan } from "@/lib/pipeline/create-scan";
import { parseLocation } from "@/lib/pipeline/location";
import { resolveBusiness, SiteUnavailableError } from "@/lib/pipeline/resolve-business";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

const Body = z.object({ website: z.string().trim().min(3).max(300), city: z.string().trim().min(2).max(120) });

/** Add a tracked business from the empty state and start its full scan. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return apiError(401, "signed_out", "Sign in first");
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;

  const db = supabaseAdmin();
  const plan = await getUserPlan(user.id);
  const { count } = await db.from("businesses").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("tracked", true);
  if ((count ?? 0) >= plan.businessLimit) {
    return apiError(403, "plan_limit", plan.plan === "free" ? "Tracking needs a paid plan." : `Your plan tracks ${plan.businessLimit} business${plan.businessLimit > 1 ? "es" : ""}.`);
  }

  const loc = parseLocation(body.data.city);
  let r;
  try {
    r = await resolveBusiness(body.data.website, loc.display);
  } catch (e) {
    if (e instanceof SiteUnavailableError) return apiError(422, "no_website", "We couldn't open that website. Check the address and try again.");
    throw e;
  }
  const ins = await db
    .from("businesses")
    .insert({
      owner_id: user.id, name: r.name, aliases: r.aliases, category: r.category, services: r.services, phone: r.phone,
      website: r.website, domain: r.domain, site_facts: r.facts, city: loc.city, region: loc.region, country: loc.country,
      tracked: true, next_scan_at: new Date(Date.now() + 7 * 864e5).toISOString(),
    })
    .select("id, category, city, region, country, services")
    .single();
  if (ins.error) return apiError(500, "insert_failed", ins.error.message);
  const scanId = await createScan(ins.data, "full", loc.display);
  after(() => runPendingAnswers(scanId, 30_000, 55_000).catch(() => {}));
  return Response.json({ businessId: ins.data.id, scanId });
}

import "server-only";
import { activeEngines } from "@/lib/engines";
import { env } from "@/lib/env";
import { FREE_CHECKS, bumpCounter, getCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Category } from "./categories";
import { createScan } from "./create-scan";
import { parseLocation } from "./location";
import { normalizeDomain } from "./match";
import { FREE_QUESTIONS } from "./questions";
import { normalizeWebsite, resolveBusiness, SiteUnavailableError } from "./resolve-business";

export type StartInput = {
  website: string | null;
  city: string | null; // empty = no location
  manual: { name: string; category: Category } | null;
};

export type StartResult =
  | { ok: true; scanId: string; cached: boolean; business: { id: string; name: string; category: string; city: string; domain: string | null } }
  | { ok: false; status: number; code: "rate_limited" | "busy" | "no_website" | "bad_input"; message: string };

const DAY_MS = 24 * 3600 * 1000;

export async function startFreeScan(input: StartInput, who: { ip: string; anonToken: string; userId: string | null; admin?: boolean; paid?: boolean }): Promise<StartResult> {
  const db = supabaseAdmin();
  const loc = parseLocation(input.city);
  const domain = input.website ? normalizeDomain(input.website) : null;
  if (input.website && !domain) return { ok: false, status: 400, code: "bad_input", message: "That doesn't look like a website address." };

  // 24 h cache: same domain + city returns the recent scan (copied for a new visitor). Doesn't count.
  if (domain) {
    const cached = await findRecentScan(domain, loc.city);
    if (cached) {
      const mine = cached.owner_id ? cached.owner_id === who.userId : cached.anon_token === who.anonToken;
      const scanId = mine ? cached.scan_id : await cloneFreeScan(cached.scan_id, cached.business_id, who);
      return { ok: true, scanId, cached: true, business: await businessForScan(scanId) };
    }
  }

  // Free-check limits. Paid plans and admins have none; local dev skips them too (every visitor is ::1).
  const limited = !who.admin && !who.paid && process.env.NODE_ENV === "production";
  if (limited) {
    const blocked = await freeCheckBlock(who);
    if (blocked) return { ok: false, status: 429, code: "rate_limited", message: blocked };
  }
  if ((await getCounter(keys.spend())) + FREE_QUESTIONS * activeEngines().length > env("MAX_ENGINE_CALLS_PER_DAY")) {
    return { ok: false, status: 503, code: "busy", message: "We're busy right now. Please try again in an hour." };
  }

  // Resolve the business from its website, or from what the user typed.
  let row: Record<string, unknown>;
  if (input.manual) {
    row = { name: input.manual.name, category: input.manual.category, website: input.website ? normalizeWebsite(input.website) : null, domain, aliases: [], services: [] };
  } else {
    if (!input.website) return { ok: false, status: 400, code: "bad_input", message: "Enter your website, or your business name." };
    try {
      const r = await resolveBusiness(input.website, loc.display);
      row = { name: r.name, aliases: r.aliases, category: r.category, services: r.services, phone: r.phone, website: r.website, domain: r.domain, site_facts: r.facts };
    } catch (e) {
      if (e instanceof SiteUnavailableError) {
        return { ok: false, status: 422, code: "no_website", message: "We couldn't open that website. Tell us your business name and we'll check it anyway." };
      }
      throw e;
    }
  }

  const ins = await db
    .from("businesses")
    .insert({ ...row, city: loc.city, region: loc.region, country: loc.country, anon_token: who.anonToken, owner_id: who.userId })
    .select("id, name, category, city, region, country, services, domain")
    .single();
  if (ins.error) throw ins.error;

  const scanId = await createScan(ins.data, "free", loc.display, { review: true });
  if (limited) {
    await Promise.all(
      who.userId
        ? [bumpCounter(keys.userDay(who.userId)), bumpCounter(keys.ip(who.ip))]
        : [bumpCounter(keys.ip30(who.ip)), bumpCounter(keys.browser(who.anonToken))],
    );
  }

  return { ok: true, scanId, cached: false, business: { id: ins.data.id, name: ins.data.name, category: ins.data.category, city: ins.data.city, domain: ins.data.domain } };
}

async function findRecentScan(domain: string, city: string) {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const { data } = await db
    .from("businesses")
    .select("id, owner_id, anon_token, city, scans!inner(id, kind, status, created_at)")
    .eq("domain", domain)
    .ilike("city", city.replace(/[%_\\]/g, (c) => `\\${c}`))
    .eq("scans.kind", "free")
    .in("scans.status", ["done", "partial"])
    .gte("scans.created_at", since)
    .order("created_at", { ascending: false })
    .limit(1);
  const b = data?.[0] as { id: string; owner_id: string | null; anon_token: string | null; scans: { id: string }[] } | undefined;
  if (!b || !b.scans.length) return null;
  return { business_id: b.id, owner_id: b.owner_id, anon_token: b.anon_token, scan_id: b.scans[0].id };
}

async function businessForScan(scanId: string) {
  const db = supabaseAdmin();
  const s = await db.from("scans").select("business_id").eq("id", scanId).single();
  const b = await db.from("businesses").select("id, name, category, city, domain").eq("id", s.data!.business_id).single();
  return b.data!;
}

/** Copy a finished free scan (and its business) to a new visitor. No engine calls. */
async function cloneFreeScan(scanId: string, businessId: string, who: { anonToken: string; userId: string | null }) {
  const db = supabaseAdmin();
  const { data: b } = await db.from("businesses").select("*").eq("id", businessId).single();
  const { id: _id, created_at: _c, owner_id: _o, anon_token: _a, tracked: _t, next_scan_at: _n, tracking_paused: _p, ...rest } = b!;
  const nb = await db.from("businesses").insert({ ...rest, anon_token: who.anonToken, owner_id: who.userId }).select("id").single();

  const { data: s } = await db.from("scans").select("*").eq("id", scanId).single();
  const { id: _sid, created_at: _sc, business_id: _sb, ...srest } = s!;
  const ns = await db.from("scans").insert({ ...srest, business_id: nb.data!.id }).select("id").single();
  const newId = ns.data!.id;

  const strip = <T extends Record<string, unknown>>(rows: T[] | null) => (rows ?? []).map(({ id: _x, scan_id: _y, ...r }) => ({ ...r, scan_id: newId }));
  const [a, c, so] = await Promise.all([
    db.from("answers").select("*").eq("scan_id", scanId),
    db.from("scan_competitors").select("*").eq("scan_id", scanId),
    db.from("scan_sources").select("*").eq("scan_id", scanId),
  ]);
  await Promise.all([
    db.from("answers").insert(strip(a.data)),
    c.data?.length ? db.from("scan_competitors").insert(strip(c.data)) : null,
    so.data?.length ? db.from("scan_sources").insert(strip(so.data)) : null,
  ]);
  return newId;
}

/** Why this person can't run another free check right now, or null. */
async function freeCheckBlock(who: { ip: string; anonToken: string; userId: string | null }): Promise<string | null> {
  if (who.userId) {
    const [mine, ipTotal] = await Promise.all([getCounter(keys.userDay(who.userId)), getCounter(keys.ip(who.ip))]);
    if (mine >= FREE_CHECKS.accountPerDay) return "Free accounts get 1 check a day. Try again tomorrow, or upgrade for unlimited checks.";
    if (ipTotal >= FREE_CHECKS.accountsPerIpPerDay) return "Too many free checks from this network today. Try again tomorrow.";
    return null;
  }
  const [ip30, browser] = await Promise.all([getCounter(keys.ip30(who.ip)), getCounter(keys.browser(who.anonToken))]);
  if (browser >= FREE_CHECKS.guestPerBrowser || ip30 >= FREE_CHECKS.guestPerIp30Days) {
    return "You've used your 3 free checks. Create a free account for 1 check a day.";
  }
  return null;
}

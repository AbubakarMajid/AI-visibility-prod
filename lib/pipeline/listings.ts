import "server-only";
import * as cheerio from "cheerio";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { env } from "@/lib/env";
import { openai, withRetry } from "@/lib/llm";
import { nichePrompt, PROFILE_SEARCH_PROMPT } from "@/lib/prompts/listings";
import { safeFetch } from "@/lib/safe-fetch";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CATEGORIES, categoryLabel, type Category } from "./categories";
import { foundationFor, type ListingAction, type Platform } from "./listing-catalog";
import { cityKey, parseLocation } from "./location";
import { hostMatches, linksDomain, mentionsName, normalizeDomain, normalizeName } from "./match";
import { sourceKind } from "./rollup";

/**
 * "Where you should be listed": foundation listings for the business type and
 * the sites AI leans on for its niche, each checked before it's recommended:
 *   listed     we found their page and it's them
 *   not_found  we looked and they aren't there (this is what we recommend)
 *   unknown    the site couldn't be checked: shown as "check this yourself"
 */
export type ListingState = "listed" | "not_found" | "unknown";

export type ListingRow = {
  key: string;
  group: "foundation" | "niche";
  name: string;
  domain: string;
  url: string | null; // their profile (listed) or the page to get onto (niche)
  state: ListingState;
  evidence: "your_site" | "lookup" | "search" | "page" | null;
  action: ListingAction;
  why: string;
  how: string;
  signup: string | null;
  weight: number; // task priority
  citations: number; // times AI cited this site for the niche
  isList?: boolean; // a GitHub-style list: the copy is a one-line entry
};

export type Listings = { niche: string | null; foundation: ListingRow[]; nicheSites: ListingRow[]; checkedAt: string };

export type ListingBusiness = {
  id: string;
  name: string;
  aliases: string[];
  domain: string | null;
  website: string | null;
  category: string;
  city: string;
  region: string | null;
  country: string | null;
  services: string[];
  niche?: string | null;
};

type Reviewed = { domain: string; top_url: string | null; title: string | null; count: number; kind: string };

const TOTAL_BUDGET_MS = 40_000;
const REUSE_DAYS = 6;

/** Compact form of a name for matching inside URLs: "Franklin Barbecue" -> "franklinbarbecue". */
function compact(s: string): string {
  return normalizeName(s).replace(/[^a-z0-9]/g, "");
}

/** True when a profile URL (or its title) is clearly about this business. */
function urlIsAbout(url: string, title: string | null, b: ListingBusiness): boolean {
  const hay = compact(`${decodeURIComponent(url)} ${title ?? ""}`);
  const keys = [b.name, ...b.aliases, b.domain?.split(".")[0] ?? ""].map(compact).filter((k) => k.length >= 4);
  return keys.some((k) => hay.includes(k));
}

async function readPage(url: string, timeoutMs = 6000): Promise<{ ok: boolean; status: number; url: string; html: string; text: string }> {
  try {
    const r = await safeFetch(url, timeoutMs);
    const $ = cheerio.load(r.body);
    $("script, style, noscript, svg").remove();
    return { ok: r.status < 400, status: r.status, url: r.url, html: r.body, text: $("body").text().replace(/\s+/g, " ").trim() };
  } catch {
    return { ok: false, status: 0, url, html: "", text: "" };
  }
}

/** Every link on the homepage and contact/about pages: businesses link their own profiles. */
async function ownSiteLinks(website: string): Promise<string[]> {
  const origin = new URL(website).origin;
  const pages = await Promise.all([website, `${origin}/contact`, `${origin}/about`].map((u) => readPage(u, 6000)));
  const links = new Set<string>();
  for (const p of pages) {
    if (!p.ok || !p.html) continue;
    const $ = cheerio.load(p.html);
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (!href) return;
      try {
        links.add(new URL(href, p.url).toString());
      } catch {
        /* skip */
      }
    });
  }
  return [...links];
}

/** Trustpilot pages are named after the domain. */
async function trustpilot(domain: string): Promise<{ state: ListingState; url: string | null }> {
  const url = `https://www.trustpilot.com/review/${domain}`;
  const p = await readPage(url, 7000);
  if (p.status === 404) return { state: "not_found", url: null };
  if (p.ok && (p.text.toLowerCase().includes(domain) || /review/i.test(p.url))) return { state: "listed", url: p.url };
  return { state: "unknown", url: null };
}

/** Wikidata: an item whose "official website" (P856) is their site. Free API. */
async function wikidata(domain: string): Promise<{ state: ListingState; url: string | null }> {
  const variants = [`https://${domain}`, `https://${domain}/`, `https://www.${domain}`, `https://www.${domain}/`, `http://${domain}`, `http://www.${domain}/`];
  const q = variants.map((v) => `haswbstatement:P856=${v}`).join("|");
  try {
    const r = await safeFetch(`https://www.wikidata.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=${encodeURIComponent(q)}`, 7000);
    if (r.status >= 400) return { state: "unknown", url: null };
    const hit = (JSON.parse(r.body)?.query?.search ?? [])[0]?.title as string | undefined;
    return hit ? { state: "listed", url: `https://www.wikidata.org/wiki/${hit}` } : { state: "not_found", url: null };
  } catch {
    return { state: "unknown", url: null };
  }
}

const Profiles = z.object({ profiles: z.array(z.object({ site_key: z.string(), url: z.string(), title: z.string().nullable() })) });

/**
 * One web search call covering every searchable platform. Returns candidate
 * profile URLs, plus the queries the model actually ran: a site only counts as
 * "searched" if one of those queries targeted it.
 */
async function searchProfiles(b: ListingBusiness, platforms: Platform[], signal: AbortSignal): Promise<{ found: { site_key: string; url: string; title: string | null }[]; queries: string[] }> {
  if (!platforms.length) return { found: [], queries: [] };
  const where = b.city ? ` in ${[b.city, b.region].filter(Boolean).join(", ")}` : "";
  const res = await withRetry("listing_profiles", () => openai().responses.parse(
    {
      model: env("OPENAI_ANSWER_MODEL"),
      reasoning: { effort: "none" },
      temperature: 0, // a lookup, not writing: same business, same result
      instructions: PROFILE_SEARCH_PROMPT,
      input: `Business: ${b.name}${where}. Website: ${b.domain ?? "none"}. Also known as: ${b.aliases.join(", ") || "-"}.\nSites:\n${platforms.map((p) => `- ${p.key}: ${p.name} (${p.domain})`).join("\n")}`,
      tools: [{ type: "web_search", search_context_size: "low" }],
      max_tool_calls: Math.min(10, platforms.length + 2),
      text: { format: zodTextFormat(Profiles, "profiles") },
      prompt_cache_key: "shortlisted:listing_profiles",
    },
    { signal, timeout: 35_000 },
  ), { attempts: 2, signal });
  const queries: string[] = [];
  for (const item of res.output) {
    if (item.type !== "web_search_call" || item.action?.type !== "search") continue;
    queries.push(...(item.action.queries ?? []), ...(item.action.query ? [item.action.query] : []));
  }
  return { found: res.output_parsed?.profiles ?? [], queries: queries.map((q) => q.toLowerCase()) };
}

/** Did one of the model's search queries target this platform? */
function wasSearched(p: Platform, queries: string[]): boolean {
  const site = p.domain.split(".")[0];
  return queries.some((q) => q.includes(p.domain) || q.includes(site) || q.includes(p.name.toLowerCase()));
}

const Discovery = z.object({
  niche: z.string(),
  hubs: z.array(z.object({ url: z.string(), title: z.string().nullable(), type: z.enum(["directory", "review_site", "roundup", "forum", "github_list"]) })),
});

/** One web search for the niche's most influential pages (until our own citation counts are large). */
async function discoverNiche(b: ListingBusiness, signal: AbortSignal) {
  const what = b.category !== "other" ? categoryLabel(b.category) : b.services.slice(0, 4).join(", ");
  const where = b.city ? `${[b.city, b.region].filter(Boolean).join(", ")}` : "online";
  const res = await withRetry("listing_niche", () => openai().responses.parse(
    {
      model: env("OPENAI_ANSWER_MODEL"),
      reasoning: { effort: "none" },
      instructions: nichePrompt(b.niche),
      // No business name: we want the niche's general hubs, not pages about this business.
      input: `What the businesses in this niche offer: ${what}. Where: ${where}.`,
      tools: [{ type: "web_search", search_context_size: "low" }],
      max_tool_calls: 4,
      text: { format: zodTextFormat(Discovery, "discovery") },
      prompt_cache_key: "shortlisted:listing_niche",
    },
    { signal, timeout: 35_000 },
  ), { attempts: 2, signal });
  return res.output_parsed ?? { niche: b.niche ?? what, hubs: [] };
}

/** Confirm a search result: right site, right kind of page, and about this business. */
async function confirmProfile(url: string, title: string | null, p: Platform, b: ListingBusiness): Promise<ListingState> {
  if (!p.profile.test(url)) return "unknown";
  const page = await readPage(url, 6000);
  if (page.ok && page.text.length > 200) {
    return mentionsName(page.text, b.name, b.aliases) || linksDomain(page.html, [], b.domain) ? "listed" : "unknown";
  }
  // Blocked (many review sites refuse bots): trust it only if the URL or title is clearly theirs.
  return urlIsAbout(url, title, b) ? "listed" : "unknown";
}

function foundationRow(p: Platform, state: ListingState, url: string | null, evidence: ListingRow["evidence"]): ListingRow {
  return { key: p.key, group: "foundation", name: p.name, domain: p.domain, url, state, evidence, action: "listed", why: p.why, how: p.how, signup: p.signup, weight: p.weight, citations: 0 };
}

async function checkFoundation(b: ListingBusiness, signal: AbortSignal): Promise<ListingRow[]> {
  const group = (CATEGORIES as Record<string, { group: string }>)[b.category]?.group ?? null;
  const platforms = foundationFor(b, group);
  const rows = new Map<string, ListingRow>();

  // 1. Their own site links to the profile.
  const links = b.website ? await ownSiteLinks(b.website).catch(() => []) : [];
  for (const p of platforms) {
    const hit = links.find((l) => p.profile.test(l));
    if (hit) rows.set(p.key, foundationRow(p, "listed", hit, "your_site"));
  }

  // 2. Direct lookups.
  const lookups: Promise<void>[] = [];
  for (const p of platforms) {
    if (rows.has(p.key) || !b.domain) continue;
    if (p.key === "trustpilot") lookups.push(trustpilot(b.domain).then((r) => void (r.state !== "unknown" && rows.set(p.key, foundationRow(p, r.state, r.url, "lookup")))));
    if (p.key === "wikidata") lookups.push(wikidata(b.domain).then((r) => void rows.set(p.key, foundationRow(p, r.state, r.url, "lookup"))));
  }
  await Promise.all(lookups);

  // 3. One web search for the rest, then confirm each result.
  const toSearch = platforms.filter((p) => !rows.has(p.key) && p.searchable);
  let found: { site_key: string; url: string; title: string | null }[] = [];
  let queries: string[] = [];
  try {
    ({ found, queries } = await searchProfiles(b, toSearch, signal));
  } catch (e) {
    console.error("listings: profile search failed", b.id, e);
  }
  await Promise.all(
    toSearch.map(async (p) => {
      const candidates = found.filter((f) => f.site_key === p.key || hostMatches(normalizeDomain(f.url) ?? "", p.domain));
      for (const c of candidates) {
        const state = await confirmProfile(c.url, c.title, p, b);
        if (state === "listed") return void rows.set(p.key, foundationRow(p, "listed", c.url, "search"));
      }
      // Nothing confirmed: "not found" only if a search for this site really ran and returned nothing.
      const searched = wasSearched(p, queries);
      const absent = searched && candidates.length === 0 && p.trustMiss;
      rows.set(p.key, foundationRow(p, absent ? "not_found" : "unknown", null, searched ? "search" : null));
    }),
  );

  // 4. Sites search can't see (maps profiles) stay "check yourself" unless their site links them.
  for (const p of platforms) if (!rows.has(p.key)) rows.set(p.key, foundationRow(p, "unknown", null, null));
  return platforms.map((p) => rows.get(p.key)!);
}

const HUB_ACTION: Record<string, ListingAction> = { directory: "listed", review_site: "listed", roundup: "covered", forum: "join", github_list: "listed" };

function howFor(action: ListingAction, isList: boolean, name: string): string {
  if (isList) return "Open a pull request adding your one-line entry.";
  if (action === "covered") return `Email the author to suggest ${name} for the next update.`;
  if (action === "join") return "Add a helpful reply and say you're the owner.";
  return "Create or claim your profile in this category.";
}

function nicheKey(b: ListingBusiness, label: string | null): string {
  if (b.city) return `${b.category}|${cityKey(parseLocation([b.city, b.region, b.country].filter(Boolean).join(", ")))}`;
  return `online|${(label ?? b.services.slice(0, 2).join(" ")).toLowerCase().trim()}`;
}

/** Add this scan's real opportunities to the niche's running citation counts. */
async function recordNicheCitations(key: string, reviewed: Reviewed[]) {
  const rows = reviewed
    .filter((r) => ["directory", "blog", "community"].includes(r.kind))
    .map((r) => ({ domain: r.domain, url: r.top_url, title: r.title, kind: r.kind, count: r.count }));
  if (rows.length) await supabaseAdmin().rpc("bump_niche_sources", { p_niche: key, p_rows: rows });
}

async function checkNiche(
  b: ListingBusiness,
  label: string,
  key: string,
  discovered: z.infer<typeof Discovery>["hubs"],
  exclude: Set<string>,
): Promise<ListingRow[]> {
  const { data } = await supabaseAdmin().from("niche_sources").select("domain, url, title, kind, citations").eq("niche_key", key).order("citations", { ascending: false }).limit(30);

  type Cand = { domain: string; url: string; title: string | null; action: ListingAction; isList: boolean; citations: number; score: number };
  const byDomain = new Map<string, Cand>();
  const add = (c: Cand) => {
    const prev = byDomain.get(c.domain);
    if (!prev) byDomain.set(c.domain, c);
    else prev.score += c.score; // found both ways: stronger
  };
  for (const r of data ?? []) {
    if (!r.url) continue;
    const isList = r.domain === "github.com";
    const action: ListingAction = r.kind === "blog" ? "covered" : r.kind === "community" ? (isList ? "listed" : "join") : "listed";
    add({ domain: r.domain, url: r.url, title: r.title, action, isList, citations: r.citations, score: r.citations });
  }
  for (const h of discovered) {
    const domain = normalizeDomain(h.url);
    if (!domain) continue;
    if (urlIsAbout(h.url, h.title, b)) continue; // a page about this business is evidence, not an opportunity
    add({ domain, url: h.url, title: h.title, action: HUB_ACTION[h.type], isList: h.type === "github_list", citations: 0, score: 2 });
  }

  const picks = [...byDomain.values()]
    .filter((c) => !exclude.has(c.domain) && ![...exclude].some((d) => hostMatches(c.domain, d)))
    .filter((c) => !["other", "social", "competitor"].includes(sourceKind(c.domain)))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);

  return Promise.all(
    picks.map(async (c): Promise<ListingRow> => {
      const page = await readPage(c.url, 6000);
      const state: ListingState = page.ok && page.text.length > 200 ? (mentionsName(page.text, b.name, b.aliases) || linksDomain(page.html, [], b.domain) ? "listed" : "not_found") : "unknown";
      return {
        key: `niche:${c.domain}`,
        group: "niche",
        name: c.title?.slice(0, 90) || c.domain,
        domain: c.domain,
        url: page.ok ? page.url : c.url,
        state,
        evidence: page.ok ? "page" : null,
        action: c.action,
        isList: c.isList,
        why: c.citations > 0 ? `AI cited ${c.domain} ${c.citations} time${c.citations === 1 ? "" : "s"} for ${label}.` : `One of the top pages for ${label} in search.`,
        how: howFor(c.action, c.isList, b.name),
        signup: null,
        weight: Math.min(5, 2 + Math.ceil(c.citations / 2)),
        citations: c.citations,
      };
    }),
  );
}

/**
 * Build the listings section. Runs once per full report (reused for 6 days),
 * capped at ~40 s so a slow site can't stall the report.
 */
export async function buildListings(b: ListingBusiness, reviewed: Reviewed[], competitorDomains: string[]): Promise<Listings | null> {
  const db = supabaseAdmin();
  const recent = await db
    .from("reports")
    .select("listings, created_at, scans!inner(business_id)")
    .eq("scans.business_id", b.id)
    .not("listings", "is", null)
    .gte("created_at", new Date(Date.now() - REUSE_DAYS * 864e5).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TOTAL_BUDGET_MS);
  try {
    const [foundation, discovery] = await Promise.all([
      recent.data?.listings ? Promise.resolve((recent.data.listings as Listings).foundation) : checkFoundation(b, ctl.signal),
      discoverNiche(b, ctl.signal).catch((e) => {
        console.error("listings: discovery failed", b.id, e);
        return { niche: b.niche ?? null, hubs: [] as z.infer<typeof Discovery>["hubs"] };
      }),
    ]);

    const label = (b.niche ?? discovery.niche ?? "").trim().toLowerCase() || (b.city ? `${categoryLabel(b.category as Category)}s in ${b.city}` : "your niche");
    if (!b.niche && !b.city && discovery.niche) await db.from("businesses").update({ niche: label }).eq("id", b.id);

    const key = nicheKey(b, label);
    await recordNicheCitations(key, reviewed);
    const exclude = new Set<string>([...(b.domain ? [b.domain] : []), ...competitorDomains, ...foundation.map((f) => f.domain)]);
    const nicheSites = await checkNiche(b, label, key, discovery.hubs, exclude);

    return { niche: label, foundation, nicheSites, checkedAt: new Date().toISOString() };
  } catch (e) {
    console.error("buildListings failed", b.id, e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

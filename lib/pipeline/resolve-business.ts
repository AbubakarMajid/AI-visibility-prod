import "server-only";
import * as cheerio from "cheerio";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { BUSINESS_PROMPT } from "@/lib/prompts/business";
import { safeFetch } from "@/lib/safe-fetch";
import { CATEGORY_KEYS, type Category } from "./categories";
import { normalizeDomain } from "./match";

export type SiteFacts = {
  finalUrl: string;
  title: string | null;
  siteName: string | null;
  description: string | null;
  jsonLdBusiness: Record<string, unknown> | null;
  hasLocalBusinessJsonLd: boolean;
  hasFaq: boolean;
  phones: string[];
  h1: string | null;
  text: string;
};

export type ResolvedBusiness = {
  website: string;
  domain: string;
  name: string;
  aliases: string[];
  category: Category;
  services: string[];
  phone: string | null;
  facts: SiteFacts;
};

/** Normalise what the user typed into an https URL, or null. */
export function normalizeWebsite(input: string): string | null {
  const domain = normalizeDomain(input);
  if (!domain) return null;
  const s = input.trim();
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

const LOCAL_TYPES = /LocalBusiness|Dentist|MedicalBusiness|MedicalClinic|Restaurant|FoodEstablishment|CafeOrCoffeeShop|BeautySalon|HairSalon|NailSalon|DaySpa|HealthClub|ExerciseGym|HomeAndConstructionBusiness|Plumber|Electrician|HVACBusiness|ProfessionalService|LegalService|Attorney|AutoRepair|VeterinaryCare|RealEstateAgent|Store|Physician|Optician|Bakery|BarOrPub/i;

export function readSite(html: string, finalUrl: string): SiteFacts {
  const $ = cheerio.load(html);
  let jsonLdBusiness: Record<string, unknown> | null = null;
  let hasFaq = false;

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).text());
      const nodes: unknown[] = Array.isArray(parsed) ? parsed : parsed["@graph"] ?? [parsed];
      for (const n of nodes) {
        if (!n || typeof n !== "object") continue;
        const t = JSON.stringify((n as Record<string, unknown>)["@type"] ?? "");
        if (/FAQPage/i.test(t)) hasFaq = true;
        if (!jsonLdBusiness && LOCAL_TYPES.test(t)) jsonLdBusiness = n as Record<string, unknown>;
      }
    } catch {
      /* ignore malformed JSON-LD */
    }
  });

  const phones = new Set<string>();
  $('a[href^="tel:"]').each((_, el) => {
    const p = ($(el).attr("href") ?? "").replace(/^tel:/, "").trim();
    if (p) phones.add(p);
  });
  const ldPhone = (jsonLdBusiness as Record<string, unknown> | null)?.telephone;
  if (typeof ldPhone === "string") phones.add(ldPhone);

  $("script, style, noscript, svg").remove();
  const text = $("body").text().replace(/\s+/g, " ").trim();
  if (!hasFaq && /\b(FAQ|frequently asked questions)\b/i.test(text)) hasFaq = true;
  if (!hasFaq && $("details summary").length >= 3) hasFaq = true;

  return {
    finalUrl,
    title: $("title").first().text().trim() || null,
    siteName: $('meta[property="og:site_name"]').attr("content")?.trim() || null,
    description: $('meta[name="description"]').attr("content")?.trim() || null,
    jsonLdBusiness,
    hasLocalBusinessJsonLd: !!jsonLdBusiness,
    hasFaq,
    phones: [...phones].slice(0, 5),
    h1: $("h1").first().text().trim() || null,
    text: text.slice(0, 3000),
  };
}

const Inferred = z.object({
  name: z.string().describe("The business's public name, as customers would say it"),
  aliases: z.array(z.string()).describe("Other names it goes by: short form, owner's practice name. Max 3"),
  category: z.enum(CATEGORY_KEYS),
  services: z.array(z.string()).describe("Up to 6 main services, short"),
  phone: z.string().nullable(),
});

export class SiteUnavailableError extends Error {}

/** A readable name from the page when the AI step is unavailable. */
function fallbackName(facts: SiteFacts, domain: string): string {
  const raw = facts.siteName || facts.title?.split(/\s[|\-–—:]\s/)[0] || domain.split(".")[0];
  return raw.trim().slice(0, 120) || domain;
}

/** Fetch the homepage and infer name, aliases, category, services and phone. */
export async function resolveBusiness(websiteInput: string, cityDisplay: string): Promise<ResolvedBusiness> {
  const website = normalizeWebsite(websiteInput);
  if (!website) throw new SiteUnavailableError("That doesn't look like a website address");

  let page;
  try {
    page = await safeFetch(website);
  } catch (e) {
    throw new SiteUnavailableError(e instanceof Error ? e.message : "Site did not load");
  }
  if (page.status >= 400 || !/html/i.test(page.contentType)) {
    throw new SiteUnavailableError(`Site returned ${page.status}`);
  }
  const facts = readSite(page.body, page.url);
  const domain = normalizeDomain(page.url) ?? normalizeDomain(website)!;

  // Fetched text only goes into a fixed-schema extraction call. Never rendered or executed.
  let inferred: z.infer<typeof Inferred>;
  try {
    inferred = await structured({
      schema: Inferred,
      name: "business",
      system: BUSINESS_PROMPT,
      input: JSON.stringify({
        city: cityDisplay || undefined,
        domain,
        title: facts.title,
        og_site_name: facts.siteName,
        meta_description: facts.description,
        json_ld: facts.jsonLdBusiness,
        h1: facts.h1,
        phones: facts.phones,
        text: facts.text.slice(0, 2000),
      }),
      repeatable: true, // same homepage, same reading
      cacheDays: 7,
    });
  } catch (e) {
    // The AI step failed even after retries: carry on with what the page itself says.
    console.error("resolveBusiness: reading failed, using page facts", domain, e);
    inferred = { name: fallbackName(facts, domain), aliases: [], category: "other", services: [], phone: null };
  }

  return {
    website: page.url,
    domain,
    name: inferred.name.trim().slice(0, 120),
    aliases: inferred.aliases.map((a) => a.trim()).filter(Boolean).slice(0, 3),
    category: inferred.category,
    services: inferred.services.slice(0, 6),
    phone: inferred.phone ?? facts.phones[0] ?? null,
    facts,
  };
}

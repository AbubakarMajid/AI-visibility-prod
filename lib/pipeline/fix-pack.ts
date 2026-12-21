import "server-only";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { categoryLabel } from "./categories";
import type { BusinessRow } from "./run-answers";

export type FixPack = {
  json_ld: string;
  robots_txt: string;
  faqs: { q: string; a: string }[];
  gbp_description: string;
  gbp_categories: string[];
  llms_txt: string;
  listing_description: string;
  review_request: string;
  pitch_email: string;
  /** Added later: older reports don't have these. */
  community_reply?: string;
  list_entry?: string;
};

const Written = z.object({
  faqs: z.array(z.object({ q: z.string(), a: z.string() })).describe("Exactly 5 FAQ entries, answers 1-2 sentences"),
  gbp_description: z.string().describe("Google Business Profile description, max 700 characters"),
  gbp_categories: z.array(z.string()).describe("3 suggested Google Business Profile categories"),
  llms_summary: z.string().describe("One sentence for the top of llms.txt"),
  listing_description: z.string().describe("Directory listing description, 2-3 sentences"),
  review_request: z.string().describe("Short friendly SMS/email asking a happy customer for a Google review, with [REVIEW LINK]"),
  pitch_email: z.string().describe("Short email to a local 'best of' list author asking to be considered, with [AUTHOR NAME]"),
  community_reply: z.string().describe("2-3 sentence reply for a Reddit/forum thread where people ask for recommendations: genuinely helpful, discloses that the writer is the owner, no hard sell"),
  one_liner: z.string().describe("What the business does in under 15 words, no name, no hype"),
});

const SCHEMA_TYPES: Record<string, string> = {
  dentist: "Dentist", orthodontist: "Dentist", hair_salon: "HairSalon", barber: "HairSalon", nail_salon: "NailSalon",
  spa: "DaySpa", skin_clinic: "MedicalClinic", dermatologist: "Physician", medspa: "MedicalClinic", restaurant: "Restaurant",
  cafe: "CafeOrCoffeeShop", bakery: "Bakery", bar: "BarOrPub", gym: "ExerciseGym", yoga_pilates_studio: "SportsActivityLocation",
  plumber: "Plumber", hvac: "HVACBusiness", electrician: "Electrician", cleaning_service: "HomeAndConstructionBusiness",
  veterinarian: "VeterinaryCare", physiotherapist: "MedicalClinic", law_firm: "LegalService", real_estate_agent: "RealEstateAgent",
  auto_repair: "AutoRepair",
};

/**
 * Copy-ready fixes. The code blocks (JSON-LD, robots.txt, llms.txt skeleton)
 * are built from facts we hold, with [BRACKETS] for what we don't know, so the
 * model never invents a phone number or opening hours inside code.
 */
export async function buildFixPack(biz: BusinessRow): Promise<FixPack> {
  const label = categoryLabel(biz.category);
  const where = [biz.city, biz.region].filter(Boolean).join(", ");
  const written = await structured({
    schema: Written,
    name: "fix_pack",
    system:
      "You write short, plain, factual marketing copy for a local business. " +
      "Use only the facts given. Put anything unknown (hours, prices, years) in [BRACKETS] for the owner to fill in. " +
      "No hype words, no emoji.",
    input: JSON.stringify({ name: biz.name, type: label, city: where || "none (online business: don't mention a location)", country: biz.country, services: biz.services, website: biz.website }),
    timeoutMs: 45_000,
  });

  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": SCHEMA_TYPES[biz.category] ?? (biz.city ? "LocalBusiness" : "Organization"),
    name: biz.name,
    url: biz.website ?? undefined,
    telephone: biz.phone ?? "[YOUR PHONE]",
    // Online businesses (no city) get no street address or opening hours.
    address: biz.city
      ? {
          "@type": "PostalAddress",
          streetAddress: "[YOUR STREET ADDRESS]",
          addressLocality: biz.city,
          addressRegion: biz.region ?? undefined,
          addressCountry: biz.country ?? undefined,
        }
      : undefined,
    openingHours: biz.city ? ["[Mo-Fr 09:00-17:00]"] : undefined,
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: written.faqs.slice(0, 5).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  const origin = biz.website ? new URL(biz.website).origin : `https://${biz.domain}`;

  return {
    json_ld: `<script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n</script>\n<script type="application/ld+json">\n${JSON.stringify(faqLd, null, 2)}\n</script>`,
    robots_txt: "# Let AI search tools read the site\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /",
    faqs: written.faqs.slice(0, 5),
    gbp_description: written.gbp_description.slice(0, 750),
    gbp_categories: written.gbp_categories.slice(0, 3),
    llms_txt: `# ${biz.name}\n> ${written.llms_summary}\n\n## Pages\n- [Services](${origin}/[services])\n- [Contact and hours](${origin}/[contact])`,
    listing_description: written.listing_description,
    review_request: written.review_request,
    pitch_email: written.pitch_email,
    community_reply: written.community_reply,
    list_entry: `- [${biz.name}](${biz.website ?? origin}) - ${written.one_liner.replace(/\.$/, "")}.`,
  };
}

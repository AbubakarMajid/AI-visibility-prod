/**
 * Foundation listings: the standard places a business of its type should be
 * on, because AI assistants and Google draw on them. Hand-picked, not
 * generated. Each entry says how we can tell whether a business is there.
 */

export type ListingAction = "listed" | "covered" | "join"; // get listed / get covered / join the conversation

export type Platform = {
  key: string;
  name: string;
  domain: string;
  /** Profile pages on this site look like this (used for links and search results). */
  profile: RegExp;
  why: string;
  how: string;
  signup: string; // where to start
  /**
   * searchable: worth a web search (Google, Apple and Bing profiles live in
   * maps apps that web search can't see).
   */
  searchable: boolean;
  /**
   * A search miss proves absence only where the search index covers the
   * site well. Elsewhere (Yelp, BBB, LinkedIn...) a miss is "check yourself".
   * Tested: searching "Franklin Barbecue site:yelp.com" returns PDFs, not its page.
   */
  trustMiss: boolean;
  weight: number; // task priority, 1-5
};

const TRUST_MISS = new Set(["g2", "capterra", "trustpilot", "producthunt", "alternativeto", "tripadvisor"]);
const p = (x: Omit<Platform, "trustMiss">): Platform => ({ ...x, trustMiss: TRUST_MISS.has(x.key) });

export const LOCAL_FOUNDATION: Platform[] = [
  p({ key: "google_business", name: "Google Business Profile", domain: "google.com", profile: /(google\.[a-z.]+\/maps\/place\/|maps\.app\.goo\.gl\/|g\.page\/|business\.google\.com\/|goo\.gl\/maps\/)/i, why: "Google Maps and AI Mode read it first for local questions.", how: "Claim or create your profile, then add hours, photos and services.", signup: "https://business.google.com/create", searchable: false, weight: 5 }),
  p({ key: "apple_business", name: "Apple Business Connect", domain: "apple.com", profile: /(maps\.apple\.com\/|businessconnect\.apple\.com\/)/i, why: "Feeds Apple Maps and Siri answers.", how: "Claim your place card and check your hours and phone.", signup: "https://businessconnect.apple.com/", searchable: false, weight: 3 }),
  p({ key: "bing_places", name: "Bing Places", domain: "bing.com", profile: /bing\.com\/(maps|places)/i, why: "Bing's local data feeds ChatGPT and Copilot search.", how: "Import your Google profile in one click, then verify.", signup: "https://www.bingplaces.com/", searchable: false, weight: 4 }),
  p({ key: "yelp", name: "Yelp", domain: "yelp.com", profile: /yelp\.[a-z.]+\/biz\//i, why: "One of the review sites AI quotes most for local businesses.", how: "Claim your free business page and add photos and hours.", signup: "https://biz.yelp.com/", searchable: true, weight: 4 }),
  p({ key: "facebook", name: "Facebook page", domain: "facebook.com", profile: /facebook\.com\/(?!sharer|share|dialog|plugins|tr\b)[^/?#]+/i, why: "AI uses it to confirm your hours, phone and photos.", how: "Create a business page with the same name, phone and hours as your site.", signup: "https://www.facebook.com/pages/create", searchable: true, weight: 2 }),
  p({ key: "bbb", name: "Better Business Bureau", domain: "bbb.org", profile: /bbb\.org\/.+\/profile\//i, why: "A trust signal AI cites when people ask who's reliable.", how: "Check for your free BBB listing and claim it.", signup: "https://www.bbb.org/get-listed", searchable: true, weight: 2 }),
];

/** One or two industry sites per local category. */
export const LOCAL_INDUSTRY: Record<string, Platform[]> = {
  dental: [p({ key: "healthgrades", name: "Healthgrades", domain: "healthgrades.com", profile: /healthgrades\.com\/(dentist|physician|group-directory|providers?)\//i, why: "AI cites it for patient reviews of dentists and doctors.", how: "Claim your provider profile and check your details.", signup: "https://update.healthgrades.com/", searchable: true, weight: 3 })],
  skin: [p({ key: "healthgrades", name: "Healthgrades", domain: "healthgrades.com", profile: /healthgrades\.com\/(physician|group-directory|providers?)\//i, why: "AI cites it for patient reviews of clinics and doctors.", how: "Claim your provider profile and check your details.", signup: "https://update.healthgrades.com/", searchable: true, weight: 3 })],
  restaurants: [
    p({ key: "tripadvisor", name: "Tripadvisor", domain: "tripadvisor.com", profile: /tripadvisor\.[a-z.]+\/(Restaurant_Review|Attraction_Review|Hotel_Review)/i, why: "AI quotes its reviews and rankings for places to eat.", how: "Claim your listing and reply to recent reviews.", signup: "https://www.tripadvisor.com/Owners", searchable: true, weight: 4 }),
    p({ key: "opentable", name: "OpenTable", domain: "opentable.com", profile: /opentable\.[a-z.]+\/(r\/|restaurant\/)/i, why: "AI links to it for bookings and diner reviews.", how: "List your restaurant so people can book from AI answers.", signup: "https://restaurant.opentable.com/", searchable: true, weight: 2 }),
  ],
  home_services: [p({ key: "angi", name: "Angi", domain: "angi.com", profile: /angi\.com\/(companylist|ratings-reviews)\//i, why: "AI cites it for reviews of local trades.", how: "Create a free pro profile and ask customers for reviews.", signup: "https://www.angi.com/pro/", searchable: true, weight: 3 })],
  gyms: [p({ key: "classpass", name: "ClassPass", domain: "classpass.com", profile: /classpass\.com\/studios\//i, why: "AI uses it to compare studios and class prices.", how: "Apply to list your studio.", signup: "https://classpass.com/partners", searchable: true, weight: 2 })],
  salons_spas: [p({ key: "booksy", name: "Booksy", domain: "booksy.com", profile: /booksy\.com\/[a-z-]+\/\d+/i, why: "AI links to it for salon reviews and booking.", how: "Create a free business profile with your services and prices.", signup: "https://biz.booksy.com/", searchable: true, weight: 2 })],
  law_firm: [p({ key: "avvo", name: "Avvo", domain: "avvo.com", profile: /avvo\.com\/attorneys\//i, why: "AI cites it for lawyer ratings and reviews.", how: "Claim your free attorney profile.", signup: "https://www.avvo.com/for-lawyers", searchable: true, weight: 3 })],
  real_estate_agent: [p({ key: "zillow", name: "Zillow agent profile", domain: "zillow.com", profile: /zillow\.com\/profile\//i, why: "AI cites it for agent reviews and sales.", how: "Claim your agent profile and add past sales.", signup: "https://www.zillow.com/agents/", searchable: true, weight: 3 })],
};

export const ONLINE_FOUNDATION: Platform[] = [
  p({ key: "g2", name: "G2", domain: "g2.com", profile: /g2\.com\/products\/[^/?#]+/i, why: "AI quotes its reviews and comparisons for software.", how: "Claim your free product profile and invite a few users to review.", signup: "https://sell.g2.com/", searchable: true, weight: 5 }),
  p({ key: "capterra", name: "Capterra", domain: "capterra.com", profile: /capterra\.[a-z.]+\/(p|software)\/\d+/i, why: "One of the review sites AI cites for 'best tool' questions.", how: "List your product for free in the right category.", signup: "https://www.capterra.com/vendors/", searchable: true, weight: 4 }),
  p({ key: "trustpilot", name: "Trustpilot", domain: "trustpilot.com", profile: /trustpilot\.com\/review\/[^/?#]+/i, why: "AI uses it to judge whether a company is trustworthy.", how: "Claim your free company page and start inviting reviews.", signup: "https://business.trustpilot.com/", searchable: true, weight: 4 }),
  p({ key: "producthunt", name: "Product Hunt", domain: "producthunt.com", profile: /producthunt\.com\/(products|posts)\/[^/?#]+/i, why: "AI cites its launches and reviews for new tools.", how: "Create your product page (a launch isn't required).", signup: "https://www.producthunt.com/products/new", searchable: true, weight: 3 }),
  p({ key: "alternativeto", name: "AlternativeTo", domain: "alternativeto.net", profile: /alternativeto\.net\/software\/[^/?#]+/i, why: "AI uses it for 'alternatives to X' questions.", how: "Add your product and list what it's an alternative to.", signup: "https://alternativeto.net/manage-item/", searchable: true, weight: 3 }),
  p({ key: "crunchbase", name: "Crunchbase", domain: "crunchbase.com", profile: /crunchbase\.com\/organization\/[^/?#]+/i, why: "AI reads it for company facts: founding, team, funding.", how: "Create or claim your company profile.", signup: "https://www.crunchbase.com/add-new", searchable: true, weight: 2 }),
  p({ key: "linkedin", name: "LinkedIn company page", domain: "linkedin.com", profile: /linkedin\.com\/company\/[^/?#]+/i, why: "AI uses it to confirm who's behind a company.", how: "Create a company page with the same name and website.", signup: "https://www.linkedin.com/company/setup/new/", searchable: true, weight: 2 }),
  p({ key: "wikidata", name: "Wikidata", domain: "wikidata.org", profile: /wikidata\.org\/wiki\/Q\d+/i, why: "Google and AI use it for basic facts about organisations.", how: "Add an item with your official website (needs public sources about you).", signup: "https://www.wikidata.org/wiki/Special:NewItem", searchable: false, weight: 1 }),
];

export const GITHUB: Platform = p({ key: "github", name: "GitHub", domain: "github.com", profile: /github\.com\/[A-Za-z0-9-]+\/?(?:[?#]|$)/i, why: "AI reads GitHub for developer tools and open-source projects.", how: "Create an organisation with a README that says what you do.", signup: "https://github.com/organizations/plan", searchable: true, weight: 3 });

const DEV_HINT = /\b(api|sdk|developer|open[- ]source|cli|library|code|devops|database|framework)\b/i;

/** The foundation list for a business: local if it has a location, online otherwise. */
export function foundationFor(b: { city: string | null; category: string; services: string[] }, group: string | null): Platform[] {
  if (b.city && b.city.trim()) {
    const industry = LOCAL_INDUSTRY[b.category] ?? (group ? LOCAL_INDUSTRY[group] : undefined) ?? [];
    return [...LOCAL_FOUNDATION, ...industry];
  }
  const dev = DEV_HINT.test(b.services.join(" "));
  return dev ? [...ONLINE_FOUNDATION, GITHUB] : ONLINE_FOUNDATION;
}

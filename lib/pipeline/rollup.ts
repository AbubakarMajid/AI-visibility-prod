import { hostMatches, normalizeDomain, normalizeName, type Citation } from "./match";
import { isSelf, type ExtractedBusiness } from "./reconcile";

type Self = { name: string; aliases: string[]; domain: string | null };
type DoneAnswer = { businesses: ExtractedBusiness[]; citations: Citation[] };

export type CompetitorRow = { name: string; domain: string | null; count: number; best_rank: number };

/** Merge extracted businesses across answers by domain or normalised name; exclude self. */
export function rollupCompetitors(answers: DoneAnswer[], self: Self): CompetitorRow[] {
  const rows: (CompetitorRow & { key: string })[] = [];
  for (const a of answers) {
    const seenThisAnswer = new Set<CompetitorRow>();
    a.businesses.forEach((b, i) => {
      if (isSelf(b, self)) return;
      const key = normalizeName(b.name);
      if (!key) return;
      let row = rows.find((r) => (b.domain && r.domain && hostMatches(b.domain, r.domain)) || r.key === key);
      if (!row) {
        row = { key, name: b.name, domain: b.domain, count: 0, best_rank: i + 1 };
        rows.push(row);
      }
      row.domain ??= b.domain;
      row.best_rank = Math.min(row.best_rank, i + 1);
      if (!seenThisAnswer.has(row)) {
        row.count++;
        seenThisAnswer.add(row);
      }
    });
  }
  return rows
    .sort((x, y) => y.count - x.count || x.best_rank - y.best_rank)
    .map(({ key: _k, ...r }) => r);
}

/**
 * Where a cited page sits, from its domain alone. The report refines `site`
 * (unknown) and `blog` by reading the page (see source-review.ts).
 *   directory  listing or review platform you can add yourself to
 *   blog       editorial / "best of" article that lists businesses
 *   community  thread or public list (Reddit, Quora, forums, GitHub lists)
 *   social     social profile or post
 *   competitor a competitor's own website
 *   other      not a place to get listed (hosting, app stores, docs, .edu, ...)
 *   site       unknown until the page is read
 */
export type SourceKind = "directory" | "blog" | "community" | "social" | "competitor" | "other" | "site";

/** Kinds that can become a "get listed / get included / join in" task. */
export const ACTIONABLE_KINDS: SourceKind[] = ["directory", "blog", "community"];

const DIRECTORIES = [
  // local listings and reviews
  "yelp.", "healthgrades.com", "zocdoc.com", "tripadvisor.", "yellowpages.", "bbb.org", "angi.com", "angieslist.com",
  "thumbtack.com", "opentable.", "foursquare.com", "nextdoor.com", "houzz.", "homeadvisor.com", "maps.apple.com",
  "mapquest.com", "trustpilot.com", "booksy.com", "fresha.com", "vagaro.com", "treatwell.", "classpass.com",
  "mindbodyonline.com", "doctolib.", "practo.com", "justdial.com", "checkatrade.com", "ratemds.com", "vitals.com",
  "webmd.com", "superpages.com", "manta.com", "expertise.com", "threebestrated.", "birdeye.com", "cylex.", "hotfrog.",
  "yell.com", "restaurantji.com", "zomato.com", "happycow.net", "avvo.com", "justia.com", "lawyers.com", "findlaw.com",
  "realtor.com", "zillow.com", "rover.com", "care.com", "bark.com", "porch.com", "nicelocal.com",
  // Google Business Profile (the bare google.com is a Maps link)
  "google.com", "maps.google.com", "business.google.com",
  // B2B, software and agency review platforms
  "g2.com", "capterra.com", "getapp.com", "softwareadvice.com", "trustradius.com", "producthunt.com", "alternativeto.net",
  "clutch.co", "goodfirms.co", "sortlist.", "designrush.com", "upcity.com", "themanifest.com", "saasworthy.com",
  "sourceforge.net", "slashdot.org", "crozdesk.com", "futurepedia.io", "theresanaiforthat.com", "toolify.ai",
];
const COMMUNITY = ["reddit.com", "quora.com", "stackexchange.com", "stackoverflow.com", "news.ycombinator.com", "github.com", "indiehackers.com"];
const SOCIAL = ["facebook.com", "instagram.com", "tiktok.com", "youtube.com", "x.com", "twitter.com", "linkedin.com", "pinterest.", "threads.net"];
const BLOGS = ["medium.com", "substack.com", "wordpress.com", "blogspot.com", "timeout.com", "eater.com", "theinfatuation.com", "michelin.com", "foodnetwork.com", "bonappetit.com", "cntraveler.com", "culturemap.com", "thrillist.com", "forbes.com", "businessinsider.com", "techradar.com", "zapier.com", "pcmag.com", "cnet.com", "theverge.com", "techcrunch.com", "nerdwallet.com", "nytimes.com", "theguardian.com"];
/** Hosts that are never a place to get listed: platforms, stores, docs, institutions. */
const NOT_LISTINGS = [
  "sites.google.com", "docs.google.com", "drive.google.com", "play.google.com", "chromewebstore.google.com", "support.google.com",
  "workspace.google.com", "cloud.google.com", "developers.google.com", "artsandculture.google.com", "apps.apple.com", "support.apple.com",
  "wikipedia.org", "wikimedia.org", "openai.com", "chatgpt.com", "squarespace.com", "wixsite.com", "wix.com", "webflow.io", "netlify.app",
  "vercel.app", "github.io", "service-now.com", "zendesk.com", "notion.site", "canva.site", "archive.org", "amazon.", "ebay.", "upwork.com", "fiverr.com",
];

export function sourceKind(domain: string, competitorDomains: string[] = []): SourceKind {
  const d = domain.toLowerCase();
  const has = (list: string[]) => list.some((x) => (x.endsWith(".") ? d.includes(x) : hostMatches(d, x)));
  // Exact Google listing hosts before the *.google.com "not a listing" catch-all.
  if (d === "google.com" || d === "maps.google.com" || d === "business.google.com") return "directory";
  // Known platforms win over the competitor match: answers sometimes name
  // "Google" or a Clutch profile as a business, which must not turn
  // cloud.google.com or clutch.co into a competitor's website.
  if (has(NOT_LISTINGS) || /\.(edu|gov|mil)(\.[a-z]{2})?$/.test(d) || /^(help|help-[a-z]+|support|docs|status|developer|developers|static\d*|cdn|assets|staging)\./.test(d) || d.endsWith(".google.com")) return "other";
  if (has(COMMUNITY) || /(^|\.)(forum|forums|community)\./.test(d) || /forum/.test(d)) return "community";
  if (has(DIRECTORIES)) return "directory";
  if (has(SOCIAL)) return "social";
  if (has(BLOGS)) return "blog";
  // After every known list: the extractor sometimes pins an article's domain on a business it names.
  if (competitorDomains.some((c) => hostMatches(d, c))) return "competitor";
  if (d.startsWith("blog.") || /news|magazine|journal|times|post|guide|review/.test(d)) return "blog";
  return "site";
}

export type SourceRow = {
  domain: string;
  top_url: string;
  title: string | null;
  count: number;
  kind: SourceKind;
  is_self: boolean;
};

/** Group citations by domain; count answers citing each (not raw citations). */
export function rollupSources(answers: DoneAnswer[], selfDomain: string | null, competitorDomains: string[] = []): SourceRow[] {
  const map = new Map<string, SourceRow>();
  for (const a of answers) {
    const seen = new Set<string>();
    for (const c of a.citations) {
      const d = (c.domain && normalizeDomain(c.domain)) || normalizeDomain(c.url);
      if (!d || seen.has(d)) continue;
      seen.add(d);
      const row = map.get(d) ?? {
        domain: d,
        top_url: c.url,
        title: c.title ?? null,
        count: 0,
        kind: sourceKind(d, competitorDomains),
        is_self: !!selfDomain && hostMatches(d, selfDomain),
      };
      row.count++;
      map.set(d, row);
    }
  }
  return [...map.values()].sort((x, y) => y.count - x.count);
}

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

const DIRECTORIES = [
  "yelp.", "healthgrades.com", "zocdoc.com", "tripadvisor.", "yellowpages.", "bbb.org", "angi.com", "angieslist.com",
  "thumbtack.com", "opentable.", "foursquare.com", "nextdoor.com", "houzz.", "homeadvisor.com", "google.com",
  "maps.apple.com", "mapquest.com", "trustpilot.com", "booksy.com", "fresha.com", "vagaro.com", "treatwell.",
  "classpass.com", "mindbodyonline.com", "doctolib.", "practo.com", "justdial.com", "checkatrade.com", "ratemds.com",
  "vitals.com", "webmd.com", "superpages.com", "manta.com", "expertise.com", "threebestrated.", "birdeye.com",
];
const SOCIAL = ["facebook.com", "instagram.com", "reddit.com", "tiktok.com", "youtube.com", "x.com", "twitter.com", "linkedin.com", "pinterest."];
const BLOGS = ["medium.com", "substack.com", "wordpress.com", "blogspot.com", "timeout.com", "eater.com", "infatuation.com", "culturemap.com", "thrillist.com"];

export function sourceKind(domain: string): "directory" | "social" | "blog" | "site" {
  const has = (list: string[]) => list.some((d) => (d.endsWith(".") ? domain.includes(d) : hostMatches(domain, d)));
  if (has(DIRECTORIES)) return "directory";
  if (has(SOCIAL)) return "social";
  if (has(BLOGS) || domain.startsWith("blog.") || /news|magazine|journal|times|post/.test(domain)) return "blog";
  return "site";
}

export type SourceRow = {
  domain: string;
  top_url: string;
  title: string | null;
  count: number;
  kind: "directory" | "social" | "blog" | "site";
  is_self: boolean;
};

/** Group citations by domain; count answers citing each (not raw citations). */
export function rollupSources(answers: DoneAnswer[], selfDomain: string | null): SourceRow[] {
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
        kind: sourceKind(d),
        is_self: !!selfDomain && hostMatches(d, selfDomain),
      };
      row.count++;
      map.set(d, row);
    }
  }
  return [...map.values()].sort((x, y) => y.count - x.count);
}

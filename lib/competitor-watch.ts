/**
 * Competitor watch: a watched competitor's weekly score, head-to-head
 * questions and the sites AI cites when it recommends them. Worked out from
 * answers we already store, so it costs no AI calls.
 *
 * Their score uses the same rule as yours: the share of answers that name
 * them or cite their website.
 */
import { hostMatches, nameVariants, normalizeDomain, normalizeName } from "@/lib/pipeline/match";

export type WatchScan = { id: string; at: string };
export type WatchAnswer = {
  scanId: string;
  engine: string;
  question: string;
  status: string;
  mentioned: boolean | null;
  linked: boolean | null;
  rank?: number | null; // your position in this answer, when named
  businesses: { name: string; domain?: string | null }[];
  citations: { url: string; domain?: string | null }[];
};
export type Watched = { id: string; name: string; domain: string | null };

export type CompetitorWatch = {
  id: string;
  name: string;
  domain: string | null;
  history: { scanId: string; at: string; score: number | null }[]; // oldest first
  score: number | null;   // latest week
  delta: number | null;   // vs the week before
  namedFirst: number;     // answers this week that name them first
  theyWin: string[];      // questions this week naming them, not you
  youWin: string[];       // questions this week naming you, not them
  both: number;           // questions this week naming both
  neither: number;        // questions this week naming neither
  sources: { domain: string; count: number; isNew: boolean }[]; // sites cited in answers naming them this week
  overtook: boolean;      // ahead of you this week, not last week
};

export type WatchResult = {
  you: { history: { scanId: string; at: string; score: number | null }[]; score: number | null; namedFirst: number };
  answered: number; // answers this week
  competitors: CompetitorWatch[];
};

const hostOf = (c: { url: string; domain?: string | null }) => normalizeDomain(c.domain || c.url);

/** Does this answer name or cite the competitor? Name match is exact on normalized variants. */
export function matcher(c: { name: string; domain: string | null }) {
  const names = new Set([normalizeName(c.name), ...nameVariants(c.name)]);
  const domain = c.domain ? normalizeDomain(c.domain) : null;
  const named = (a: WatchAnswer) =>
    a.businesses.findIndex((b) => names.has(normalizeName(b.name)) || (!!domain && !!b.domain && normalizeDomain(b.domain) === domain));
  const cited = (a: WatchAnswer) => !!domain && a.citations.some((x) => { const h = hostOf(x); return !!h && hostMatches(h, domain); });
  return { named, cited, hit: (a: WatchAnswer) => named(a) >= 0 || cited(a) };
}

const pct = (hits: number, n: number) => (n ? Math.round((100 * hits) / n) : null);

export function buildCompetitorWatch(scans: WatchScan[], answers: WatchAnswer[], watched: Watched[]): WatchResult {
  const ordered = [...scans].sort((a, b) => a.at.localeCompare(b.at));
  const done = (scanId: string) => answers.filter((a) => a.scanId === scanId && a.status === "done");
  const perScan = new Map(ordered.map((s) => [s.id, done(s.id)]));
  const youHit = (a: WatchAnswer) => !!(a.mentioned || a.linked);

  const youHistory = ordered.map((s) => {
    const rows = perScan.get(s.id)!;
    return { scanId: s.id, at: s.at, score: pct(rows.filter(youHit).length, rows.length) };
  });
  const latest = ordered.at(-1);
  const prev = ordered.at(-2);
  const latestRows = latest ? perScan.get(latest.id)! : [];
  const prevRows = prev ? perScan.get(prev.id)! : [];
  const youNow = youHistory.at(-1)?.score ?? null;
  const youBefore = youHistory.at(-2)?.score ?? null;

  const competitors = watched.map((w): CompetitorWatch => {
    const m = matcher(w);
    const history = ordered.map((s) => {
      const rows = perScan.get(s.id)!;
      return { scanId: s.id, at: s.at, score: pct(rows.filter(m.hit).length, rows.length) };
    });
    const score = history.at(-1)?.score ?? null;
    const before = history.at(-2)?.score ?? null;

    const label = (a: WatchAnswer) => a.question;
    const theyWin = [...new Set(latestRows.filter((a) => m.hit(a) && !youHit(a)).map(label))];
    const youWin = [...new Set(latestRows.filter((a) => youHit(a) && !m.hit(a)).map(label))];
    const both = new Set(latestRows.filter((a) => youHit(a) && m.hit(a)).map(label)).size;
    const neither = new Set(latestRows.filter((a) => !youHit(a) && !m.hit(a)).map(label)).size;

    const citedBy = (rows: WatchAnswer[]) => {
      const out = new Map<string, number>();
      for (const a of rows) {
        if (!m.hit(a)) continue;
        for (const d of new Set(a.citations.map(hostOf).filter((h): h is string => !!h))) out.set(d, (out.get(d) ?? 0) + 1);
      }
      return out;
    };
    const now = citedBy(latestRows);
    const earlier = citedBy(prevRows);
    const own = w.domain ? normalizeDomain(w.domain) : null;
    const sources = [...now.entries()]
      .filter(([d]) => !own || !hostMatches(d, own))
      .map(([domain, count]) => ({ domain, count, isNew: !!prev && !earlier.has(domain) }))
      .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));

    return {
      id: w.id,
      name: w.name,
      domain: w.domain,
      history,
      score,
      delta: score != null && before != null ? score - before : null,
      namedFirst: latestRows.filter((a) => m.named(a) === 0).length,
      theyWin,
      youWin,
      both,
      neither,
      sources,
      overtook: score != null && youNow != null && before != null && youBefore != null && score > youNow && before <= youBefore,
    };
  });

  return { you: { history: youHistory, score: youNow, namedFirst: latestRows.filter((a) => a.rank === 1).length }, answered: latestRows.length, competitors };
}

/** Alert-worthy competitor moves this week: overtook you, or rose 10+ points. */
export function competitorMoves(r: WatchResult): string[] {
  const out: string[] = [];
  for (const c of r.competitors) {
    if (c.overtook) out.push(`${c.name} overtook you (${c.score} vs your ${r.you.score})`);
    else if (c.delta != null && c.delta >= 10) out.push(`${c.name} rose ${c.delta} points to ${c.score}`);
  }
  return out;
}

import "server-only";
import { unstable_cache } from "next/cache";
import type { Engine } from "@/lib/engines/types";
import type { Changes } from "@/lib/pipeline/diff";
import type { Listings } from "@/lib/pipeline/listings";
import type { FixPack } from "@/lib/pipeline/fix-pack";
import { categoryLabel } from "@/lib/pipeline/categories";
import { computeScore, type ScoreLabel, scoreLabel } from "@/lib/pipeline/score";
import type { SiteCheck } from "@/lib/pipeline/site-rules";
import type { Task } from "@/lib/pipeline/tasks";
import { buildCompetitorWatch } from "@/lib/competitor-watch";
import { buildFixList, type LatestEvidence, type Progress } from "@/lib/fix-tracker";
import { buildQuestionHistory } from "@/lib/question-history";
import { supabaseAdmin } from "@/lib/supabase/admin";

export type AnswerView = {
  id: string;
  engine: Engine;
  question: string;
  questionNo: number;
  status: string;
  text: string | null;
  hit: boolean;
  rank: number | null;
  names: string[]; // competitor names to highlight
  error: string | null;
};

export type CompetitorView = { name: string; domain: string | null; count: number; bestRank: number | null };
export type SourceView = { domain: string; topUrl: string | null; title: string | null; count: number; kind: string; listsYou: boolean | null; howTo?: string | null };

export type BusinessView = {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  categoryLabel: string;
  city: string;
  region: string | null;
  place: string;
  domain: string | null;
  website: string | null;
  ownerId: string | null;
  tracked: boolean;
  trackingPaused: boolean;
  nextScanAt: string | null;
  siteFacts: { hasLocalBusinessJsonLd?: boolean; hasFaq?: boolean } | null;
  isCheck?: boolean; // one-off Checker report
};

export type ScanView = {
  id: string;
  kind: "free" | "full";
  status: string;
  total: number;
  answered: number;
  failed: number;
  score: number | null;
  label: ScoreLabel | null;
  hits: number;
  links: number;
  linkRate: number | null;
  perEngine: Record<Engine, { hits: number; answered: number; total: number; failed: number }>;
  answers: AnswerView[];
  competitors: CompetitorView[];
  sources: SourceView[];
  createdAt: string;
  finishedAt: string | null;
};

export type ReportExtras = {
  siteChecks: SiteCheck[];
  fixPack: FixPack | null;
  tasks: Task[];
  changes: Changes | null;
  listings: Listings | null;
  listingsRunning: boolean;
};

/** "Austin, TX", or "No location" for online businesses. */
export function placeOf(b: { city: string | null; region: string | null }) {
  return [b.city, b.region].filter(Boolean).join(", ") || "No location";
}

export async function loadBusiness(id: string): Promise<BusinessView | null> {
  const { data: b } = await supabaseAdmin().from("businesses").select("*").eq("id", id).maybeSingle();
  if (!b) return null;
  return {
    id: b.id,
    name: b.name,
    aliases: b.aliases ?? [],
    category: b.category,
    categoryLabel: categoryLabel(b.category),
    city: b.city,
    region: b.region,
    place: placeOf(b),
    domain: b.domain,
    website: b.website,
    ownerId: b.owner_id,
    tracked: b.tracked,
    trackingPaused: b.tracking_paused,
    nextScanAt: b.next_scan_at,
    siteFacts: b.site_facts,
    isCheck: !!b.is_check,
  };
}

const FINAL_STATUSES = new Set(["done", "partial", "failed"]);
const CACHE_SECONDS = 30 * 86_400;
const NOT_FINAL = Symbol("not final");

/** Cache tag for one scan's report data. */
export const scanTag = (scanId: string) => `scan:${scanId}`;

/**
 * Serve `read` from Next's data cache once `isFinal` says the data can no
 * longer change; anything still in progress is read live every time.
 * (A thrown value is never cached, so in-progress results skip the cache.)
 */
async function cacheWhenFinal<T>(key: string[], tag: string, read: () => Promise<T>, isFinal: (v: T) => boolean): Promise<T> {
  let live: { v: T } | null = null;
  try {
    return await unstable_cache(
      async () => {
        const v = await read();
        if (!isFinal(v)) {
          live = { v };
          throw NOT_FINAL;
        }
        return v;
      },
      key,
      { tags: [tag], revalidate: CACHE_SECONDS },
    )();
  } catch (e) {
    if (e === NOT_FINAL && live) return (live as { v: T }).v;
    throw e;
  }
}

/** A finished scan never changes (its report step runs before it's marked done), so it's cached. */
export async function loadScan(scanId: string): Promise<ScanView | null> {
  return cacheWhenFinal(["scan-view", scanId], scanTag(scanId), () => readScan(scanId), (v) => !!v && FINAL_STATUSES.has(v.status));
}

async function readScan(scanId: string): Promise<ScanView | null> {
  const db = supabaseAdmin();
  const [s, a, c, so] = await Promise.all([
    db.from("scans").select("*").eq("id", scanId).maybeSingle(),
    db.from("answers").select("id, engine, question, question_no, status, text, mentioned, linked, rank, businesses, error").eq("scan_id", scanId).order("question_no").order("engine"),
    db.from("scan_competitors").select("name, domain, count, best_rank").eq("scan_id", scanId).order("count", { ascending: false }),
    db.from("scan_sources").select("domain, top_url, title, count, kind, lists_you, how_to").eq("scan_id", scanId).order("count", { ascending: false }),
  ]);
  if (!s.data) return null;
  const rows = a.data ?? [];
  const score = computeScore(rows);
  const perEngine = { chatgpt: { hits: 0, answered: 0, total: 0, failed: 0 }, gemini: { hits: 0, answered: 0, total: 0, failed: 0 } };
  for (const r of rows) {
    const e = perEngine[r.engine as Engine];
    e.total++;
    if (r.status === "done") e.answered++;
    if (r.status === "failed") e.failed++;
    if (r.status === "done" && (r.mentioned || r.linked)) e.hits++;
  }
  return {
    id: s.data.id,
    kind: s.data.kind,
    status: s.data.status,
    total: s.data.total,
    answered: score.answered,
    failed: rows.filter((r) => r.status === "failed").length,
    score: s.data.score ?? score.score,
    label: s.data.score != null ? scoreLabel(s.data.score) : score.label,
    hits: score.hits,
    links: score.links,
    linkRate: score.linkRate,
    perEngine,
    answers: rows.map((r) => ({
      id: r.id,
      engine: r.engine,
      question: r.question,
      questionNo: r.question_no,
      status: r.status,
      text: r.text,
      hit: r.status === "done" && !!(r.mentioned || r.linked),
      rank: r.rank,
      names: ((r.businesses ?? []) as { name: string }[]).map((x) => x.name),
      error: r.error,
    })),
    competitors: (c.data ?? []).map((x) => ({ name: x.name, domain: x.domain, count: x.count, bestRank: x.best_rank })),
    sources: (so.data ?? []).map((x) => ({ domain: x.domain, topUrl: x.top_url, title: x.title, count: x.count, kind: x.kind, listsYou: x.lists_you, howTo: x.how_to ?? null })),
    createdAt: s.data.created_at,
    finishedAt: s.data.finished_at,
  };
}

/** Cached once the fix pack and listings are saved: the listings route only writes while listings are empty. */
export async function loadReportExtras(scanId: string): Promise<ReportExtras> {
  const data = await cacheWhenFinal(
    ["report-extras", scanId],
    scanTag(scanId),
    async () => (await supabaseAdmin().from("reports").select("site_checks, fix_pack, tasks, changes, listings, listings_started_at").eq("scan_id", scanId).maybeSingle()).data,
    (d) => !!d?.fix_pack && !!d.listings,
  );
  return {
    siteChecks: (data?.site_checks as SiteCheck[]) ?? [],
    fixPack: (data?.fix_pack as FixPack) ?? null,
    tasks: (data?.tasks as Task[]) ?? [],
    changes: (data?.changes as Changes) ?? null,
    listings: (data?.listings as Listings) ?? null,
    listingsRunning: !data?.listings && !!data?.listings_started_at && Date.now() - Date.parse(data.listings_started_at) < 90_000,
  };
}

/** Latest finished full scan, plus any newer one still running. */
export async function latestFullScans(businessId: string) {
  const { data } = await supabaseAdmin()
    .from("scans")
    .select("id, status, score, created_at, finished_at")
    .eq("business_id", businessId)
    .eq("kind", "full")
    .order("created_at", { ascending: false })
    .limit(10);
  const rows = data ?? [];
  const finished = rows.find((r) => ["done", "partial"].includes(r.status)) ?? null;
  const inFlight = rows.find((r) => ["queued", "running"].includes(r.status) && (!finished || r.created_at > finished.created_at)) ?? null;
  return { finished, inFlight };
}

/** Last N full-scan scores, oldest first, for the chart. */
export async function scoreHistory(businessId: string, n = 8) {
  const { data } = await supabaseAdmin()
    .from("scans")
    .select("id, score, created_at")
    .eq("business_id", businessId)
    .eq("kind", "full")
    .in("status", ["done", "partial"])
    .order("created_at", { ascending: false })
    .limit(n);
  return (data ?? []).reverse().map((r) => ({ id: r.id, score: r.score ?? 0, at: r.created_at as string }));
}

export async function latestFreeScore(businessId: string): Promise<number | null> {
  const { data } = await supabaseAdmin().from("scans").select("score").eq("business_id", businessId).eq("kind", "free").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data?.score ?? null;
}

/** Question-level history for the last N weekly full scans (no answer text, no AI calls). */
export async function loadQuestionHistory(biz: Pick<BusinessView, "id" | "name" | "aliases" | "domain">, n = 8) {
  const db = supabaseAdmin();
  const { data: scans } = await db
    .from("scans")
    .select("id, created_at")
    .eq("business_id", biz.id)
    .eq("kind", "full")
    .in("status", ["done", "partial"])
    .order("created_at", { ascending: false })
    .limit(n);
  const list = (scans ?? []).map((s) => ({ id: s.id as string, at: s.created_at as string }));
  if (!list.length) return buildQuestionHistory([], [], { name: biz.name, aliases: biz.aliases, domain: biz.domain });
  const { data: rows } = await db
    .from("answers")
    .select("scan_id, engine, question, question_no, status, mentioned, linked, rank, businesses")
    .in("scan_id", list.map((s) => s.id));
  const answers = (rows ?? []).map((r) => ({
    scanId: r.scan_id as string,
    engine: r.engine as string,
    question: r.question as string,
    questionNo: r.question_no as number,
    status: r.status as string,
    mentioned: r.mentioned as boolean | null,
    linked: r.linked as boolean | null,
    rank: r.rank as number | null,
    businesses: (r.businesses ?? []) as { name: string; domain?: string | null }[],
  }));
  return buildQuestionHistory(list, answers, { name: biz.name, aliases: biz.aliases, domain: biz.domain });
}

/** Competitor watch for a tracked business: watched list, weekly scores and suggestions to add. */
export async function loadCompetitorWatch(biz: Pick<BusinessView, "id" | "name" | "aliases">, n = 8) {
  const db = supabaseAdmin();
  const [{ data: watched }, { data: scans }] = await Promise.all([
    db.from("watched_competitors").select("id, name, domain").eq("business_id", biz.id).order("created_at"),
    db.from("scans").select("id, created_at").eq("business_id", biz.id).eq("kind", "full").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(n),
  ]);
  const list = (scans ?? []).map((s) => ({ id: s.id as string, at: s.created_at as string }));
  const watch = (watched ?? []).map((w) => ({ id: w.id as string, name: w.name as string, domain: (w.domain as string | null) ?? null }));
  if (!list.length) return { watched: watch, result: buildCompetitorWatch([], [], watch), suggestions: [] as { name: string; domain: string | null; count: number }[] };

  const latestId = list[0].id;
  const [{ data: rows }, { data: comps }] = await Promise.all([
    watch.length
      ? db.from("answers").select("scan_id, engine, question, status, mentioned, linked, rank, businesses, citations").in("scan_id", list.map((s) => s.id))
      : db.from("answers").select("scan_id, engine, question, status, mentioned, linked, rank, businesses, citations").eq("scan_id", latestId),
    db.from("scan_competitors").select("name, domain, count").eq("scan_id", latestId).order("count", { ascending: false }).limit(12),
  ]);
  const answers = (rows ?? []).map((r) => ({
    scanId: r.scan_id as string,
    engine: r.engine as string,
    question: r.question as string,
    status: r.status as string,
    mentioned: r.mentioned as boolean | null,
    linked: r.linked as boolean | null,
    rank: r.rank as number | null,
    businesses: (r.businesses ?? []) as { name: string; domain?: string | null }[],
    citations: (r.citations ?? []) as { url: string; domain?: string | null }[],
  }));
  const taken = new Set([biz.name, ...biz.aliases, ...watch.map((w) => w.name)].map((x) => x.toLowerCase()));
  const suggestions = (comps ?? [])
    .filter((c) => !taken.has((c.name as string).toLowerCase()))
    .slice(0, 6)
    .map((c) => ({ name: c.name as string, domain: (c.domain as string | null) ?? null, count: c.count as number }));
  return { watched: watch, result: buildCompetitorWatch(watch.length ? list : [list[0]], answers, watch), suggestions };
}

/** Fix tracker: the running fix list for a business, with this week's checks of done fixes. */
export async function loadFixes(businessId: string, n = 8) {
  const db = supabaseAdmin();
  const [{ data: scans }, { data: progress }] = await Promise.all([
    db.from("scans").select("id, created_at, score").eq("business_id", businessId).eq("kind", "full").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(n),
    db.from("task_progress").select("task_key, status, done_at, started_at, score_at_done").eq("business_id", businessId),
  ]);
  const list = scans ?? [];
  if (!list.length) return { fixes: buildFixList([], [], null), latestScore: null as number | null };
  const latest = list[0];
  const [{ data: reports }, { data: sources }, { data: named }] = await Promise.all([
    db.from("reports").select("scan_id, tasks, site_checks, listings").in("scan_id", list.map((s) => s.id)),
    db.from("scan_sources").select("domain, lists_you, top_url").eq("scan_id", latest.id),
    db.from("answers").select("citations").eq("scan_id", latest.id).eq("status", "done").eq("mentioned", true),
  ]);
  const at = new Map(list.map((s) => [s.id as string, s.created_at as string]));
  const latestReport = (reports ?? []).find((r) => r.scan_id === latest.id);
  const listings = latestReport?.listings as Listings | null | undefined;
  const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return null; } };
  const evidence: LatestEvidence = {
    scanAt: latest.created_at as string,
    score: latest.score as number | null,
    siteChecks: ((latestReport?.site_checks ?? []) as SiteCheck[]).map((c) => ({ key: c.key, status: c.status })),
    listings: listings ? [...listings.foundation, ...listings.nicheSites].map((l) => ({ key: l.key, state: l.state, url: l.url, name: l.name })) : null,
    sources: (sources ?? []).map((s) => ({ domain: s.domain as string, listsYou: s.lists_you as boolean | null, topUrl: s.top_url as string | null })),
    citedWhenNamed: [...new Set((named ?? []).flatMap((a) => ((a.citations ?? []) as { url: string; domain?: string | null }[]).map((c) => c.domain || hostOf(c.url))).filter((d): d is string => !!d))],
  };
  const fixes = buildFixList(
    (reports ?? []).map((r) => ({ at: at.get(r.scan_id as string)!, tasks: (r.tasks ?? []) as Task[] })),
    (progress ?? []) as Progress[],
    evidence,
  );
  return { fixes, latestScore: latest.score as number | null };
}

/** Score history (last 8 weekly scans) with chart markers: fixes marked done, and weeks the questions changed. */
export async function loadTrend(businessId: string, n = 8) {
  const db = supabaseAdmin();
  const [{ data: scans }, { data: tp }] = await Promise.all([
    db.from("scans").select("score, created_at, questions_hash, reports(changes)").eq("business_id", businessId).eq("kind", "full").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(n),
    db.from("task_progress").select("task_key, done_at").eq("business_id", businessId).eq("status", "done"),
  ]);
  const hist = (scans ?? []).reverse();
  const markers: { at: string; label: string }[] = (tp ?? [])
    .filter((t) => t.done_at && (t.task_key.startsWith("source:") || t.task_key.startsWith("listing:")))
    .map((t) => ({ at: t.done_at as string, label: `Listed on ${(t.task_key as string).slice((t.task_key as string).lastIndexOf(":") + 1)}` }));
  hist.forEach((s, i) => {
    if (i > 0 && s.questions_hash && hist[i - 1].questions_hash && s.questions_hash !== hist[i - 1].questions_hash) markers.push({ at: s.created_at as string, label: "Questions changed" });
  });
  // Read fresh with the trend (not from the cached report), so it always matches the chart.
  const rep = hist.at(-1)?.reports as { changes: unknown } | { changes: unknown }[] | null | undefined;
  const changes = ((Array.isArray(rep) ? rep[0] : rep)?.changes as Changes | null) ?? null;
  return { points: hist.map((s) => ({ score: (s.score as number | null) ?? 0, at: s.created_at as string })), markers, changes };
}

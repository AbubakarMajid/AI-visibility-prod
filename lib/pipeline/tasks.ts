import type { SiteCheck } from "./site-rules";

export type Task = {
  key: string;           // stable across weeks, used by task_progress
  title: string;
  detail: string;
  action: "copy_open" | "copy" | "pitch" | "anchor";
  action_label: string;
  copy: string | null;   // copy-ready text
  href: string | null;
  impact: number;
};

export type TaskSource = {
  domain: string;
  top_url: string | null;
  title: string | null;
  count: number;
  kind: string;
  lists_you: boolean | null;
  how_to?: string | null;
};

type Texts = { listing_description: string; robots_txt: string; json_ld: string; faqs: { q: string; a: string }[]; llms_txt: string; review_request: string; pitch_email: string; community_reply?: string; list_entry?: string };

const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** One "get onto this page" task per real opportunity, or null when the page isn't one. */
export function sourceTask(s: TaskSource, texts: Texts, totalAnswers: number): Task | null {
  if (s.lists_you === true) return null;
  const used = `AI used it in ${s.count} of ${totalAnswers} answers.`;
  const how = s.how_to ? ` ${s.how_to.replace(/\.?$/, ".")}` : "";
  const base = { key: `source:${s.domain}`, impact: 10 + s.count };
  if (s.kind === "directory") {
    if (s.domain === "google.com" || s.domain.endsWith(".google.com")) return null; // covered by the Google profile text
    return { ...base, title: `Get listed on ${s.domain}`, detail: `${used}${how || " Your description is written."}`, action: "copy_open", action_label: "Copy & open ↗", copy: texts.listing_description, href: s.top_url ?? `https://${s.domain}` };
  }
  if (s.kind === "blog") {
    return { ...base, title: `Get into “${short(s.title ?? s.domain)}”`, detail: `${used}${how || " Your pitch email is written."}`, action: "pitch", action_label: "Copy pitch email", copy: texts.pitch_email, href: s.top_url };
  }
  if (s.kind === "community") {
    const repo = s.domain === "github.com" || /github\.com/.test(s.top_url ?? "");
    if (repo) {
      return { ...base, title: `Add yourself to “${short(s.title ?? "this GitHub list")}”`, detail: `${used}${how || " Open a pull request adding one line."}`, action: "copy_open", action_label: "Copy line & open ↗", copy: texts.list_entry ?? texts.listing_description, href: s.top_url };
    }
    const where = s.domain.includes("reddit") ? "Reddit thread" : s.domain.includes("quora") ? "Quora question" : "discussion";
    return { ...base, impact: 9 + s.count, title: `Join the ${where} AI quotes`, detail: `${used}${how || " Reply helpfully and say you're the owner."}`, action: "copy_open", action_label: "Copy reply & open ↗", copy: texts.community_reply ?? texts.listing_description, href: s.top_url };
  }
  return null; // social, competitor sites, unknown pages, platforms
}

const CHECK_TASKS: Record<string, { impact: number; title: string; detail: string; label: string; copy: (t: Texts) => string; action: Task["action"] }> = {
  robots: { impact: 11, title: "Let AI read your website", detail: "Your robots.txt tells AI search to skip you. Send this to whoever runs your site.", label: "Copy fix", copy: (t) => t.robots_txt, action: "copy" },
  jsonld: { impact: 9, title: "Add your business details to your homepage", detail: "One block of code. Send it to whoever runs your site.", label: "Get code", copy: (t) => t.json_ld, action: "anchor" },
  faq: { impact: 8, title: "Answer 5 common questions on your site", detail: "AI quotes short, direct answers. Yours are written.", label: "Get 5 answers", copy: (t) => t.faqs.map((f) => `${f.q}\n${f.a}`).join("\n\n"), action: "anchor" },
  phone: { impact: 7, title: "Use one phone number everywhere", detail: "AI quotes a different number from your website.", label: "Copy fix", copy: () => "Update your phone number on Google, Yelp and other listings to match your website.", action: "copy" },
  llms: { impact: 5, title: "Add an llms.txt file", detail: "A plain summary AI tools can read. Ready to upload.", label: "Copy file", copy: (t) => t.llms_txt, action: "copy" },
};

/**
 * Rank fix candidates by impact and keep the top 5: real listing
 * opportunities that don't list you yet, then failing site checks, then reviews.
 */
export function buildTasks(opts: { sources: TaskSource[]; checks: SiteCheck[]; texts: Texts; totalAnswers: number; customerWord?: string }): Task[] {
  const out: Task[] = [];

  for (const s of opts.sources) {
    const t = sourceTask(s, opts.texts, opts.totalAnswers);
    if (t) out.push(t);
  }

  for (const c of opts.checks) {
    const t = CHECK_TASKS[c.key];
    if (!t || c.status === "pass") continue;
    out.push({ key: `site:${c.key}`, title: t.title, detail: t.detail, action: t.action, action_label: t.label, copy: t.copy(opts.texts), href: t.action === "anchor" ? "#paste" : null, impact: t.impact });
  }

  out.push({
    key: "reviews",
    title: `Ask 5 happy ${opts.customerWord ?? "customers"} for a Google review`,
    detail: "Reviews are one of the signals AI repeats. Your message is written.",
    action: "copy",
    action_label: "Copy message",
    copy: opts.texts.review_request,
    href: null,
    impact: 6,
  });

  return out.sort((a, b) => b.impact - a.impact).slice(0, 5);
}

/** The listing rows tasks need (structural copy of ListingRow, to keep this file import-free). */
export type TaskListing = {
  key: string;
  group: "foundation" | "niche";
  name: string;
  domain: string;
  url: string | null;
  state: "listed" | "not_found" | "unknown";
  action: "listed" | "covered" | "join";
  why: string;
  how: string;
  signup: string | null;
  weight: number;
  isList?: boolean;
};

/** A "get onto this site" task for a listing we checked and didn't find them on. */
export function listingTask(l: TaskListing, texts: Texts): Task | null {
  if (l.state !== "not_found") return null;
  const base = { key: `listing:${l.key}`, impact: (l.group === "foundation" ? 8.5 : 8) + l.weight * 0.4 };
  const detail = `${l.why} ${l.how}`;
  if (l.action === "covered") {
    return { ...base, title: `Get into “${short(l.name)}”`, detail, action: "pitch", action_label: "Copy pitch email", copy: texts.pitch_email, href: l.url };
  }
  if (l.action === "join") {
    return { ...base, title: `Join the ${l.domain.includes("reddit") ? "Reddit thread" : "discussion"} on ${l.domain}`, detail, action: "copy_open", action_label: "Copy reply & open ↗", copy: texts.community_reply ?? texts.listing_description, href: l.url };
  }
  if (l.isList) {
    return { ...base, title: `Add yourself to “${short(l.name)}”`, detail, action: "copy_open", action_label: "Copy line & open ↗", copy: texts.list_entry ?? texts.listing_description, href: l.url };
  }
  return { ...base, title: `Get listed on ${l.group === "foundation" ? l.name : l.domain}`, detail, action: "copy_open", action_label: "Copy & open ↗", copy: texts.listing_description, href: l.signup ?? l.url };
}

/**
 * Fold listing tasks into the report's top 5. A listing and a per-answer
 * source task for the same site keep only the stronger one.
 */
export function mergeListingTasks(tasks: Task[], listings: TaskListing[], texts: Texts): Task[] {
  const extra = listings.map((l) => listingTask(l, texts)).filter((t): t is Task => !!t);
  const domainOf = (t: Task) => t.key.startsWith("source:") ? t.key.slice(7) : t.key.startsWith("listing:niche:") ? t.key.slice(14) : null;
  const all = [...tasks.filter((t) => !t.key.startsWith("listing:")), ...extra].sort((a, b) => b.impact - a.impact);
  const seen = new Set<string>();
  const out: Task[] = [];
  for (const t of all) {
    const d = domainOf(t);
    if (d && seen.has(d)) continue;
    if (d) seen.add(d);
    out.push(t);
  }
  return out.slice(0, 5);
}

/**
 * Fix tracker: one running list of fixes per business (merged from every
 * weekly report), each with a state, and a weekly check of fixes marked done.
 * Checks only read what each weekly report already measured.
 */
import type { Task } from "@/lib/pipeline/tasks";

export type FixStatus = "todo" | "in_progress" | "done" | "skipped";

/** What the latest weekly scan says about a fix marked done. */
export type Verification =
  | { state: "pending" }                                   // no scan has run since it was marked done
  | { state: "confirmed"; detail: string; url: string | null }
  | { state: "not_yet"; detail: string }
  | { state: "unknown"; detail: string }                   // we tried, but can't tell
  | { state: "self" };                                     // we can't check this kind of fix

export type Progress = { task_key: string; status: "in_progress" | "done" | "skipped"; done_at: string | null; started_at: string | null; score_at_done: number | null };

export type LatestEvidence = {
  scanAt: string; // when the latest weekly scan started
  score: number | null;
  siteChecks: { key: string; status: "pass" | "fail" | "check" }[];
  listings: { key: string; state: "listed" | "not_found" | "unknown"; url: string | null; name: string }[] | null; // null = not checked for this scan
  sources: { domain: string; listsYou: boolean | null; topUrl: string | null }[];
  citedWhenNamed: string[]; // domains cited in answers that name you
};

export type Fix = Task & {
  status: FixStatus;
  doneAt: string | null;
  scoreAtDone: number | null;
  verification: Verification | null; // only for done fixes
  firstSeen: string; // when a report first suggested it
};

const bare = (d: string) => d.replace(/^www\./, "").toLowerCase();

export function verifyFix(key: string, doneAt: string | null, e: LatestEvidence | null): Verification {
  const [kind, ...rest] = key.split(":");
  const id = rest.join(":");
  const checkable = kind === "listing" || kind === "site" || kind === "source";
  if (!checkable) return { state: "self" };
  if (!e || !doneAt || e.scanAt <= doneAt) return { state: "pending" };

  if (kind === "site") {
    const c = e.siteChecks.find((x) => x.key === id);
    if (!c || c.status === "check") return { state: "unknown", detail: "This week's website check couldn't tell." };
    return c.status === "pass" ? { state: "confirmed", detail: "Your website now passes this check.", url: null } : { state: "not_yet", detail: "Your website still fails this check." };
  }
  if (kind === "listing") {
    if (!e.listings) return { state: "pending" };
    const l = e.listings.find((x) => x.key === id);
    if (!l || l.state === "unknown") return { state: "unknown", detail: "We couldn't check this site automatically this week." };
    return l.state === "listed" ? { state: "confirmed", detail: `Found you on ${l.name}.`, url: l.url } : { state: "not_yet", detail: `Not found on ${l.name} yet. New listings can take a few weeks to show up.` };
  }
  // source: AI cites this site and it lists you, or AI cites it when naming you.
  const domain = bare(id);
  const s = e.sources.find((x) => bare(x.domain) === domain);
  if (s?.listsYou || e.citedWhenNamed.some((d) => bare(d) === domain)) {
    return { state: "confirmed", detail: `AI now cites ${domain} and it mentions you.`, url: s?.topUrl ?? null };
  }
  if (s && s.listsYou === false) return { state: "not_yet", detail: `AI still cites ${domain}, but it doesn't mention you yet.` };
  return { state: "unknown", detail: `AI didn't cite ${domain} this week, so we couldn't check.` };
}

/**
 * The running fix list: every task any weekly report suggested (newest wording
 * wins), with its state and, for done fixes, this week's check.
 * Order: in progress, to do (by impact), done, skipped.
 */
export function buildFixList(reports: { at: string; tasks: Task[] }[], progress: Progress[], latest: LatestEvidence | null): Fix[] {
  const byKey = new Map<string, { task: Task; firstSeen: string }>();
  for (const r of [...reports].sort((a, b) => a.at.localeCompare(b.at))) {
    for (const t of r.tasks) {
      const prev = byKey.get(t.key);
      byKey.set(t.key, { task: t, firstSeen: prev?.firstSeen ?? r.at });
    }
  }
  const prog = new Map(progress.map((p) => [p.task_key, p]));
  const rank: Record<FixStatus, number> = { in_progress: 0, todo: 1, done: 2, skipped: 3 };
  return [...byKey.values()]
    .map(({ task, firstSeen }): Fix => {
      const p = prog.get(task.key);
      const status: FixStatus = p?.status ?? "todo";
      return {
        ...task,
        status,
        doneAt: status === "done" ? p?.done_at ?? null : null,
        scoreAtDone: status === "done" ? p?.score_at_done ?? null : null,
        verification: status === "done" ? verifyFix(task.key, p?.done_at ?? null, latest) : null,
        firstSeen,
      };
    })
    .sort((a, b) => rank[a.status] - rank[b.status] || b.impact - a.impact || a.title.localeCompare(b.title));
}

/** Fixes the latest scan confirmed, for chart markers and the weekly email. */
export function confirmedFixes(fixes: Fix[]): Fix[] {
  return fixes.filter((f) => f.verification?.state === "confirmed");
}

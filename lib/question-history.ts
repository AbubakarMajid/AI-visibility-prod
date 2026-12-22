/**
 * Question-level tracking: for each question and AI assistant, whether the
 * business was named in each of the last few weekly full scans.
 * Built from answers we already store, so it costs no AI calls.
 */
import { normalizeName, nameVariants } from "@/lib/pipeline/match";

export type HistoryScan = { id: string; at: string };
export type HistoryAnswer = {
  scanId: string;
  engine: string;
  question: string;
  questionNo: number;
  status: string;
  mentioned: boolean | null;
  linked: boolean | null;
  rank: number | null;
  businesses: { name: string; domain?: string | null }[];
};

/** One week for one question: won, lost, or no answer that week (not asked, or failed). */
export type Week = { scanId: string; at: string; state: "won" | "lost" | "none" };

export type QuestionRow = {
  key: string;
  engine: string;
  question: string;
  questionNo: number;
  weeks: Week[];           // oldest first, one per scan
  won: boolean | null;     // latest week with an answer; null if never answered
  rank: number | null;     // your rank in the latest answer
  winner: string | null;   // first business named in the latest answer that isn't you
  badge: "new_win" | "lost" | null;
  streak: number;          // weeks in a row with the latest result
};

export type QuestionSummary = { won: number; total: number; newWins: number; lost: number };

const isYouFn = (name: string, aliases: string[], domain: string | null) => {
  const you = new Set(nameVariants(name, aliases).map(normalizeName));
  return (b: { name: string; domain?: string | null }) =>
    you.has(normalizeName(b.name)) || (!!domain && !!b.domain && b.domain.replace(/^www\./, "") === domain.replace(/^www\./, ""));
};

/**
 * Rows for the questions asked in the latest scan, with up to `scans.length`
 * weeks of history. A question that was edited counts as new: history is
 * matched by its exact text.
 */
export function buildQuestionHistory(
  scans: HistoryScan[],
  answers: HistoryAnswer[],
  you: { name: string; aliases: string[]; domain: string | null },
): { rows: QuestionRow[]; summary: QuestionSummary } {
  const ordered = [...scans].sort((a, b) => a.at.localeCompare(b.at));
  const latest = ordered.at(-1);
  if (!latest) return { rows: [], summary: { won: 0, total: 0, newWins: 0, lost: 0 } };

  const keyOf = (a: { engine: string; question: string }) => `${a.engine}|${a.question.trim().toLowerCase()}`;
  const byKeyScan = new Map<string, HistoryAnswer>();
  for (const a of answers) byKeyScan.set(`${keyOf(a)}#${a.scanId}`, a);
  const isYou = isYouFn(you.name, you.aliases, you.domain);

  const rows: QuestionRow[] = [];
  const seen = new Set<string>();
  for (const a of answers) {
    if (a.scanId !== latest.id) continue;
    const key = keyOf(a);
    if (seen.has(key)) continue;
    seen.add(key);

    const weeks: Week[] = ordered.map((s) => {
      const x = byKeyScan.get(`${key}#${s.id}`);
      const state = !x || x.status !== "done" ? "none" : x.mentioned || x.linked ? "won" : "lost";
      return { scanId: s.id, at: s.at, state };
    });
    const answered = weeks.filter((w) => w.state !== "none");
    const last = answered.at(-1);
    const prev = answered.at(-2);
    let streak = 0;
    if (last) for (let i = answered.length - 1; i >= 0 && answered[i].state === last.state; i--) streak++;

    const latestAnswer = byKeyScan.get(`${key}#${latest.id}`);
    const done = latestAnswer?.status === "done" ? latestAnswer : null;
    rows.push({
      key,
      engine: a.engine,
      question: a.question,
      questionNo: a.questionNo,
      weeks,
      won: last ? last.state === "won" : null,
      rank: done && (done.mentioned || done.linked) ? done.rank : null,
      winner: done ? (done.businesses.find((b) => !isYou(b))?.name ?? null) : null,
      badge: last && prev && last.scanId === latest.id ? (last.state === "won" && prev.state === "lost" ? "new_win" : last.state === "lost" && prev.state === "won" ? "lost" : null) : null,
      streak,
    });
  }

  rows.sort((x, y) => x.questionNo - y.questionNo || x.engine.localeCompare(y.engine));
  const thisWeek = rows.filter((r) => r.weeks.at(-1)!.state !== "none");
  return {
    rows,
    summary: {
      won: thisWeek.filter((r) => r.weeks.at(-1)!.state === "won").length,
      total: thisWeek.length,
      newWins: rows.filter((r) => r.badge === "new_win").length,
      lost: rows.filter((r) => r.badge === "lost").length,
    },
  };
}

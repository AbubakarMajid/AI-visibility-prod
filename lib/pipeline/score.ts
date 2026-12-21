export type ScoredAnswer = {
  status: "pending" | "running" | "done" | "failed";
  mentioned: boolean | null;
  linked: boolean | null;
};

export type ScoreLabel = "Low" | "Some" | "Good" | "Strong";

export type ScoreResult = {
  score: number | null;   // null when no answers came back
  answered: number;       // answers returned (denominator)
  hits: number;           // mentioned OR linked
  mentions: number;
  links: number;
  linkRate: number | null; // % of returned answers that link the domain
  label: ScoreLabel | null;
};

/** score = round(100 × answers that mention OR link ÷ answers returned). */
export function computeScore(answers: ScoredAnswer[]): ScoreResult {
  const returned = answers.filter((a) => a.status === "done");
  const hits = returned.filter((a) => a.mentioned || a.linked).length;
  const mentions = returned.filter((a) => a.mentioned).length;
  const links = returned.filter((a) => a.linked).length;
  if (returned.length === 0) {
    return { score: null, answered: 0, hits, mentions, links, linkRate: null, label: null };
  }
  const score = Math.round((100 * hits) / returned.length);
  return {
    score,
    answered: returned.length,
    hits,
    mentions,
    links,
    linkRate: Math.round((100 * links) / returned.length),
    label: scoreLabel(score),
  };
}

export function scoreLabel(score: number): ScoreLabel {
  if (score >= 75) return "Strong";
  if (score >= 50) return "Good";
  if (score >= 25) return "Some";
  return "Low";
}

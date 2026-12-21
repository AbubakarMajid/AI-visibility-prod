import { normalizeName } from "./match";

export type DiffInput = {
  score: number | null;
  answers: { engine: string; question: string; status: string; mentioned: boolean | null; linked: boolean | null }[];
  competitors: { name: string; count: number }[];
};

export type Changes = {
  score_delta: number | null;
  previous_score: number | null;
  gained: { engine: string; question: string }[];
  lost: { engine: string; question: string }[];
  new_competitors: string[];
};

/** Compare a full scan with the previous full scan of the same business. */
export function diffScans(current: DiffInput, previous: DiffInput | null): Changes {
  if (!previous) return { score_delta: null, previous_score: null, gained: [], lost: [], new_competitors: [] };

  const key = (a: { engine: string; question: string }) => `${a.engine}|${a.question}`;
  const hit = (a: DiffInput["answers"][number]) => a.status === "done" && !!(a.mentioned || a.linked);
  const prev = new Map(previous.answers.filter((a) => a.status === "done").map((a) => [key(a), hit(a)]));

  const gained: Changes["gained"] = [];
  const lost: Changes["lost"] = [];
  for (const a of current.answers) {
    if (a.status !== "done" || !prev.has(key(a))) continue; // compare only answers that came back both weeks
    const before = prev.get(key(a))!;
    const now = hit(a);
    if (now && !before) gained.push({ engine: a.engine, question: a.question });
    if (!now && before) lost.push({ engine: a.engine, question: a.question });
  }

  const top5 = (cs: DiffInput["competitors"]) => [...cs].sort((x, y) => y.count - x.count).slice(0, 5);
  const prevTop = new Set(top5(previous.competitors).map((c) => normalizeName(c.name)));
  const new_competitors = top5(current.competitors)
    .filter((c) => !prevTop.has(normalizeName(c.name)))
    .map((c) => c.name);

  return {
    score_delta: current.score != null && previous.score != null ? current.score - previous.score : null,
    previous_score: previous.score,
    gained,
    lost,
    new_competitors,
  };
}

/** Alert rules: score fell by 5+ points, or a new competitor reached the top 5. */
export function alertReasons(c: Changes): { scoreDrop: boolean; newCompetitor: boolean } {
  return { scoreDrop: c.score_delta != null && c.score_delta <= -5, newCompetitor: c.new_competitors.length > 0 };
}

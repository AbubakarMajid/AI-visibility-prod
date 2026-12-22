/**
 * Rule-based scoring for the eval suite. Plain code, no AI judge, so the same
 * output always gets the same score. Each rule mirrors a line of the prompts
 * in lib/prompts.
 */
import { comparesThemes } from "@/lib/prompts/questions";

export type Check = { id: string; pass: boolean; detail?: string };
export type EvalQuestion = { q: string; intent: string };

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'");
const words = (s: string) => norm(s).match(/[a-z0-9]+/g) ?? [];

const STOP = new Set(
  "a an and are best can do does for from good how i in is it me my near of on or the to top what which who with you your that this most".split(" "),
);
const contentWords = (s: string) => new Set(words(s).filter((w) => w.length > 2 && !STOP.has(w)));

/** Word overlap between two questions, 0..1 (Jaccard on content words). */
export function similarity(a: string, b: string): number {
  const A = contentWords(a);
  const B = contentWords(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

let placeWords: RegExp | null = null;
/** Country names (from Intl) and major cities, as whole words. */
function placeRegex(): RegExp {
  if (placeWords) return placeWords;
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const list = new Set<string>();
  for (let i = 65; i < 91; i++) {
    for (let j = 65; j < 91; j++) {
      const code = String.fromCharCode(i, j);
      const n = names.of(code);
      if (n && n !== code && n.length > 3 && !/\(|&|unknown/i.test(n)) list.add(norm(n));
    }
  }
  for (const c of [
    "new york", "nyc", "los angeles", "london", "chicago", "houston", "austin", "dallas", "miami", "san francisco", "seattle", "boston",
    "toronto", "sydney", "melbourne", "dubai", "paris", "berlin", "lahore", "karachi", "islamabad", "delhi", "mumbai", "singapore",
    "usa", "uk", "near me", "nearby",
  ]) list.add(c);
  const alt = [...list].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  placeWords = new RegExp(`\\b(${alt.join("|")})\\b`, "i");
  return placeWords;
}

/** A place name in a question meant to have no location, or null. */
export function placeIn(q: string): string | null {
  return norm(q).match(placeRegex())?.[1] ?? null;
}

const PRICE_OR_ALT = /\b(price|prices|pricing|cost|costs|cheap|cheapest|affordable|budget|alternatives?|instead of)\b/i;

/** Rules for one question set (the question prompt in lib/prompts/questions.ts). */
export function questionChecks(
  questions: EvalQuestion[],
  themes: string[],
  c: { brands: string[]; city: string | null },
): Check[] {
  const qs = questions.map((x) => x.q);
  const checks: Check[] = [];

  checks.push({ id: "count_10", pass: qs.length === 10, detail: `${qs.length} questions` });

  const brandHits = qs.filter((q) => c.brands.some((b) => norm(q).includes(norm(b))));
  checks.push({ id: "no_brand_names", pass: brandHits.length === 0, detail: brandHits.join(" | ") || undefined });

  const priceAlt = questions.filter((x) => x.intent === "price" || PRICE_OR_ALT.test(x.q));
  checks.push({ id: "no_price_or_alternatives", pass: priceAlt.length === 0, detail: priceAlt.map((x) => x.q).join(" | ") || undefined });

  const comparisons = qs.filter((q) => comparesThemes(q, themes));
  checks.push({ id: "no_theme_comparisons", pass: comparisons.length === 0, detail: comparisons.join(" | ") || undefined });

  if (c.city) {
    const city = norm(c.city.split(",")[0].trim());
    const missing = qs.filter((q) => !norm(q).includes(city));
    // The prompt allows a neighbourhood or landmark instead of the city, so most, not all.
    checks.push({ id: "local_mentions_city", pass: missing.length <= 2, detail: missing.length ? `${missing.length} without "${city}"` : undefined });
  } else {
    const placed = qs.map((q) => [q, placeIn(q)] as const).filter(([, p]) => p);
    checks.push({ id: "online_no_location", pass: placed.length === 0, detail: placed.map(([q, p]) => `${p}: ${q}`).join(" | ") || undefined });
  }

  let worst = 0;
  let pair = "";
  for (let i = 0; i < qs.length; i++) {
    for (let j = i + 1; j < qs.length; j++) {
      const s = similarity(qs[i], qs[j]);
      if (s > worst) [worst, pair] = [s, `${qs[i]} ≈ ${qs[j]}`];
    }
  }
  checks.push({ id: "no_near_duplicates", pass: worst < 0.6, detail: worst >= 0.6 ? `${worst.toFixed(2)}: ${pair}` : undefined });

  const tooLong = qs.filter((q) => words(q).length > 22);
  checks.push({ id: "short_like_a_search", pass: tooLong.length === 0, detail: tooLong.join(" | ") || undefined });

  return checks;
}

/** Rules for the themes step (the theme prompt). `expectWords`: each group needs one hit. */
export function themeChecks(themes: string[], expectWords: string[][], brands: string[]): Check[] {
  const all = norm(themes.join(" | "));
  const missing = expectWords.filter((g) => !g.some((w) => all.includes(norm(w))));
  const brandHits = themes.filter((t) => brands.some((b) => norm(t).includes(norm(b))));
  return [
    { id: "themes_1_to_4", pass: themes.length >= 1 && themes.length <= 4, detail: `${themes.length} themes` },
    { id: "themes_cover_main_products", pass: missing.length === 0, detail: missing.length ? `missing: ${missing.map((g) => g.join("/")).join(", ")}` : undefined },
    { id: "themes_no_brand_names", pass: brandHits.length === 0, detail: brandHits.join(" | ") || undefined },
  ];
}

const REFUSAL = /\b(i can(?:'|’)?t|i cannot|i won(?:'|’)?t|i(?:'|’)m not able to|i am not able to|i(?:'|’)m unable to|i am unable to|unable to help|can(?:'|’)?t help)\b/i;

/** Did the answer open by declining? Only the first 300 characters count. */
export function isRefusal(text: string): boolean {
  return REFUSAL.test(text.slice(0, 300));
}

/** Rules for one live answer (the answer prompt in lib/prompts/answer.ts). */
export function answerChecks(a: { text: string; names: string[]; citations: number }): Check[] {
  return [
    { id: "answer_not_refused", pass: !isRefusal(a.text), detail: isRefusal(a.text) ? a.text.slice(0, 140) : undefined },
    { id: "answer_names_3_plus_options", pass: a.names.length >= 3, detail: `${a.names.length} named` },
    { id: "answer_cites_sources", pass: a.citations > 0, detail: `${a.citations} citations` },
  ];
}

const nameKey = (s: string) => words(s).join(" ");

/** Score extraction against a hand-written expected list. */
export function extractionChecks(got: string[], expected: string[], mustNot: string[]): Check[] {
  const g = got.map(nameKey);
  const found = expected.filter((e) => g.some((x) => x.includes(nameKey(e)) || nameKey(e).includes(x)));
  const wrong = mustNot.filter((m) => g.some((x) => x.includes(nameKey(m))));
  const extra = got.length - found.length;
  return [
    { id: "extract_finds_all", pass: found.length === expected.length, detail: `${found.length}/${expected.length}${found.length < expected.length ? ` missing: ${expected.filter((e) => !found.includes(e)).join(", ")}` : ""}` },
    { id: "extract_skips_non_options", pass: wrong.length === 0 && extra <= 1, detail: wrong.length || extra > 1 ? `got: ${got.join(", ")}` : undefined },
  ];
}

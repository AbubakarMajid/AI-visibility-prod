/**
 * Eval suite: runs the real prompts on fixed cases and scores the output with
 * the rules in evals/checks.ts. Calls the models, so it costs money (about
 * 10-40¢ a run); it is never part of `pnpm test`.
 *
 *   pnpm eval                      all cases, 2 live answers per case
 *   pnpm eval --case isgen         one case
 *   pnpm eval --answers 0          skip live answers (questions + extraction only, ~5¢)
 *   pnpm eval --runs 3             repeat each case to see how stable it is
 *   pnpm eval --save-baseline      store this run as the baseline to compare against
 *
 * Every run is saved to evals/results/ (gitignored) and compared with
 * evals/baseline.json. Exits 1 if a check's pass rate drops 10+ points.
 */
process.env.LLM_CACHE = "off"; // score the models, not yesterday's cached results

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { askEngine } from "@/lib/engines";
import { readAnswer } from "@/lib/pipeline/extract";
import { parseLocation } from "@/lib/pipeline/location";
import { writeQuestionSet } from "@/lib/pipeline/questions";
import { answerChecks, extractionChecks, questionChecks, themeChecks, type Check } from "./checks";

type Case = {
  id: string;
  name: string | null;
  website: string | null;
  category: string;
  location: string;
  services: string[];
  facts: { title: string | null; description: string | null; h1: string | null } | null;
  expect: { themeWords: string[][]; brands: string[] };
};
type ExtractCase = { id: string; online: boolean; text: string; expected: string[]; mustNot: string[] };
type Row = { case: string; run: number; step: string; checks: Check[]; output?: unknown };

const dir = import.meta.dirname;
const { values: args } = parseArgs({
  options: {
    case: { type: "string" },
    answers: { type: "string", default: "2" },
    runs: { type: "string", default: "1" },
    "save-baseline": { type: "boolean", default: false },
  },
});
const answersPerCase = Math.max(0, Number(args.answers));
const runs = Math.max(1, Number(args.runs));

const cases = (JSON.parse(readFileSync(path.join(dir, "cases.json"), "utf8")).cases as Case[]).filter((c) => !args.case || c.id === args.case);
const extractCases = JSON.parse(readFileSync(path.join(dir, "extraction.json"), "utf8")).cases as ExtractCase[];
if (!cases.length) {
  console.error(`No case "${args.case}". Cases: ${JSON.parse(readFileSync(path.join(dir, "cases.json"), "utf8")).cases.map((c: Case) => c.id).join(", ")}`);
  process.exit(1);
}

const rows: Row[] = [];
let calls = 0;
const t0 = Date.now();

async function runCase(c: Case, run: number) {
  const loc = parseLocation(c.location);
  const domain = c.website ? new URL(c.website).hostname.replace(/^www\./, "") : null;
  const source = c.name ? { name: c.name, website: c.website, facts: c.facts } : null;
  const set = await writeQuestionSet(c.category, loc, c.services, c.category === "other" ? domain : null, source);
  calls += 2; // themes + questions (+1 when a fix is needed, not counted)

  rows.push({ case: c.id, run, step: "themes", checks: [...themeChecks(set.themes.themes, c.expect.themeWords, c.expect.brands), { id: "themes_step_ran", pass: !set.themesFailed }], output: set.themes });
  rows.push({ case: c.id, run, step: "questions", checks: questionChecks(set.questions, set.themes.themes, { brands: c.expect.brands, city: loc.city || null }), output: set.questions });

  // Ask a spread of questions: first, middle, last...
  const picks = [...new Set(Array.from({ length: answersPerCase }, (_, i) => Math.round((i * (set.questions.length - 1)) / Math.max(1, answersPerCase - 1))))].slice(0, answersPerCase);
  await Promise.all(
    picks.map(async (i) => {
      const q = set.questions[i].q;
      try {
        const raw = await askEngine("chatgpt", q, { city: loc.city, region: loc.region, country: loc.country }, AbortSignal.timeout(90_000));
        const reading = await readAnswer(raw.text, raw.citations, { name: c.name ?? "", aliases: [], domain, online: !loc.city });
        calls += 2;
        rows.push({
          case: c.id,
          run,
          step: `answer q${i + 1}`,
          checks: answerChecks({ text: raw.text, names: reading.businesses.map((b) => b.name), citations: raw.citations.length }),
          output: { question: q, named: reading.businesses.map((b) => b.name), start: raw.text.slice(0, 200) },
        });
      } catch (e) {
        rows.push({ case: c.id, run, step: `answer q${i + 1}`, checks: [{ id: "answer_call_ok", pass: false, detail: e instanceof Error ? e.message : String(e) }], output: { question: q } });
      }
    }),
  );
}

async function runExtraction(x: ExtractCase, run: number) {
  const reading = await readAnswer(x.text, [], { name: "__none__", aliases: [], domain: null, online: x.online });
  calls += 1;
  const names = reading.businesses.map((b) => b.name);
  rows.push({ case: `extract:${x.id}`, run, step: "extraction", checks: extractionChecks(names, x.expected, x.mustNot), output: names });
}

for (let run = 1; run <= runs; run++) {
  await Promise.all([
    ...cases.map((c) =>
      runCase(c, run).catch((e) => rows.push({ case: c.id, run, step: "setup", checks: [{ id: "case_ran", pass: false, detail: e instanceof Error ? e.message : String(e) }] })),
    ),
    ...(args.case ? [] : extractCases.map((x) => runExtraction(x, run))),
  ]);
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

const byCheck = new Map<string, { pass: number; total: number }>();
for (const r of rows) {
  for (const ch of r.checks) {
    const m = byCheck.get(ch.id) ?? { pass: 0, total: 0 };
    m.total++;
    if (ch.pass) m.pass++;
    byCheck.set(ch.id, m);
  }
}
const rates: Record<string, number> = Object.fromEntries([...byCheck].map(([id, m]) => [id, Math.round((m.pass / m.total) * 100)]));

rows.sort((a, b) => a.case.localeCompare(b.case) || a.run - b.run || a.step.localeCompare(b.step));
console.log("\nFailures");
let failures = 0;
for (const r of rows) {
  for (const ch of r.checks.filter((x) => !x.pass)) {
    failures++;
    console.log(`  ✗ ${r.case}${runs > 1 ? ` #${r.run}` : ""} · ${r.step} · ${ch.id}${ch.detail ? `\n      ${ch.detail}` : ""}`);
  }
}
if (!failures) console.log("  none");

const baselinePath = path.join(dir, "baseline.json");
const baseline: Record<string, number> | null = existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, "utf8")).rates : null;
console.log(`\nPass rate by check${baseline ? " (vs baseline)" : ""}`);
let regressed = false;
for (const [id, m] of [...byCheck].sort(([a], [b]) => a.localeCompare(b))) {
  const rate = rates[id];
  const before = baseline?.[id];
  const delta = before == null ? "" : rate - before === 0 ? "  =" : `  ${rate - before > 0 ? "+" : ""}${rate - before}`;
  if (before != null && rate - before <= -10) regressed = true;
  console.log(`  ${String(rate).padStart(3)}%  ${id.padEnd(30)} ${m.pass}/${m.total}${delta}`);
}
console.log(`\n${cases.length} cases × ${runs} run(s), ~${calls} model calls, ${((Date.now() - t0) / 1000).toFixed(0)}s`);

const out = { at: new Date().toISOString(), args, rates, rows };
mkdirSync(path.join(dir, "results"), { recursive: true });
const file = path.join(dir, "results", `${out.at.replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(`Saved ${path.relative(process.cwd(), file)}`);
if (args["save-baseline"]) {
  writeFileSync(baselinePath, JSON.stringify({ at: out.at, args, rates }, null, 2) + "\n");
  console.log("Saved as baseline.");
}
if (regressed) {
  console.log("\nA check dropped 10+ points from the baseline.");
  process.exit(1);
}

import "server-only";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { categoryLabel } from "./categories";
import { createHash } from "node:crypto";
import { cityKey, hasPlace, type ParsedLocation } from "./location";
import { comparesThemes, FIX_PROMPT, questionPrompt } from "@/lib/prompts/questions";
import { extractThemes, type Themes } from "./themes";
import { env } from "@/lib/env";

export const FREE_QUESTIONS = 6;
export const FULL_QUESTIONS = 10;

export const Question = z.object({
  q: z.string().min(8).max(160),
  intent: z.enum(["best", "service", "price", "hours", "landmark", "trust"]),
});
export type Question = z.infer<typeof Question>;

const Generated = z.object({ questions: z.array(Question) });

export type QuestionSet = { id: string; questions: Question[] };

/** Owner-edited questions: 3-10 plain questions. */
export const CustomQuestions = z.array(z.string().trim().min(8).max(200)).min(3).max(FULL_QUESTIONS);

/** Fingerprint of a question list, stored on each scan so the chart can mark changes. */
export function questionsHash(qs: string[]): string {
  return createHash("sha1").update(qs.map((q) => q.trim().toLowerCase()).join("\n")).digest("hex").slice(0, 12);
}

/**
 * One question set per category + city, reused every week so scores compare.
 * Generated once with a single model call, then stored. Businesses in the
 * catch-all "other" category get their own set (`scope`, e.g. their domain):
 * an AI detector and a bakery shouldn't share questions.
 */
export async function getQuestionSet(category: string, loc: ParsedLocation, services: string[], scope?: string | null, loadSource?: () => Promise<ThemeSource | null>): Promise<QuestionSet> {
  const db = supabaseAdmin();
  const key = category === "other" && scope ? `${cityKey(loc)}|${scope.toLowerCase()}` : cityKey(loc);
  const existing = await db.from("question_sets").select("id, questions").eq("category", category).eq("city_key", key).maybeSingle();
  if (existing.data) return { id: existing.data.id, questions: z.array(Question).parse(existing.data.questions) };

  const questions = await generateQuestions(category, loc, services, scope, loadSource ? await loadSource() : null);
  const ins = await db
    .from("question_sets")
    .insert({ category, city_key: key, questions })
    .select("id, questions")
    .single();
  if (ins.error) {
    // Lost a race with another scan for the same category + city: use theirs.
    const again = await db.from("question_sets").select("id, questions").eq("category", category).eq("city_key", key).single();
    if (again.error) throw again.error;
    return { id: again.data.id, questions: z.array(Question).parse(again.data.questions) };
  }
  return { id: ins.data.id, questions };
}

export type ThemeSource = { name: string; website?: string | null; facts: { title?: string | null; description?: string | null; h1?: string | null; text?: string | null } | null };

/**
 * Themes step, then the question writer, then a code check that rewrites any
 * question comparing two themes. All on OPENAI_QUESTION_MODEL, reasoning none.
 */
export async function generateQuestions(category: string, loc: ParsedLocation, services: string[], scope?: string | null, source?: ThemeSource | null): Promise<Question[]> {
  return (await writeQuestionSet(category, loc, services, scope, source)).questions;
}

/** Same as generateQuestions, also returning the themes used (for the eval suite). */
export async function writeQuestionSet(category: string, loc: ParsedLocation, services: string[], scope?: string | null, source?: ThemeSource | null): Promise<{ questions: Question[]; themes: Themes; themesFailed: boolean }> {
  let themesFailed = false;
  const label = categoryLabel(category);
  const local = hasPlace(loc);
  let themes: Themes;
  try {
    themes = await extractThemes({
      name: source?.name ?? label,
      website: source?.website ?? scope ?? null,
      services,
      facts: source?.facts ?? null,
    });
  } catch (e) {
    // Themes only sharpen the questions; without them, write from the services we read.
    console.error("generateQuestions: themes failed, using services", e);
    themesFailed = true;
    const fromServices = services.map((x) => x.toLowerCase().trim().slice(0, 60)).filter((x) => x.length >= 2).slice(0, 4);
    themes = { themes: fromServices.length ? fromServices : [label.toLowerCase()], audience: "", brands_to_avoid: source?.name ? [source.name] : [] };
  }
  const out = await structured({
    schema: Generated,
    name: "question_set",
    model: env("OPENAI_QUESTION_MODEL"),
    system: questionPrompt(local),
    input: JSON.stringify({
      business_type: category === "other" ? "see themes" : label,
      themes: themes.themes,
      audience: themes.audience || undefined,
      brands_to_avoid: themes.brands_to_avoid,
      website: category === "other" && scope ? scope : undefined,
      city: local ? loc.display : undefined,
    }),
  });
  const qs = out.questions.slice(0, FULL_QUESTIONS);
  if (qs.length < FULL_QUESTIONS) throw new Error(`Question generator returned ${qs.length} questions`);
  return { questions: await fixThemeComparisons(qs, themes.themes), themes, themesFailed };
}

const Fixed = z.object({ questions: z.array(z.string().min(8).max(160)) });

/** Rewrite questions that compare two themes. On failure the originals stay. */
async function fixThemeComparisons(qs: Question[], themes: string[]): Promise<Question[]> {
  const flagged = qs.map((q, i) => ({ i, q: q.q })).filter((x) => comparesThemes(x.q, themes));
  if (!flagged.length) return qs;
  try {
    const out = await structured({
      schema: Fixed,
      name: "fixed_questions",
      model: env("OPENAI_QUESTION_MODEL"),
      system: FIX_PROMPT,
      input: JSON.stringify({ themes, questions: flagged.map((x) => x.q) }),
    });
    const next = [...qs];
    flagged.forEach((x, k) => {
      const r = out.questions[k]?.trim();
      if (r) next[x.i] = { ...next[x.i], q: r };
    });
    return next;
  } catch {
    return qs;
  }
}

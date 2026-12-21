import "server-only";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { categoryLabel } from "./categories";
import { cityKey, type ParsedLocation } from "./location";

export const FREE_QUESTIONS = 6;
export const FULL_QUESTIONS = 10;

export const Question = z.object({
  q: z.string().min(8).max(160),
  intent: z.enum(["best", "service", "price", "hours", "landmark", "trust"]),
});
export type Question = z.infer<typeof Question>;

const Generated = z.object({ questions: z.array(Question) });

export type QuestionSet = { id: string; questions: Question[] };

/**
 * One question set per category + city, reused every week so scores compare.
 * Generated once with a single model call, then stored.
 */
export async function getQuestionSet(category: string, loc: ParsedLocation, services: string[]): Promise<QuestionSet> {
  const db = supabaseAdmin();
  const key = cityKey(loc);
  const existing = await db.from("question_sets").select("id, questions").eq("category", category).eq("city_key", key).maybeSingle();
  if (existing.data) return { id: existing.data.id, questions: z.array(Question).parse(existing.data.questions) };

  const questions = await generateQuestions(category, loc, services);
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

async function generateQuestions(category: string, loc: ParsedLocation, services: string[]): Promise<Question[]> {
  const label = categoryLabel(category);
  const out = await structured({
    schema: Generated,
    name: "question_set",
    system:
      "You write the questions real people type into ChatGPT or Gemini when choosing a local business. " +
      "Write exactly 10, short and natural, lowercase is fine, no brand names. " +
      "Every question must contain the city or a neighbourhood/landmark in it. " +
      "Mix intents on purpose. Order matters: questions 1-6 must be the 6 most common " +
      "(at least: 2 'best', 1 'service', 1 'hours', 1 'trust', 1 'price' or 'landmark'). " +
      "Questions 7-10 cover the remaining intents and specific services.",
    input: JSON.stringify({
      business_type: label,
      city: loc.display,
      typical_services: services.length ? services : undefined,
    }),
  });
  const qs = out.questions.slice(0, FULL_QUESTIONS);
  if (qs.length < FULL_QUESTIONS) throw new Error(`Question generator returned ${qs.length} questions`);
  return qs;
}

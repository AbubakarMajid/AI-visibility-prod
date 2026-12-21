import "server-only";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { categoryLabel } from "./categories";
import { createHash } from "node:crypto";
import { cityKey, hasPlace, type ParsedLocation } from "./location";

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
export async function getQuestionSet(category: string, loc: ParsedLocation, services: string[], scope?: string | null): Promise<QuestionSet> {
  const db = supabaseAdmin();
  const key = category === "other" && scope ? `${cityKey(loc)}|${scope.toLowerCase()}` : cityKey(loc);
  const existing = await db.from("question_sets").select("id, questions").eq("category", category).eq("city_key", key).maybeSingle();
  if (existing.data) return { id: existing.data.id, questions: z.array(Question).parse(existing.data.questions) };

  const questions = await generateQuestions(category, loc, services, scope);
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

export async function generateQuestions(category: string, loc: ParsedLocation, services: string[], scope?: string | null): Promise<Question[]> {
  const label = categoryLabel(category);
  const local = hasPlace(loc);
  const out = await structured({
    schema: Generated,
    name: "question_set",
    system: local
      ? "You write the questions real people type into ChatGPT or Gemini when choosing a local business. " +
        "Write exactly 10, short and natural, lowercase is fine, no brand names. " +
        "Each is asked to the AI assistant to find or compare options, never to the business itself: no 'do you', 'is this', 'can you'. " +
        "Every question must be one where a helpful answer names specific businesses, products or services, because we measure who AI recommends: " +
        "'best', 'which', 'top', 'recommend', 'alternatives to', 'cheapest', 'most trusted'. " +
        "Never write how-to, workflow, definition or 'how reliable is X' questions, or category-vs-category comparisons (e.g. 'generator vs detector'): their answers name no one. " +
        "Never ask for anything an AI assistant would refuse (cheating, evading detection, bypassing rules); ask for the legitimate need instead. " +
        "Every question must contain the city or a neighbourhood/landmark in it. " +
        "Mix intents on purpose. Order matters: questions 1-6 must be the 6 most common " +
        "(at least: 2 'best', 1 'service', 1 'hours', 1 'trust', 1 'price' or 'landmark'). " +
        "Questions 7-10 cover the remaining intents and specific services."
      : "You write the questions real people type into ChatGPT or Gemini when choosing a business, product or service of this kind. " +
        "There is no location: never mention a city, region or country. " +
        "Write exactly 10, short and natural, lowercase is fine, no brand names. " +
        "Each is asked to the AI assistant to find or compare options, never to the business itself: no 'do you', 'is this', 'can you'. " +
        "Good: 'which ai detector is most accurate for essays?'. Bad: 'is this ai detector accurate?'. " +
        "Every question must be one where a helpful answer names specific businesses, products or services, because we measure who AI recommends: " +
        "'best', 'which', 'top', 'recommend', 'alternatives to', 'cheapest', 'most trusted'. " +
        "Never write how-to, workflow, definition or 'how reliable is X' questions, or category-vs-category comparisons (e.g. 'generator vs detector'): their answers name no one. " +
        "Never ask for anything an AI assistant would refuse (cheating, evading detection, bypassing rules); ask for the legitimate need instead. " +
        "Mix intents on purpose. Order matters: questions 1-6 must be the 6 most common " +
        "(at least: 2 'best', 1 'service', 1 'trust', 1 'price'; use 'service' for specific use cases). " +
        "Questions 7-10 cover alternatives, comparisons and specific use cases. Never use the 'hours' or 'landmark' intents.",
    input: JSON.stringify({
      business_type: category === "other" ? "see typical_services" : label,
      city: local ? loc.display : undefined,
      typical_services: services.length ? services : undefined,
      website: category === "other" && scope ? scope : undefined,
    }),
  });
  const qs = out.questions.slice(0, FULL_QUESTIONS);
  if (qs.length < FULL_QUESTIONS) throw new Error(`Question generator returned ${qs.length} questions`);
  return qs;
}

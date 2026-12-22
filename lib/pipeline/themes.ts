import "server-only";
import { z } from "zod";
import { env } from "@/lib/env";
import { structured } from "@/lib/llm";
import { THEME_PROMPT } from "@/lib/prompts/questions";

export const Themes = z.object({
  themes: z.array(z.string().min(2).max(60)).min(1).max(4),
  audience: z.string().max(120),
  brands_to_avoid: z.array(z.string().max(80)).max(12),
});
export type Themes = z.infer<typeof Themes>;

type Facts = { title?: string | null; description?: string | null; h1?: string | null; text?: string | null } | null;

/** What the business sells, in customers' words, plus its own names to keep out of questions. */
export async function extractThemes(b: { name: string; website?: string | null; services: string[]; facts: Facts }): Promise<Themes> {
  return structured({
    schema: Themes,
    name: "themes",
    model: env("OPENAI_QUESTION_MODEL"),
    system: THEME_PROMPT,
    input: JSON.stringify({
      name: b.name,
      website: b.website ?? undefined,
      services_read: b.services,
      title: b.facts?.title ?? undefined,
      description: b.facts?.description ?? undefined,
      h1: b.facts?.h1 ?? undefined,
      page_text: b.facts?.text ? b.facts.text.slice(0, 1500) : undefined,
    }),
  });
}

import "server-only";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { extractPrompt } from "@/lib/prompts/extract";
import { linksDomain, mentionsName, normalizeDomain, type Citation } from "./match";
import { reconcile, type ExtractedBusiness } from "./reconcile";

const Extracted = z.object({
  businesses: z
    .array(
      z.object({
        name: z.string(),
        domain: z.string().nullable().describe("Website domain if the answer gives or cites one, else null"),
      }),
    )
    .describe("Businesses the answer recommends, in the order it presents them"),
});

export type BusinessRef = { name: string; aliases: string[]; domain: string | null; /** No city: an online business, so the answer names products and tools. */ online?: boolean };

export type AnswerReading = {
  mentioned: boolean;
  linked: boolean;
  rank: number | null;
  businesses: ExtractedBusiness[];
  disagreement: Record<string, unknown> | null;
};

/** Deterministic checks first, then one small-model call for the ranked list. */
export async function readAnswer(text: string, citations: Citation[], biz: BusinessRef): Promise<AnswerReading> {
  const mentioned = mentionsName(text, biz.name, biz.aliases);
  const linked = linksDomain(text, citations, biz.domain);

  let businesses: ExtractedBusiness[] = [];
  let extractError: string | null = null;
  if (text.trim()) {
    try {
      const out = await structured({
        schema: Extracted,
        name: "recommended_businesses",
        system: extractPrompt(!!biz.online),
        input: text.slice(0, 8000),
        timeoutMs: 20_000,
        repeatable: true, // same answer text, same list
        cacheDays: 30,
      });
      businesses = out.businesses.slice(0, 10).map((b) => ({
        name: b.name.trim().slice(0, 120),
        domain: b.domain ? normalizeDomain(b.domain) : null,
      }));
    } catch (e) {
      // Ranking is a nice-to-have; the score never depends on it.
      extractError = e instanceof Error ? e.message : String(e);
    }
  }

  const r = reconcile({ mentioned, linked }, businesses, biz);
  return {
    mentioned,
    linked,
    rank: r.rank,
    businesses,
    disagreement: r.disagreement || extractError ? { ...(r.disagreement ?? {}), ...(extractError ? { extractError } : {}) } : null,
  };
}

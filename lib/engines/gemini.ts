import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";
import { normalizeDomain, type Citation } from "@/lib/pipeline/match";
import type { Location, RawAnswer } from "./types";

let client: GoogleGenAI | null = null;
function gemini() {
  if (!client) client = new GoogleGenAI({ apiKey: env("GEMINI_API_KEY") });
  return client;
}

/**
 * Gemini with Google Search grounding. The city is already in the question text.
 * Grounding chunk URIs are redirect links, so the chunk title (usually the
 * source domain) is kept as `domain` for grouping and matching.
 */
export async function ask(question: string, _loc: Location, signal?: AbortSignal): Promise<RawAnswer> {
  const t0 = Date.now();
  const res = await gemini().models.generateContent({
    model: env("GEMINI_MODEL"),
    contents: question,
    config: { tools: [{ googleSearch: {} }], abortSignal: signal },
  });

  const citations: Citation[] = [];
  const chunks = res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  for (const ch of chunks) {
    const web = ch.web;
    if (!web?.uri) continue;
    const domain = normalizeDomain(web.domain ?? web.title ?? "") ?? normalizeDomain(web.uri);
    citations.push({ url: web.uri, title: web.title ?? null, domain });
  }
  return { text: res.text ?? "", citations, latencyMs: Date.now() - t0 };
}

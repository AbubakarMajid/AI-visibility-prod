import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "@/lib/env";
import { withRetry } from "@/lib/llm";
import { normalizeDomain, type Citation } from "@/lib/pipeline/match";
import { answerInstructions } from "@/lib/prompts/answer";
import type { Location, RawAnswer } from "./types";

let client: GoogleGenAI | null = null;
/**
 * Vertex AI (Google Cloud credits) when GOOGLE_CLOUD_PROJECT is set, else the
 * AI Studio key. The service-account key is a base64 JSON in
 * GOOGLE_VERTEX_CREDENTIALS, so it works on Vercel without a key file.
 */
function gemini() {
  if (client) return client;
  const project = env("GOOGLE_CLOUD_PROJECT");
  if (project) {
    const raw = env("GOOGLE_VERTEX_CREDENTIALS");
    const credentials = raw ? JSON.parse(Buffer.from(raw, "base64").toString("utf8")) : undefined;
    client = new GoogleGenAI({ vertexai: true, project, location: env("GOOGLE_CLOUD_LOCATION"), googleAuthOptions: credentials ? { credentials } : undefined });
  } else {
    client = new GoogleGenAI({ apiKey: env("GEMINI_API_KEY") });
  }
  return client;
}

/**
 * Gemini with Google Search grounding, with the same consumer-style instructions.
 * Grounding chunk URIs are redirect links, so the chunk title (usually the
 * source domain) is kept as `domain` for grouping and matching.
 */
export async function ask(question: string, loc: Location, signal?: AbortSignal): Promise<RawAnswer> {
  const t0 = Date.now();
  const res = await withRetry("answer_gemini", () => gemini().models.generateContent({
    model: env("GEMINI_MODEL"),
    contents: question,
    config: {
      systemInstruction: answerInstructions({ place: [loc.city, loc.region].filter(Boolean).join(", ") || null }),
      tools: [{ googleSearch: {} }],
      abortSignal: signal,
    },
  }), { attempts: 2, signal });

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

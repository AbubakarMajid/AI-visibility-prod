import "server-only";
import { env } from "@/lib/env";
import { openai, withRetry } from "@/lib/llm";
import { normalizeDomain, type Citation } from "@/lib/pipeline/match";
import { isCountryOnly } from "@/lib/pipeline/location";
import { answerInstructions } from "@/lib/prompts/answer";
import type { Location, RawAnswer } from "./types";

/** ChatGPT through the Responses API with live web search. */
export async function ask(question: string, loc: Location, signal?: AbortSignal): Promise<RawAnswer> {
  const t0 = Date.now();
  const country = loc.country && /^[A-Z]{2}$/i.test(loc.country) ? loc.country.toUpperCase() : undefined;
  const res = await withRetry("answer_chatgpt", () => openai().responses.create(
    {
      model: env("OPENAI_ANSWER_MODEL"),
      reasoning: { effort: "none" },
      instructions: answerInstructions({ place: [loc.city, loc.region].filter(Boolean).join(", ") || null }),
      input: question,
      tools: [
        loc.city
          ? { type: "web_search", search_context_size: "low", user_location: { type: "approximate", city: isCountryOnly(loc) ? undefined : loc.city, region: loc.region ?? undefined, country } }
          : { type: "web_search", search_context_size: "low" }, // no location: answer like a user anywhere
      ],
      tool_choice: "required", // the app searches for "which/best" questions; without this the API often answers from memory
      max_tool_calls: 2,
      prompt_cache_key: "shortlisted:answer",
    },
    { signal },
  ), { attempts: 2, signal });

  const citations: Citation[] = [];
  for (const item of res.output) {
    if (item.type !== "message") continue;
    for (const part of item.content) {
      if (part.type !== "output_text") continue;
      for (const ann of part.annotations) {
        if (ann.type === "url_citation") {
          citations.push({ url: ann.url, title: ann.title, domain: normalizeDomain(ann.url) });
        }
      }
    }
  }
  return { text: res.output_text ?? "", citations: dedupe(citations), latencyMs: Date.now() - t0 };
}

function dedupe(cs: Citation[]): Citation[] {
  const seen = new Set<string>();
  return cs.filter((c) => (seen.has(c.url) ? false : (seen.add(c.url), true)));
}

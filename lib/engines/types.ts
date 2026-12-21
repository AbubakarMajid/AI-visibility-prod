import type { Citation } from "@/lib/pipeline/match";

export type Engine = "chatgpt" | "gemini";
export const ENGINES: Engine[] = ["chatgpt", "gemini"];

export type Location = { city: string; region?: string | null; country?: string | null };

export type RawAnswer = {
  text: string;
  citations: Citation[];
  latencyMs: number;
};

export const ENGINE_LABEL: Record<Engine, string> = { chatgpt: "ChatGPT", gemini: "Gemini" };

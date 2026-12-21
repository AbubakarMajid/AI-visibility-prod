import "server-only";
import { env } from "@/lib/env";
import { ask as askOpenAI } from "./openai";
import { ask as askGemini } from "./gemini";
import { ENGINES, type Engine, type Location, type RawAnswer } from "./types";

export function askEngine(engine: Engine, question: string, loc: Location, signal?: AbortSignal): Promise<RawAnswer> {
  return engine === "chatgpt" ? askOpenAI(question, loc, signal) : askGemini(question, loc, signal);
}

/**
 * Engines new scans ask, from ENABLED_ENGINES (e.g. "chatgpt" while the Gemini
 * key has no billing). Old scans keep whatever rows they were created with;
 * the UI shows an engine with no rows as "not connected".
 */
export function activeEngines(): Engine[] {
  const want = env("ENABLED_ENGINES").split(",").map((s) => s.trim().toLowerCase());
  const on = ENGINES.filter((e) => want.includes(e));
  return on.length ? on : ENGINES;
}

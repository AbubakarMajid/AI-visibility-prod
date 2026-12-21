import "server-only";
import { ask as askOpenAI } from "./openai";
import { ask as askGemini } from "./gemini";
import type { Engine, Location, RawAnswer } from "./types";

export function askEngine(engine: Engine, question: string, loc: Location, signal?: AbortSignal): Promise<RawAnswer> {
  return engine === "chatgpt" ? askOpenAI(question, loc, signal) : askGemini(question, loc, signal);
}

import "server-only";
import { activeEngines } from "@/lib/engines";

/** Display names of the assistants actually asked, from ENABLED_ENGINES. */
const NAME = { chatgpt: "ChatGPT", gemini: "Gemini" } as const;

export function liveEngines(): string[] {
  return activeEngines().map((e) => NAME[e]);
}

/** "ChatGPT", or "ChatGPT and Gemini". */
export function engineList(): string {
  const n = liveEngines();
  return n.length < 2 ? n[0] : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`;
}

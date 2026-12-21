import "server-only";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { env } from "@/lib/env";

let client: OpenAI | null = null;
export function openai(): OpenAI {
  if (!client) client = new OpenAI({ apiKey: env("OPENAI_API_KEY"), maxRetries: 0 });
  return client;
}

/**
 * One small-model call with a strict JSON schema. Output is validated with zod
 * (by the SDK) and never rendered as HTML or executed.
 * Use `.nullable()` instead of `.optional()` in schemas: strict mode needs every key.
 */
export async function structured<S extends z.ZodType>(opts: {
  schema: S;
  name: string;
  system: string;
  input: string;
  timeoutMs?: number;
}): Promise<z.infer<S>> {
  const res = await openai().responses.parse(
    {
      model: env("OPENAI_EXTRACT_MODEL"),
      instructions: opts.system,
      input: opts.input,
      text: { format: zodTextFormat(opts.schema, opts.name) },
    },
    { timeout: opts.timeoutMs ?? 30_000 },
  );
  if (res.output_parsed == null) throw new Error(`No structured output for ${opts.name}`);
  return res.output_parsed as z.infer<S>;
}

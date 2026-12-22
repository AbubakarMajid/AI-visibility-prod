import "server-only";
import { createHash } from "node:crypto";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { env } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";

let client: OpenAI | null = null;
/** Retries are done by `withRetry` below, so every provider behaves the same. */
export function openai(): OpenAI {
  if (!client) client = new OpenAI({ apiKey: env("OPENAI_API_KEY"), maxRetries: 0 });
  return client;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type LlmErrorKind =
  | "rate_limited" // 429: too many requests or out of quota
  | "unavailable" // 5xx, overloaded, network failure
  | "timeout" // our time limit ran out
  | "refused" // the model declined to produce the output
  | "bad_output" // empty or unparseable output
  | "bad_request"; // 4xx from our side: wrong model name, bad key, invalid input

/** One error type for every AI provider, so callers can decide what to tell the user. */
export class LlmError extends Error {
  constructor(
    readonly kind: LlmErrorKind,
    readonly step: string,
    message: string,
    readonly status?: number,
  ) {
    super(`${step}: ${message}`);
    this.name = "LlmError";
  }
  /** Temporary problems: worth another try now or later. */
  get transient() {
    return this.kind === "rate_limited" || this.kind === "unavailable" || this.kind === "timeout";
  }
}

function statusOf(e: unknown): number | undefined {
  const s = (e as { status?: unknown; code?: unknown })?.status ?? (e as { code?: unknown })?.code;
  return typeof s === "number" ? s : undefined;
}

/** Map any provider error (OpenAI, Gemini, fetch) to an LlmError. */
export function toLlmError(e: unknown, step: string): LlmError {
  if (e instanceof LlmError) return e;
  const message = e instanceof Error ? e.message : String(e);
  const name = e instanceof Error ? e.name : "";
  if (name === "AbortError" || name === "TimeoutError" || e instanceof OpenAI.APIConnectionTimeoutError || /timed? ?out/i.test(message)) {
    return new LlmError("timeout", step, message);
  }
  if (e instanceof OpenAI.APIConnectionError || /fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up/i.test(message)) {
    return new LlmError("unavailable", step, message);
  }
  const status = statusOf(e);
  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota/i.test(message)) return new LlmError("rate_limited", step, message, status);
  if ((status && status >= 500) || status === 408 || status === 409 || /UNAVAILABLE|overloaded|high demand/i.test(message)) {
    return new LlmError("unavailable", step, message, status);
  }
  if (status && status >= 400) return new LlmError("bad_request", step, message, status);
  return new LlmError("unavailable", step, message, status);
}

// ---------------------------------------------------------------------------
// Retry
// ---------------------------------------------------------------------------

const MAX_WAIT_MS = 20_000;

/** The provider's own "try again after" hint, in ms, if it sent one. */
function retryAfterMs(e: unknown): number | null {
  const h = (e as { headers?: Headers | Record<string, string> })?.headers;
  const get = (k: string) => (h instanceof Headers ? h.get(k) : (h as Record<string, string> | undefined)?.[k]) ?? null;
  const ms = Number(get("retry-after-ms"));
  if (ms > 0) return ms;
  const s = get("retry-after");
  if (!s) return null;
  const secs = Number(s);
  if (secs > 0) return secs * 1000;
  const at = Date.parse(s);
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now());
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), reject(signal.reason)), { once: true });
  });
}

/**
 * Run an AI call, retrying temporary failures (429, 5xx, network, overload)
 * with exponential backoff and jitter, honouring the provider's retry-after.
 * Never retries refusals or 4xx errors, which would fail the same way again.
 * Stops early when `signal` aborts. Throws an LlmError.
 */
export async function withRetry<T>(step: string, fn: () => Promise<T>, opts: { attempts?: number; signal?: AbortSignal } = {}): Promise<T> {
  const attempts = opts.attempts ?? 3;
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (raw) {
      const err = toLlmError(raw, step);
      if (opts.signal?.aborted) throw new LlmError("timeout", step, "time limit reached");
      if (!err.transient || err.kind === "timeout" || i >= attempts) throw err;
      const wait = Math.min(MAX_WAIT_MS, retryAfterMs(raw) ?? 1000 * 2 ** (i - 1) * (0.75 + Math.random() * 0.5));
      console.warn(`[llm] ${step}: ${err.kind}${err.status ? ` (${err.status})` : ""}, retry ${i}/${attempts - 1} in ${Math.round(wait)}ms`);
      try {
        await sleep(wait, opts.signal);
      } catch {
        throw err;
      }
    }
  }
}

/** Throw a "refused" error if an OpenAI response is a refusal instead of output. */
export function assertNotRefused(res: OpenAI.Responses.Response, step: string) {
  for (const item of res.output) {
    if (item.type !== "message") continue;
    for (const part of item.content) {
      if (part.type === "refusal") throw new LlmError("refused", step, part.refusal.slice(0, 300));
    }
  }
}

// ---------------------------------------------------------------------------
// Cache of repeatable results
// ---------------------------------------------------------------------------

function cacheKey(parts: unknown): string {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

async function cacheGet(key: string): Promise<unknown | undefined> {
  try {
    const { data } = await supabaseAdmin().from("llm_cache").select("output").eq("key", key).gt("expires_at", new Date().toISOString()).maybeSingle();
    return data ? data.output : undefined;
  } catch {
    return undefined; // the cache is an optimisation; never fail the call over it
  }
}

async function cacheSet(key: string, name: string, model: string, output: unknown, ttlDays: number) {
  try {
    await supabaseAdmin()
      .from("llm_cache")
      .upsert({ key, name, model, output, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + ttlDays * 86_400_000).toISOString() });
  } catch (e) {
    console.warn("[llm] cache write failed", name, e);
  }
}

// ---------------------------------------------------------------------------
// Structured calls
// ---------------------------------------------------------------------------

/**
 * One small-model call with a strict JSON schema. Output is validated with zod
 * (by the SDK) and never rendered as HTML or executed.
 * Use `.nullable()` instead of `.optional()` in schemas: strict mode needs every key.
 *
 * - `repeatable`: temperature 0, for classification and extraction, so the
 *   same input gives the same result.
 * - `cacheDays`: reuse the result of an identical earlier call (same model,
 *   prompt, schema and input) for this many days.
 */
export async function structured<S extends z.ZodType>(opts: {
  schema: S;
  name: string;
  system: string;
  input: string;
  model?: string;
  timeoutMs?: number;
  repeatable?: boolean;
  cacheDays?: number;
}): Promise<z.infer<S>> {
  const model = opts.model ?? env("OPENAI_EXTRACT_MODEL");
  const format = zodTextFormat(opts.schema, opts.name);
  const key = opts.cacheDays && env("LLM_CACHE") === "on" ? cacheKey({ model, name: opts.name, system: opts.system, schema: format.schema, input: opts.input, t: opts.repeatable ? 0 : null }) : null;

  if (key) {
    const hit = await cacheGet(key);
    if (hit !== undefined) {
      const parsed = opts.schema.safeParse(hit);
      if (parsed.success) return parsed.data as z.infer<S>;
    }
  }

  const timeout = opts.timeoutMs ?? 30_000;
  const signal = AbortSignal.timeout(timeout * 2); // whole budget, retries included
  const out = await withRetry(
    opts.name,
    async () => {
      const res = await openai().responses.parse(
        {
          model,
          reasoning: { effort: "none" },
          ...(opts.repeatable ? { temperature: 0 } : {}),
          instructions: opts.system,
          input: opts.input,
          text: { format },
          prompt_cache_key: `shortlisted:${opts.name}`,
        },
        { timeout, signal },
      );
      assertNotRefused(res, opts.name);
      if (res.output_parsed == null) throw new LlmError("bad_output", opts.name, "no structured output");
      return res.output_parsed as z.infer<S>;
    },
    { signal },
  );

  if (key) await cacheSet(key, opts.name, model, out, opts.cacheDays!);
  return out;
}

/** Delete expired cache rows. Run by the daily cron. */
export async function pruneLlmCache() {
  const { count } = await supabaseAdmin().from("llm_cache").delete({ count: "exact" }).lt("expires_at", new Date().toISOString());
  return count ?? 0;
}

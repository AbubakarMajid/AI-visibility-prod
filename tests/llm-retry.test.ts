import { describe, expect, it, vi } from "vitest";
import OpenAI from "openai";
import { LlmError, toLlmError, withRetry } from "@/lib/llm";

vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => ({}) }));

function apiError(status: number, headers: Record<string, string> = {}) {
  return OpenAI.APIError.generate(status, { error: { message: `status ${status}` } }, `status ${status}`, new Headers(headers));
}

describe("toLlmError", () => {
  it("sorts provider errors into kinds", () => {
    expect(toLlmError(apiError(429), "s").kind).toBe("rate_limited");
    expect(toLlmError(apiError(503), "s").kind).toBe("unavailable");
    expect(toLlmError(apiError(400), "s").kind).toBe("bad_request");
    expect(toLlmError(apiError(401), "s").kind).toBe("bad_request");
    expect(toLlmError(new Error("This model is currently experiencing high demand"), "s").kind).toBe("unavailable");
    expect(toLlmError(new Error("RESOURCE_EXHAUSTED: quota"), "s").kind).toBe("rate_limited");
    expect(toLlmError(Object.assign(new Error("aborted"), { name: "TimeoutError" }), "s").kind).toBe("timeout");
    expect(toLlmError(new TypeError("fetch failed"), "s").kind).toBe("unavailable");
  });

  it("marks only temporary problems as transient", () => {
    expect(new LlmError("rate_limited", "s", "x").transient).toBe(true);
    expect(new LlmError("refused", "s", "x").transient).toBe(false);
    expect(new LlmError("bad_request", "s", "x").transient).toBe(false);
  });
});

describe("withRetry", () => {
  it("retries a temporary error, honouring retry-after-ms", async () => {
    const fn = vi.fn().mockRejectedValueOnce(apiError(429, { "retry-after-ms": "5" })).mockResolvedValueOnce("ok");
    await expect(withRetry("s", fn)).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("never retries a request error or a refusal", async () => {
    const bad = vi.fn().mockRejectedValue(apiError(400));
    await expect(withRetry("s", bad)).rejects.toMatchObject({ kind: "bad_request" });
    expect(bad).toHaveBeenCalledTimes(1);

    const refused = vi.fn().mockRejectedValue(new LlmError("refused", "s", "no"));
    await expect(withRetry("s", refused)).rejects.toMatchObject({ kind: "refused" });
    expect(refused).toHaveBeenCalledTimes(1);
  });

  it("gives up after the attempt limit", async () => {
    const fn = vi.fn().mockRejectedValue(apiError(500, { "retry-after-ms": "1" }));
    await expect(withRetry("s", fn, { attempts: 3 })).rejects.toBeInstanceOf(LlmError);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("stops waiting when the caller's time runs out", async () => {
    const ctl = new AbortController();
    const fn = vi.fn().mockRejectedValue(apiError(503, { "retry-after-ms": "10000" }));
    setTimeout(() => ctl.abort(), 20);
    const t0 = Date.now();
    await expect(withRetry("s", fn, { signal: ctl.signal })).rejects.toBeInstanceOf(LlmError);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

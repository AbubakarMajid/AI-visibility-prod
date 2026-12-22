import "server-only";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import type { z } from "zod";
import { LlmError } from "@/lib/llm";
import { getUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const ANON_COOKIE = "anon_token";

export function apiError(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
}

/**
 * The response for an unexpected error in a route. A temporary AI provider
 * problem (rate limit, outage, timeout) gets a 503 asking to retry shortly;
 * anything else is a 500 with `fallback` as the message.
 */
export function routeError(where: string, e: unknown, fallback: string) {
  if (e instanceof LlmError && e.transient) {
    console.warn(`${where}: AI provider busy`, e.message);
    return apiError(503, "ai_busy", "The AI service is busy right now. Please try again in a minute.");
  }
  console.error(`${where} failed`, e);
  return apiError(500, "server_error", fallback);
}

export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<{ ok: true; data: z.infer<S> } | { ok: false; res: Response }> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return { ok: false, res: apiError(400, "bad_json", "Request body must be JSON") };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    return { ok: false, res: apiError(400, "invalid_body", parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")) };
  }
  return { ok: true, data: parsed.data };
}

/** Read the anon cookie, creating it (httpOnly) if missing. */
export async function ensureAnonToken(): Promise<string> {
  const store = await cookies();
  const existing = store.get(ANON_COOKIE)?.value;
  if (existing && /^[a-f0-9]{48}$/.test(existing)) return existing;
  const token = randomBytes(24).toString("hex");
  store.set(ANON_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 90 });
  return token;
}

export async function readAnonToken(): Promise<string | null> {
  return (await cookies()).get(ANON_COOKIE)?.value ?? null;
}

export type ScanAccess = {
  scan: { id: string; business_id: string; kind: "free" | "full"; status: string; score: number | null; mentions: number | null; links: number | null; answered: number | null };
  business: { id: string; owner_id: string | null; anon_token: string | null };
  userId: string | null;
  userEmail: string | null;
};

/** Owner (signed in) or the anon cookie that created it. Returns null if neither. One query for scan + business. */
export async function checkScanAccess(scanId: string): Promise<ScanAccess | null> {
  if (!/^[0-9a-f-]{36}$/i.test(scanId)) return null;
  const [row, user, anon] = await Promise.all([
    supabaseAdmin()
      .from("scans")
      .select("id, business_id, kind, status, score, mentions, links, answered, businesses!inner(id, owner_id, anon_token)")
      .eq("id", scanId)
      .maybeSingle(),
    getUser(),
    readAnonToken(),
  ]);
  if (!row.data) return null;
  const { businesses, ...scan } = row.data as typeof row.data & { businesses: ScanAccess["business"] | ScanAccess["business"][] };
  const business = Array.isArray(businesses) ? businesses[0] : businesses;
  if (!business) return null;
  const ownerOk = !!user && business.owner_id === user.id;
  const anonOk = !!anon && !!business.anon_token && business.anon_token === anon && (!business.owner_id || business.owner_id === user?.id);
  if (!ownerOk && !anonOk) return null;
  return { scan: scan as ScanAccess["scan"], business, userId: user?.id ?? null, userEmail: user?.email ?? null };
}

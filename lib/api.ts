import "server-only";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import type { z } from "zod";
import { getUser } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const ANON_COOKIE = "anon_token";

export function apiError(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } }, { status });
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
  scan: { id: string; business_id: string; kind: "free" | "full"; status: string };
  business: { id: string; owner_id: string | null; anon_token: string | null };
  userId: string | null;
  userEmail: string | null;
};

/** Owner (signed in) or the anon cookie that created it. Returns null if neither. */
export async function checkScanAccess(scanId: string): Promise<ScanAccess | null> {
  if (!/^[0-9a-f-]{36}$/i.test(scanId)) return null;
  const db = supabaseAdmin();
  const scan = await db.from("scans").select("id, business_id, kind, status").eq("id", scanId).maybeSingle();
  if (!scan.data) return null;
  const biz = await db.from("businesses").select("id, owner_id, anon_token").eq("id", scan.data.business_id).single();
  if (!biz.data) return null;
  const [user, anon] = await Promise.all([getUser(), readAnonToken()]);
  const ownerOk = !!user && biz.data.owner_id === user.id;
  const anonOk = !!anon && !!biz.data.anon_token && biz.data.anon_token === anon && (!biz.data.owner_id || biz.data.owner_id === user?.id);
  if (!ownerOk && !anonOk) return null;
  return { scan: scan.data, business: biz.data, userId: user?.id ?? null, userEmail: user?.email ?? null };
}

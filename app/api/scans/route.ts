import { z } from "zod";
import { apiError, ensureAnonToken, parseBody, routeError } from "@/lib/api";
import { CATEGORY_KEYS } from "@/lib/pipeline/categories";
import { startFreeScan } from "@/lib/pipeline/start-free-scan";
import { accessPlanFor } from "@/lib/request-cache";
import { clientIp } from "@/lib/rate-limit";
import { isAdmin } from "@/lib/env";
import { getUser } from "@/lib/supabase/server";

export const maxDuration = 60;

const Body = z.object({
  website: z.string().trim().max(300).nullable().optional(),
  city: z.string().trim().max(120).nullable().optional(), // blank = no location
  manual: z.object({ name: z.string().trim().min(2).max(120), category: z.enum(CATEGORY_KEYS) }).nullable().optional(),
});

/** Start a free check: limits, 24 h cache, resolve the business, create scan + answer rows. */
export async function POST(req: Request) {
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const [anonToken, user] = await Promise.all([ensureAnonToken(), getUser()]);
  try {
    const r = await startFreeScan(
      { website: body.data.website || null, city: body.data.city || null, manual: body.data.manual ?? null },
      { ip: clientIp(req.headers), anonToken, userId: user?.id ?? null, admin: isAdmin(user?.email), paid: user ? (await accessPlanFor(user.id, user.email ?? null)).plan !== "free" : false },
    );
    if (!r.ok) return apiError(r.status, r.code, r.message);
    return Response.json({ scanId: r.scanId, cached: r.cached, business: r.business });
  } catch (e) {
    return routeError("POST /api/scans", e, "Something went wrong starting your check. Please try again.");
  }
}

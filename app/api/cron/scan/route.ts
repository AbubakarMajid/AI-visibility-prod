import { after } from "next/server";
import { z } from "zod";
import { parseBody } from "@/lib/api";
import { runWorker } from "@/lib/cron";
import { env } from "@/lib/env";

/** A worker gets the whole function lifetime: it runs scans back to back, then hands off. */
export const maxDuration = 300;

const Body = z.object({ worker: z.number().int().min(0).max(50), hop: z.number().int().min(0).max(100) });

/**
 * Scan worker, started by the daily cron (and by itself, to carry on). Answers
 * at once and does the work after the response, so the caller never waits.
 */
export async function POST(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${env("CRON_SECRET")}`) {
    return Response.json({ error: { code: "unauthorized", message: "Bad cron secret" } }, { status: 401 });
  }
  const body = await parseBody(req, Body);
  if (!body.ok) return body.res;
  const origin = env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "") || new URL(req.url).origin;
  after(async () => {
    const r = await runWorker(origin, body.data.worker, body.data.hop).catch((e) => (console.error("worker crashed", body.data, e), null));
    if (r) console.log("[worker]", JSON.stringify(r));
  });
  return Response.json({ accepted: true }, { status: 202 });
}

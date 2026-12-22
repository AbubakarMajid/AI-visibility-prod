import { env } from "@/lib/env";
import { runWeekly } from "@/lib/cron";

export const maxDuration = 300;

/**
 * Vercel Cron, daily at 03:00 UTC. Queues re-scans for businesses whose week
 * is up and starts the scan workers (/api/cron/scan), which do the scanning.
 */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${env("CRON_SECRET")}`) {
    return Response.json({ error: { code: "unauthorized", message: "Bad cron secret" } }, { status: 401 });
  }
  return Response.json(await runWeekly(workerOrigin(req), 240_000));
}

/** The production address: deployment-specific URLs can sit behind Vercel's login. */
function workerOrigin(req: Request): string {
  return env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "") || new URL(req.url).origin;
}

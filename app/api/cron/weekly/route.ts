import { env } from "@/lib/env";
import { runWeekly } from "@/lib/cron";

export const maxDuration = 300;

/** Vercel Cron, daily at 03:00 UTC. Re-scans only businesses whose week is up. */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${env("CRON_SECRET")}`) {
    return Response.json({ error: { code: "unauthorized", message: "Bad cron secret" } }, { status: 401 });
  }
  return Response.json(await runWeekly(240_000));
}

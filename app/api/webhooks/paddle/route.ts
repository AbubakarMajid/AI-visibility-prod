import { after } from "next/server";
import { env } from "@/lib/env";
import { paddle, priceMap } from "@/lib/paddle";
import { supabaseWebhookStore } from "@/lib/paddle-store";
import { handlePaddleWebhook } from "@/lib/paddle-webhook";
import { runPendingAnswers } from "@/lib/pipeline/run-answers";

export const maxDuration = 120;

/** Verify, dedupe, upsert subscription. The only place plan access changes. */
export async function POST(req: Request) {
  const raw = await req.text(); // raw body: the signature covers exact bytes
  const store = supabaseWebhookStore();
  const result = await handlePaddleWebhook({
    raw,
    signature: req.headers.get("paddle-signature"),
    verify: (body, sig) => paddle().webhooks.isSignatureValid(body, env("PADDLE_WEBHOOK_SECRET"), sig),
    store,
    prices: priceMap(),
  });

  // Start the paid full scan server-side, after acknowledging Paddle.
  // The report page also drives it; whichever runs first claims the answers.
  for (const scanId of store.startedScans) {
    after(() => runPendingAnswers(scanId, 60_000, 110_000).catch((e) => console.error("post-webhook scan", scanId, e)));
  }
  return Response.json(result.body, { status: result.status });
}

import { z } from "zod";
import type { PriceInfo } from "./paddle";

/**
 * Paddle webhook handling, written against a small store interface so the
 * whole path (verify -> dedupe -> apply) can be tested with a replayed event.
 * The webhook is the only thing that changes what a user can access.
 */

const CustomData = z
  .object({ user_id: z.string().uuid().optional(), business_id: z.string().uuid().optional().nullable(), scan_id: z.string().uuid().optional().nullable() })
  .passthrough()
  .nullable()
  .optional();

const SubscriptionData = z.object({
  id: z.string(),
  status: z.string(),
  customer_id: z.string(),
  items: z.array(z.object({ price: z.object({ id: z.string() }) })).min(1),
  billing_cycle: z.object({ interval: z.string() }).optional(),
  current_billing_period: z.object({ ends_at: z.string() }).nullable().optional(),
  scheduled_change: z.object({ action: z.string(), effective_at: z.string() }).nullable().optional(),
  custom_data: CustomData,
});

const TransactionData = z.object({
  id: z.string(),
  subscription_id: z.string().nullable().optional(),
  customer_id: z.string().nullable().optional(),
  status: z.string().optional(),
});

const Envelope = z.object({
  event_id: z.string(),
  event_type: z.string(),
  occurred_at: z.string().optional(),
  data: z.unknown(),
});

export type SubscriptionUpsert = {
  user_id: string;
  paddle_subscription_id: string;
  paddle_customer_id: string;
  plan: "pro" | "agency";
  interval: "month" | "year" | null;
  status: string;
  current_period_end: string | null;
  scheduled_cancel_at: string | null;
};

export interface WebhookStore {
  /** Insert into paddle_events; false if the event id was already there. */
  recordEvent(eventId: string, type: string, payload: unknown): Promise<boolean>;
  findSubscriptionUser(paddleSubscriptionId: string): Promise<string | null>;
  upsertSubscription(row: SubscriptionUpsert): Promise<void>;
  /** Track the business, set next_scan_at = now + 7d, queue a full scan (idempotent). */
  activate(userId: string, businessId: string | null): Promise<void>;
  /** Re-apply plan limits after a plan change: pause all if over the limit, resume if under. */
  applyPlanLimit(userId: string): Promise<void>;
  /** Report locks, history stays, tracking turns off. */
  deactivate(userId: string): Promise<void>;
  markPaymentFailed(paddleSubscriptionId: string): Promise<void>;
}

export type WebhookResult = { status: number; body: Record<string, unknown> };

export async function handlePaddleWebhook(opts: {
  raw: string;
  signature: string | null;
  verify: (raw: string, signature: string) => Promise<boolean>;
  store: WebhookStore;
  prices: Record<string, PriceInfo>;
}): Promise<WebhookResult> {
  const { raw, signature, store, prices } = opts;

  // 1. Verify the signature on the raw body.
  let valid = false;
  try {
    valid = !!signature && (await opts.verify(raw, signature));
  } catch {
    valid = false;
  }
  if (!valid) return { status: 401, body: { error: { code: "bad_signature", message: "Invalid signature" } } };

  const env = Envelope.safeParse(safeJson(raw));
  if (!env.success) return { status: 200, body: { ignored: "unparseable" } };
  const { event_id, event_type, data } = env.data;

  // 2. Dedupe: replays are acknowledged and do nothing.
  const fresh = await store.recordEvent(event_id, event_type, env.data);
  if (!fresh) return { status: 200, body: { duplicate: true } };

  // 3. Apply. Always 200 after a valid signature so Paddle doesn't retry forever.
  try {
    if (event_type.startsWith("subscription.")) {
      await applySubscription(event_type, data, store, prices);
    } else if (event_type === "transaction.payment_failed" || event_type === "transaction.past_due") {
      const t = TransactionData.safeParse(data);
      if (t.success && t.data.subscription_id) await store.markPaymentFailed(t.data.subscription_id);
    }
  } catch (e) {
    console.error("paddle webhook apply failed", event_id, event_type, e);
    return { status: 200, body: { applied: false } };
  }
  return { status: 200, body: { applied: true } };
}

async function applySubscription(type: string, data: unknown, store: WebhookStore, prices: Record<string, PriceInfo>) {
  const parsed = SubscriptionData.safeParse(data);
  if (!parsed.success) return;
  const s = parsed.data;

  const userId = s.custom_data?.user_id ?? (await store.findSubscriptionUser(s.id));
  if (!userId) return; // not created through our checkout

  const price = s.items.map((i) => prices[i.price.id]).find(Boolean);
  if (!price) return; // a price we don't sell

  const interval = s.billing_cycle?.interval === "year" ? "year" : s.billing_cycle?.interval === "month" ? "month" : price.interval;
  await store.upsertSubscription({
    user_id: userId,
    paddle_subscription_id: s.id,
    paddle_customer_id: s.customer_id,
    plan: price.plan,
    interval,
    status: s.status,
    current_period_end: s.current_billing_period?.ends_at ?? null,
    scheduled_cancel_at: s.scheduled_change?.action === "cancel" ? s.scheduled_change.effective_at : null,
  });

  const live = ["active", "trialing", "past_due"].includes(s.status);
  if ((type === "subscription.created" || type === "subscription.activated") && live) {
    await store.activate(userId, s.custom_data?.business_id ?? null);
    await store.applyPlanLimit(userId);
  } else if (type === "subscription.canceled" || s.status === "canceled" || s.status === "paused") {
    await store.deactivate(userId);
  } else if (type === "subscription.past_due") {
    await store.markPaymentFailed(s.id);
  } else if (type === "subscription.updated" || type === "subscription.resumed") {
    await store.applyPlanLimit(userId);
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

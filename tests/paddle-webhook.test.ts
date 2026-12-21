import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { Paddle } from "@paddle/paddle-node-sdk";
import { handlePaddleWebhook, type SubscriptionUpsert, type WebhookStore } from "@/lib/paddle-webhook";

const SECRET = "pdl_ntfset_test_secret";
const USER = "11111111-1111-4111-8111-111111111111";
const BIZ = "22222222-2222-4222-8222-222222222222";
const prices = {
  pri_pro_m: { plan: "pro", interval: "month" },
  pri_pro_y: { plan: "pro", interval: "year" },
  pri_agency_m: { plan: "agency", interval: "month" },
} as const;

// The real SDK verifier, as the route uses it.
const sdk = new Paddle("test_key");
const verify = (raw: string, sig: string) => sdk.webhooks.isSignatureValid(raw, SECRET, sig);

function sign(raw: string, secret = SECRET, ts = Math.floor(Date.now() / 1000)) {
  const h1 = createHmac("sha256", secret).update(`${ts}:${raw}`).digest("hex");
  return `ts=${ts};h1=${h1}`;
}

function memoryStore() {
  const events = new Map<string, unknown>();
  const subs = new Map<string, SubscriptionUpsert>();
  const calls: string[] = [];
  const store: WebhookStore = {
    async recordEvent(id, _t, payload) {
      if (events.has(id)) return false;
      events.set(id, payload);
      return true;
    },
    async findSubscriptionUser(id) {
      return subs.get(id)?.user_id ?? null;
    },
    async upsertSubscription(row) {
      subs.set(row.paddle_subscription_id, row);
    },
    async activate(u, b) {
      calls.push(`activate:${u}:${b}`);
    },
    async applyPlanLimit(u) {
      calls.push(`limit:${u}`);
    },
    async deactivate(u) {
      calls.push(`deactivate:${u}`);
    },
    async markPaymentFailed(s) {
      calls.push(`failed:${s}`);
    },
  };
  return { store, events, subs, calls };
}

// Shape of a real Paddle sandbox subscription.created notification (trimmed).
const created = {
  event_id: "evt_01jx0000000000000000000001",
  event_type: "subscription.created",
  occurred_at: "2026-12-21T10:00:00.000Z",
  notification_id: "ntf_01jx",
  data: {
    id: "sub_01jx",
    status: "active",
    customer_id: "ctm_01jx",
    currency_code: "USD",
    items: [{ status: "active", quantity: 1, price: { id: "pri_pro_m", product_id: "pro_01" } }],
    billing_cycle: { interval: "month", frequency: 1 },
    current_billing_period: { starts_at: "2026-12-21T10:00:00Z", ends_at: "2027-01-21T10:00:00Z" },
    scheduled_change: null,
    custom_data: { user_id: USER, business_id: BIZ, scan_id: null },
  },
};

describe("paddle webhook", () => {
  let m: ReturnType<typeof memoryStore>;
  beforeEach(() => {
    m = memoryStore();
  });
  const run = (body: object, sig?: string | null) => {
    const raw = JSON.stringify(body);
    return handlePaddleWebhook({ raw, signature: sig === undefined ? sign(raw) : sig, verify, store: m.store, prices });
  };

  it("rejects a bad or missing signature with 401 and changes nothing", async () => {
    expect((await run(created, sign(JSON.stringify(created), "wrong_secret"))).status).toBe(401);
    expect((await run(created, null)).status).toBe(401);
    const stale = sign(JSON.stringify(created), SECRET, Math.floor(Date.now() / 1000) - 3600);
    expect((await run(created, stale)).status).toBe(401);
    expect(m.events.size).toBe(0);
    expect(m.calls).toEqual([]);
  });

  it("subscription.created upserts the plan and activates tracking", async () => {
    const r = await run(created);
    expect(r).toEqual({ status: 200, body: { applied: true } });
    expect(m.subs.get("sub_01jx")).toMatchObject({ user_id: USER, plan: "pro", interval: "month", status: "active", current_period_end: "2027-01-21T10:00:00Z" });
    expect(m.calls).toEqual([`activate:${USER}:${BIZ}`, `limit:${USER}`]);
  });

  it("a replayed event is acknowledged and does nothing", async () => {
    await run(created);
    const callsAfterFirst = [...m.calls];
    const r = await run(created); // same event_id, freshly signed, as Paddle retries do
    expect(r).toEqual({ status: 200, body: { duplicate: true } });
    expect(m.calls).toEqual(callsAfterFirst);
  });

  it("subscription.updated to Agency changes the plan and re-applies limits; user found without custom_data", async () => {
    await run(created);
    const updated = {
      ...created,
      event_id: "evt_2",
      event_type: "subscription.updated",
      data: { ...created.data, custom_data: null, items: [{ price: { id: "pri_agency_m" } }], scheduled_change: { action: "cancel", effective_at: "2027-01-21T10:00:00Z" } },
    };
    await run(updated);
    expect(m.subs.get("sub_01jx")).toMatchObject({ plan: "agency", scheduled_cancel_at: "2027-01-21T10:00:00Z" });
    expect(m.calls.at(-1)).toBe(`limit:${USER}`);
  });

  it("subscription.canceled deactivates", async () => {
    await run(created);
    await run({ ...created, event_id: "evt_3", event_type: "subscription.canceled", data: { ...created.data, status: "canceled" } });
    expect(m.subs.get("sub_01jx")?.status).toBe("canceled");
    expect(m.calls.at(-1)).toBe(`deactivate:${USER}`);
  });

  it("transaction.payment_failed flags the subscription", async () => {
    await run({ event_id: "evt_4", event_type: "transaction.payment_failed", data: { id: "txn_1", subscription_id: "sub_01jx", customer_id: "ctm_01jx" } });
    expect(m.calls).toEqual(["failed:sub_01jx"]);
  });

  it("ignores events it doesn't handle but still returns 200", async () => {
    const r = await run({ event_id: "evt_5", event_type: "customer.created", data: { id: "ctm_1" } });
    expect(r.status).toBe(200);
    expect(m.calls).toEqual([]);
  });

  it("ignores prices it doesn't sell", async () => {
    await run({ ...created, event_id: "evt_6", data: { ...created.data, items: [{ price: { id: "pri_other" } }] } });
    expect(m.subs.size).toBe(0);
  });
});

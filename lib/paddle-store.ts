import "server-only";
import { getUserPlan } from "@/lib/entitlements";
import type { WebhookStore } from "@/lib/paddle-webhook";
import { createScan, ScanInProgressError } from "@/lib/pipeline/create-scan";
import { supabaseAdmin } from "@/lib/supabase/admin";

const WEEK_MS = 7 * 24 * 3600 * 1000;

/** Supabase-backed store for the Paddle webhook. Collects scans it starts so the route can run them. */
export function supabaseWebhookStore(): WebhookStore & { startedScans: string[] } {
  const db = supabaseAdmin();
  const startedScans: string[] = [];

  return {
    startedScans,

    async recordEvent(eventId, type, payload) {
      const { data, error } = await db
        .from("paddle_events")
        .upsert({ event_id: eventId, type, payload }, { onConflict: "event_id", ignoreDuplicates: true })
        .select("event_id");
      if (error) throw error;
      return (data ?? []).length > 0;
    },

    async findSubscriptionUser(id) {
      const { data } = await db.from("subscriptions").select("user_id").eq("paddle_subscription_id", id).maybeSingle();
      return data?.user_id ?? null;
    },

    async upsertSubscription(row) {
      const { error } = await db
        .from("subscriptions")
        .upsert(
          { ...row, updated_at: new Date().toISOString(), ...(row.status === "active" ? { payment_failed_at: null } : {}) },
          { onConflict: "paddle_subscription_id" },
        );
      if (error) throw error;
    },

    async activate(userId, businessId) {
      // custom_data comes from the browser: only act on a business this user owns.
      let q = db.from("businesses").select("id, category, city, region, country, services, domain, custom_questions, owner_id").eq("owner_id", userId).eq("is_check", false);
      q = businessId ? q.eq("id", businessId) : q.order("created_at", { ascending: false }).limit(1);
      const { data: biz } = await q.maybeSingle();
      if (!biz) return;

      await db
        .from("businesses")
        .update({ tracked: true, tracking_paused: false, next_scan_at: new Date(Date.now() + WEEK_MS).toISOString() })
        .eq("id", biz.id);

      // Idempotent: created + activated both arrive; one full scan is enough.
      const recent = await db
        .from("scans")
        .select("id")
        .eq("business_id", biz.id)
        .eq("kind", "full")
        .gte("created_at", new Date(Date.now() - 3600_000).toISOString())
        .limit(1);
      if ((recent.data ?? []).length > 0) return;
      try {
        startedScans.push(await createScan(biz, "full"));
      } catch (e) {
        if (!(e instanceof ScanInProgressError)) throw e; // the other event already started it
      }
    },

    async applyPlanLimit(userId) {
      const plan = await getUserPlan(userId);
      const { data } = await db.from("businesses").select("id, tracking_paused").eq("owner_id", userId).eq("tracked", true);
      const tracked = data ?? [];
      const active = tracked.filter((b) => !b.tracking_paused);
      if (tracked.length <= plan.businessLimit) {
        // Under the limit (e.g. upgraded again): resume everything.
        if (tracked.some((b) => b.tracking_paused)) await db.from("businesses").update({ tracking_paused: false }).eq("owner_id", userId).eq("tracked", true);
      } else if (active.length > plan.businessLimit) {
        // Downgrade left too many: pause all; My businesses asks which to keep.
        await db.from("businesses").update({ tracking_paused: true }).eq("owner_id", userId).eq("tracked", true);
      }
    },

    async deactivate(userId) {
      await db.from("businesses").update({ tracked: false, next_scan_at: null }).eq("owner_id", userId);
    },

    async markPaymentFailed(subId) {
      await db.from("subscriptions").update({ payment_failed_at: new Date().toISOString() }).eq("paddle_subscription_id", subId);
    },
  };
}

import Link from "next/link";
import { AlertToggles, ChangePlanButton, PortalButton } from "@/components/billing-client";
import { listInvoices, type Invoice } from "@/lib/billing";
import { getUserPlan } from "@/lib/entitlements";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Billing · AI Visibility Report" };

const long = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "–");
const PRICE = { pro: { month: "$12 / month", year: "$120 / year" }, agency: { month: "$49 / month", year: "$49 / month" } } as const;

export default async function Billing() {
  const user = (await getUser())!;
  const db = supabaseAdmin();
  const [plan, sub, profile, biz] = await Promise.all([
    getUserPlan(user.id),
    db.from("subscriptions").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("profiles").select("alert_score_drop, alert_new_competitor, alert_weekly_summary").eq("id", user.id).maybeSingle(),
    db.from("businesses").select("name").eq("owner_id", user.id).eq("tracked", true),
  ]);
  const s = sub.data;
  let invoices: Invoice[] = [];
  let invoiceError = false;
  if (s?.paddle_customer_id) {
    try {
      invoices = await listInvoices(s.paddle_customer_id);
    } catch {
      invoiceError = true;
    }
  }
  const paid = plan.plan !== "free";
  const planName = paid ? (plan.plan === "agency" ? "Agency" : "Pro") : s?.status === "canceled" ? `${s.plan === "agency" ? "Agency" : "Pro"} (cancelled)` : "Free";
  const tracked = biz.data ?? [];

  return (
    <main className="mx-auto flex max-w-[1040px] flex-col gap-8 px-4 pb-20 pt-10 sm:px-8">
      <div>
        <h1 className="m-0 text-[36px] font-semibold tracking-[-.04em] sm:text-[44px]">Billing and account</h1>
        <p className="mt-2 text-sm text-muted">Signed in as {user.email}</p>
      </div>

      {s?.payment_failed_at && paid && (
        <div className="rounded-[18px] border-2 border-ink bg-white p-4 text-[15px]">
          <strong>× Your card was declined</strong>
          <p className="mb-3 mt-1 text-sm text-[#3A3F4B]">Your report stays open while Paddle retries. Update your card, or check with your bank that international online payments are turned on.</p>
          <PortalButton label="Update card ↗" />
        </div>
      )}
      {s?.scheduled_cancel_at && paid && (
        <div className="rounded-[18px] border border-rule bg-white p-4 text-[15px]">
          <strong>{planName} ends on {long(s.scheduled_cancel_at)}</strong>
          <p className="mb-3 mt-1 text-sm text-[#3A3F4B]">Everything works until then. After that, weekly scans stop and the report locks again. Your history is kept.</p>
          <PortalButton label={`Keep ${planName}`} primary={false} />
        </div>
      )}

      <section className="card grid overflow-hidden md:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-3 p-6 sm:p-7">
          <div className="eyebrow text-[11px]">Current plan</div>
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="text-[34px] font-semibold tracking-[-.04em]">{planName}</span>
            {paid && <span className="text-[16px]">{PRICE[plan.plan as "pro" | "agency"][plan.interval ?? "month"]}</span>}
            {paid && <span className="text-sm font-medium text-blue">✓ {plan.status === "past_due" ? "Payment retrying" : plan.status === "trialing" ? "Trial" : "Active"}</span>}
          </div>
          {paid ? (
            <>
              <p className="m-0 text-[14px]">{s?.scheduled_cancel_at ? "Ends" : "Renews"} on <strong>{long(s?.scheduled_cancel_at ?? s?.current_period_end ?? null)}</strong>.</p>
              <p className="m-0 text-[14px]">Businesses: <strong>{tracked.length} of {plan.businessLimit}</strong>{tracked.length > 0 && ` · ${tracked.map((b) => b.name).join(", ")}`}</p>
              <div className="mt-2 flex flex-wrap gap-2.5">
                <PortalButton />
                {plan.plan === "pro" && plan.interval === "month" && <ChangePlanButton to="pro_yearly" label="Switch to yearly · $120" />}
                {plan.plan === "pro" && <ChangePlanButton to="agency_monthly" label="Upgrade to Agency" />}
                {plan.plan === "agency" && <ChangePlanButton to="pro_monthly" label="Downgrade to Pro" />}
              </div>
              <p className="m-0 text-[12px] text-muted">Changes, card updates and cancellation open in Paddle’s secure customer portal.</p>
            </>
          ) : (
            <>
              <p className="m-0 text-[14px] text-muted">Free checks only. Pro adds the full report, the fix pack and a weekly re-check.</p>
              <div className="mt-2 flex flex-wrap gap-2.5">
                <Link href="/pricing" className="btn btn-sm btn-primary">See plans</Link>
                {s?.paddle_customer_id && <PortalButton label="Past invoices ↗" primary={false} />}
              </div>
            </>
          )}
        </div>
        <div className="border-t border-rule p-6 sm:p-7 md:border-l md:border-t-0">
          <div className="eyebrow mb-4 text-[11px]">Alerts</div>
          <AlertToggles initial={{ alert_score_drop: profile.data?.alert_score_drop ?? true, alert_new_competitor: profile.data?.alert_new_competitor ?? true, alert_weekly_summary: profile.data?.alert_weekly_summary ?? false }} />
        </div>
      </section>

      <section>
        <h2 className="mb-4 mt-0 text-[24px] font-semibold tracking-[-.03em]">Invoices</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-[14px]">
            <thead><tr className="eyebrow text-[11px]">{["Date", "Invoice", "Amount", "Status", ""].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
            <tbody>
              {invoices.map((i) => (
                <tr key={i.id} className="mono border-t border-rule text-[13px]">
                  <td className="px-5 py-3.5">{new Date(i.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</td>
                  <td className="px-5 py-3.5">{i.number ?? i.id.slice(0, 14)}</td>
                  <td className="px-5 py-3.5">{i.total}</td>
                  <td className="px-5 py-3.5 text-blue">✓ Paid</td>
                  <td className="px-5 py-3.5"><a href={`/api/billing/invoice?txn=${i.id}`} target="_blank" rel="noopener">PDF</a></td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr className="border-t border-rule"><td colSpan={5} className="px-5 py-5 text-muted">{invoiceError ? "Couldn't load invoices from Paddle right now." : "No invoices yet."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

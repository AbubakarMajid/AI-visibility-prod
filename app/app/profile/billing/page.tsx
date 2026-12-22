import Link from "next/link";
import { Suspense } from "react";
import { CancelPlanButton, ChangePlanButton, PortalButton, ResumePlanButton, UpdateCardButton } from "@/components/billing-client";
import { Meter, Panel } from "@/components/profile-ui";
import { loadBilling, type CardOnFile, type Invoice } from "@/lib/billing";
import { getUserPlan } from "@/lib/entitlements";
import { isAdmin } from "@/lib/env";
import { CHECKS_PER_MONTH, SWAPS_PER_MONTH } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const long = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "–");
const short = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

type Key = "pro_monthly" | "pro_yearly" | "agency_monthly";
const PLANS: { key: Key; name: string; plan: "pro" | "agency"; interval: "month" | "year"; price: string; per: string; amount: string; tag?: string; features: string[] }[] = [
  { key: "pro_monthly", name: "Pro", plan: "pro", interval: "month", price: "$12", per: "/ month", amount: "$12.00", features: ["1 tracked business", "Full report, fix pack and weekly re-scan", `${CHECKS_PER_MONTH.pro} Checker reports a month`, "Score-drop and competitor alerts"] },
  { key: "pro_yearly", name: "Pro yearly", plan: "pro", interval: "year", price: "$120", per: "/ year", amount: "$120.00", tag: "2 months free", features: ["Everything in Pro", "Billed once a year", "Same limits as Pro monthly"] },
  { key: "agency_monthly", name: "Agency", plan: "agency", interval: "month", price: "$49", per: "/ month", amount: "$49.00", features: ["5 tracked businesses", `${CHECKS_PER_MONTH.agency} Checker reports a month`, `${SWAPS_PER_MONTH.agency} business swaps a month`, "Everything in Pro"] },
];

export default async function BillingPage() {
  const user = (await getUser())!;
  const db = supabaseAdmin();
  const [plan, sub, biz] = await Promise.all([
    getUserPlan(user.id),
    db.from("subscriptions").select("*").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("businesses").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("tracked", true).eq("is_check", false),
  ]);
  const s = sub.data;
  // Paddle is the slow part: start it now but don't wait. The plan renders at once;
  // card and invoices stream in when Paddle answers (one call shared by both).
  const billing: Promise<PaddleData> = s?.paddle_customer_id
    ? loadBilling(s.paddle_customer_id).then((d) => ({ ...d, error: false }), () => ({ invoices: [], card: null, error: true }))
    : Promise.resolve({ invoices: [], card: null, error: false });

  const paid = plan.plan !== "free";
  const current = paid ? PLANS.find((p) => p.plan === plan.plan && p.interval === (plan.interval ?? "month")) ?? PLANS[0] : null;
  const ending = !!s?.scheduled_cancel_at && paid;
  const periodEnd = long(s?.scheduled_cancel_at ?? s?.current_period_end ?? null);
  const status = !paid
    ? s?.status === "canceled" ? "Cancelled" : null
    : plan.status === "past_due" ? "Payment retrying" : ending ? `Ends ${long(s!.scheduled_cancel_at)}` : plan.status === "trialing" ? "Trial" : "Active";

  return (
    <>
      {s?.payment_failed_at && paid && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border-2 border-ink bg-white p-4 text-[15px]">
          <span><strong>× Your last payment was declined.</strong> <span className="text-[#3A3F4B]">Your reports stay open while Paddle retries. Update your card to keep your plan.</span></span>
          <UpdateCardButton label="Update card" primary />
        </div>
      )}

      {/* Current plan */}
      <Panel title="Current plan" aside={status ? <StatusPill text={status} strong={!ending && plan.status !== "past_due"} /> : null}>
        {paid && current ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div>
                <div className="text-[30px] font-semibold tracking-[-.03em]">{current.name}</div>
                <div className="mt-1 text-[15px]"><strong>{current.price}</strong> <span className="text-muted">{current.per}</span></div>
              </div>
              <dl className="m-0 grid grid-cols-2 gap-x-10 gap-y-1 text-[14px]">
                <dt className="text-muted">{ending ? "Access until" : "Next payment"}</dt>
                <dd className="m-0 font-medium">{ending ? periodEnd : `${current.amount} on ${periodEnd}`}</dd>
                <dt className="text-muted">Billing email</dt>
                <dd className="m-0 font-medium">{user.email}</dd>
              </dl>
            </div>
            {isAdmin(user.email) ? <Meter label="Tracked businesses" used={biz.count ?? 0} limit={null} note="Admin account: no business limit, whatever the plan." /> : <Meter label="Tracked businesses" used={biz.count ?? 0} limit={plan.businessLimit} />}
            <div className="flex flex-wrap items-start gap-2.5 border-t border-rule pt-5">
              {ending ? <ResumePlanButton label={`Keep ${current.name}`} /> : <CancelPlanButton until={periodEnd} />}
              <PortalButton primary={false} label="Billing address & receipts ↗" />
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[30px] font-semibold tracking-[-.03em]">Free</div>
              <p className="m-0 mt-1 text-[14px] text-muted">Free checks only. Upgrade for the full report, the fix pack and a weekly re-check.</p>
            </div>
            <Link href="/pricing" className="btn btn-primary">Upgrade</Link>
          </div>
        )}
      </Panel>

      {/* Plans */}
      <Panel title={paid ? "Change plan" : "Plans"} desc={paid ? "Switches take effect now. You’re charged or credited the prorated difference." : "Start from a free check: run one, then unlock the full report."}>
        {ending && <p className="m-0 text-[14px] font-semibold">Your plan is set to end. Keep it first to switch plans.</p>}
        <div className="grid gap-4 lg:grid-cols-3">
          {PLANS.map((p) => {
            const isCurrent = current?.key === p.key;
            const rank = (x: typeof p) => (x.plan === "agency" ? 2 : 1);
            const verb = !current ? "Choose" : rank(p) > rank(current) ? "Upgrade" : rank(p) < rank(current) ? "Downgrade" : p.interval === "year" ? "Switch to yearly" : "Switch to monthly";
            return (
              <div key={p.key} className={`flex flex-col gap-4 rounded-[18px] border p-5 ${isCurrent ? "border-2 border-blue bg-tint/40" : "border-rule"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{p.name}</span>
                  {isCurrent ? <span className="rounded-full bg-blue px-2.5 py-0.5 text-[11px] font-semibold text-white">Current</span> : p.tag ? <span className="rounded-full bg-tint px-2.5 py-0.5 text-[11px] font-semibold text-blue">{p.tag}</span> : null}
                </div>
                <div><span className="text-[28px] font-semibold tracking-[-.03em]">{p.price}</span> <span className="text-[14px] text-muted">{p.per}</span></div>
                <ul className="m-0 flex flex-1 list-none flex-col gap-1.5 p-0 text-[13px] text-[#3A3F4B]">
                  {p.features.map((f) => <li key={f} className="flex gap-2"><span className="text-blue">✓</span>{f}</li>)}
                </ul>
                {isCurrent ? (
                  <button className="btn btn-sm w-full" disabled>Your plan</button>
                ) : !paid ? (
                  <Link href="/pricing" className="btn btn-sm w-full">Choose</Link>
                ) : ending ? (
                  <button className="btn btn-sm w-full" disabled>{verb}</button>
                ) : (
                  <ChangePlanButton
                    to={p.key}
                    label={verb}
                    primary={verb === "Upgrade"}
                    note={verb === "Downgrade"
                      ? `Switch to ${p.name} (${p.price}${p.per}) now? You get a prorated credit. If you track more businesses than ${p.name} allows, you choose which to keep.`
                      : `Switch to ${p.name} (${p.price}${p.per}) now? Paddle charges the prorated difference to your card on file today.`}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Payment method */}
      {s?.paddle_customer_id && (
        <Panel title="Payment method" desc="Payments are processed securely by Paddle, our merchant of record.">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Suspense fallback={<div className="h-10 w-56 animate-pulse rounded-[8px] bg-page" aria-label="Loading card" />}>
              <CardOnFileView billing={billing} />
            </Suspense>
            {paid && <UpdateCardButton />}
          </div>
        </Panel>
      )}

      {/* Invoices */}
      <Panel title="Invoices" desc="Receipts for every payment. Download a PDF for your records.">
        <div className="-mx-6 overflow-x-auto sm:-mx-7">
          <table className="w-full min-w-[620px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="eyebrow text-[11px]">{["Date", "Description", "Invoice", "Amount", "Status", ""].map((h) => <th key={h} className="px-6 py-3 font-normal sm:px-7">{h}</th>)}</tr>
            </thead>
            <tbody>
              <Suspense fallback={<InvoiceRowsLoading />}>
                <InvoiceRows billing={billing} />
              </Suspense>
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

function StatusPill({ text, strong = false }: { text: string; strong?: boolean }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-semibold ${strong ? "bg-tint text-blue" : "border border-ink text-ink"}`}>{text}</span>;
}

type PaddleData = { invoices: Invoice[]; card: CardOnFile; error: boolean };

async function CardOnFileView({ billing }: { billing: Promise<PaddleData> }) {
  const { card, error } = await billing;
  if (!card) return <span className="text-[14px] text-muted">{error ? "Couldn’t load your card from Paddle right now." : "No card on file."}</span>;
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-10 w-16 items-center justify-center rounded-[8px] border border-rule bg-page text-[12px] font-bold uppercase tracking-wide">{card.brand.slice(0, 10)}</span>
      <div>
        <div className="mono text-[15px]">{card.brand} •••• {card.last4}</div>
        <div className="text-[13px] text-muted">Expires {String(card.expMonth).padStart(2, "0")}/{String(card.expYear).slice(-2)}</div>
      </div>
    </div>
  );
}

async function InvoiceRows({ billing }: { billing: Promise<PaddleData> }) {
  const { invoices, error } = await billing;
  if (invoices.length === 0) {
    return <tr className="border-t border-rule"><td colSpan={6} className="px-6 py-6 text-muted sm:px-7">{error ? "Couldn’t load invoices from Paddle right now." : "No invoices yet."}</td></tr>;
  }
  return invoices.map((i) => (
    <tr key={i.id} className="border-t border-rule">
      <td className="whitespace-nowrap px-6 py-3.5 sm:px-7">{short(i.date)}</td>
      <td className="px-6 py-3.5 sm:px-7">{i.description}</td>
      <td className="mono px-6 py-3.5 text-[13px] text-muted sm:px-7">{i.number ?? i.id.slice(0, 14)}</td>
      <td className="mono px-6 py-3.5 text-[13px] sm:px-7">{i.total}</td>
      <td className="px-6 py-3.5 sm:px-7"><StatusPill text="Paid" strong /></td>
      <td className="px-6 py-3.5 text-right sm:px-7"><a href={`/api/billing/invoice?txn=${i.id}`} target="_blank" rel="noopener" className="font-medium no-underline">Download ↓</a></td>
    </tr>
  ));
}

function InvoiceRowsLoading() {
  return (
    <tr className="border-t border-rule">
      <td colSpan={6} className="px-6 py-4 sm:px-7"><div className="h-4 w-2/3 animate-pulse rounded bg-page" aria-label="Loading invoices" /></td>
    </tr>
  );
}

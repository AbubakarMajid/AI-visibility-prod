import Link from "next/link";
import { notFound } from "next/navigation";
import { FullReport } from "@/components/full-report";
import { AdminRescan, ReportScanning } from "@/components/report-client";
import { ScoreTile } from "@/components/report-parts";
import { ConfirmingPayment, UnlockButton } from "@/components/unlock-modal";
import { getUserPlan } from "@/lib/entitlements";
import { isAdmin } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { latestFreeScore, latestFullScans, loadBusiness, loadReportExtras, loadScan } from "@/lib/views";

export const metadata = { title: "Full report · AI Visibility Report" };

const fmtDay = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : null);

export default async function ReportPage({ params, searchParams }: PageProps<"/app/b/[businessId]">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const user = (await getUser())!;
  const biz = await loadBusiness(businessId);
  if (!biz || biz.ownerId !== user.id) notFound();

  const [plan, scans, freeScore, progress, lastFree] = await Promise.all([
    getUserPlan(user.id),
    latestFullScans(businessId),
    latestFreeScore(businessId),
    supabaseAdmin().from("task_progress").select("task_key").eq("business_id", businessId),
    supabaseAdmin().from("scans").select("id").eq("business_id", businessId).eq("kind", "free").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const paid = plan.plan !== "free";
  const admin = isAdmin(user.email);

  const back = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href="/app" className="text-sm text-muted no-underline hover:text-ink">← My businesses</Link>
      {admin && paid && <AdminRescan businessId={businessId} />}
    </div>
  );
  const wrap = (body: React.ReactNode) => <main className="mx-auto flex max-w-[1040px] flex-col gap-6 px-4 pb-20 pt-8 sm:px-8">{back}{body}</main>;

  // Payment came back from Paddle but the webhook hasn't landed yet.
  if (!paid && sp.paid === "1") {
    return wrap(<div className="card p-6 sm:p-8"><ConfirmingPayment businessId={businessId} /></div>);
  }

  // No paid plan: the report is locked; history stays.
  if (!paid) {
    const last = scans.finished;
    return wrap(
      <section className="card flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-5">
          <div className="blur-[3px]"><ScoreTile score={last?.score ?? null} /></div>
          <div className="flex-1">
            <h1 className="m-0 text-[30px] font-semibold tracking-[-.04em]">{biz.name}</h1>
            <p className="mt-2 text-[15px] text-[#3A3F4B]">
              {last ? "Your plan has ended, so this report is locked and weekly scans have stopped. Your history is kept and comes back when you resubscribe." : "The full report comes with Pro."}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {lastFree.data ? (
            <UnlockButton scanId={lastFree.data.id} businessId={biz.id} businessName={biz.name} user={{ id: user.id, email: user.email ?? "" }} autoOpen={false} plan="free" label={last ? "Resubscribe · $12/mo" : "Unlock the full report · $12/mo"} />
          ) : (
            <Link href="/pricing" className="btn btn-primary">See plans</Link>
          )}
          <Link href="/app/billing" className="btn">Billing</Link>
        </div>
      </section>,
    );
  }

  // Paid, first full scan still running.
  if (!scans.finished) {
    if (scans.inFlight) {
      const s = await supabaseAdmin().from("scans").select("total").eq("id", scans.inFlight.id).single();
      return wrap(
        <>
          <Unlocked next={fmtDay(biz.nextScanAt)} />
          <ReportScanning scanId={scans.inFlight.id} total={s.data?.total ?? 20} />
        </>,
      );
    }
    return wrap(
      <div className="card p-6 sm:p-8">
        <h1 className="m-0 text-[26px] font-semibold tracking-[-.03em]">{biz.name} isn’t tracked yet</h1>
        <p className="mt-2 text-[15px] text-muted">
          {biz.tracked ? "Your first full check is queued and will start shortly." : `Your ${plan.plan === "agency" ? "Agency" : "Pro"} plan’s tracking slots may be in use. Choose which business to track in My businesses.`}
        </p>
        <Link href="/app" className="btn mt-4">My businesses</Link>
      </div>,
    );
  }

  const [scan, extras] = await Promise.all([loadScan(scans.finished.id), loadReportExtras(scans.finished.id)]);
  if (!scan) notFound();

  return wrap(
    <FullReport
      biz={biz}
      scan={scan}
      extras={extras}
      freeScore={freeScore}
      doneTasks={(progress.data ?? []).map((t) => t.task_key)}
      banner={
        <>
          {biz.trackingPaused ? (
            <div className="rounded-[18px] border-2 border-ink bg-white px-4 py-3 text-[15px]">
              <strong>Weekly scans are paused.</strong> Your plan tracks fewer businesses than you have. <Link href="/app">Choose which to keep →</Link>
            </div>
          ) : (
            <Unlocked next={biz.tracked ? fmtDay(biz.nextScanAt) : null} />
          )}
          {scans.inFlight && <ReportScanning scanId={scans.inFlight.id} total={20} />}
        </>
      }
    />,
  );
}

function Unlocked({ next }: { next: string | null }) {
  return (
    <div className="flex items-center justify-center gap-2 self-end rounded-full bg-tint px-4 py-2 text-[14px] text-blue">
      <span aria-hidden className="flex h-4 w-4 items-center justify-center rounded-full bg-blue text-[10px] text-white">✓</span>
      <strong>Your full report is unlocked.</strong>
      {next && <span className="text-[#3A3F4B]">Next re-check: {next}.</span>}
    </div>
  );
}

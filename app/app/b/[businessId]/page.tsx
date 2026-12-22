import Link from "next/link";
import { notFound } from "next/navigation";
import { OneOffButton, TrackButton } from "@/components/businesses-client";
import { FullReport } from "@/components/full-report";
import { AdminRescan, ReportScanning } from "@/components/report-client";
import { ScoreTile } from "@/components/report-parts";
import { ConfirmingPayment } from "@/components/confirming-payment";
import { UnlockButton } from "@/components/unlock-modal";
import { QuestionReview } from "@/components/question-review";
import { ENGINE_LABEL, type Engine } from "@/lib/engines/types";
import { accessPlanFor } from "@/lib/request-cache";
import { isAdmin } from "@/lib/env";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";
import { latestFreeScore, latestFullScans, loadBusiness, loadCompetitorWatch, loadFixes, loadQuestionHistory, loadReportExtras, loadScan, loadTrend } from "@/lib/views";
import { QuestionsTab } from "@/components/questions-tab";
import { activeEngines } from "@/lib/engines";
import { questionsFor } from "@/lib/pipeline/create-scan";
import { CustomQuestions } from "@/lib/pipeline/questions";
import { getCounter, keys, QUESTION_RESCANS_PER_DAY, trackBlockReason } from "@/lib/rate-limit";
import { CompetitorWatchPanel } from "@/components/competitor-watch";
import { FixTracker } from "@/components/fix-tracker";
import { TrendSection } from "@/components/trend-section";
import { WATCH_LIMIT } from "@/lib/entitlements";

export const metadata = { title: "Full report · Shortlisted" };

const fmtDay = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : null);

export default async function ReportPage({ params, searchParams }: PageProps<"/app/b/[businessId]">) {
  const { businessId } = await params;
  const sp = await searchParams;
  const user = (await getUser())!;
  // One round: the business and everything the page needs. Ownership is checked
  // before anything is rendered; reads for a business you don't own are discarded.
  const [biz, plan, scans, freeScore, progress, lastFree] = await Promise.all([
    loadBusiness(businessId),
    accessPlanFor(user.id, user.email),
    latestFullScans(businessId),
    latestFreeScore(businessId),
    supabaseAdmin().from("task_progress").select("task_key").eq("business_id", businessId).eq("status", "done"),
    supabaseAdmin().from("scans").select("id").eq("business_id", businessId).eq("kind", "free").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!biz || biz.ownerId !== user.id) notFound();
  const admin = isAdmin(user.email);
  const paid = plan.plan !== "free"; // admins count as Agency (getAccessPlan)

  const back = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href={biz.isCheck ? "/app/check" : "/app"} className="text-sm text-muted no-underline hover:text-ink">← {biz.isCheck ? "Checker" : "My businesses"}</Link>
      <span className="flex flex-wrap items-center gap-3">
        {biz.isCheck && <Link href={`/app/b/${businessId}/questions`} className="btn btn-sm">View questions</Link>}
        {admin && paid && <AdminRescan businessId={businessId} running={!!scans.inFlight} />}
      </span>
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
          <Link href="/app/profile/billing" className="btn">Billing</Link>
        </div>
      </section>,
    );
  }

  // Paid, first full scan still running.
  if (!scans.finished) {
    if (scans.inFlight) {
      const [s, { data: rows }] = await Promise.all([
        supabaseAdmin().from("scans").select("total, approved_at").eq("id", scans.inFlight.id).single(),
        supabaseAdmin().from("answers").select("question_no, question, engine").eq("scan_id", scans.inFlight.id).order("question_no"),
      ]);
      if (s.data && !s.data.approved_at) {
        // New check or business: let the owner read and reword the questions before anything is asked.
        const questions = [...new Map((rows ?? []).map((r) => [r.question_no, r.question as string])).values()];
        const engines = [...new Set((rows ?? []).map((r) => r.engine as Engine))].map((e) => ENGINE_LABEL[e]).join(" and ");
        return wrap(
          <>
            {biz.isCheck ? <OneOff /> : <Unlocked next={fmtDay(biz.nextScanAt)} />}
            <QuestionReview scanId={scans.inFlight.id} questions={questions} engines={engines || "AI assistants"} />
          </>,
        );
      }
      return wrap(
        <>
          {biz.isCheck ? <OneOff /> : <Unlocked next={fmtDay(biz.nextScanAt)} />}
          <ReportScanning scanId={scans.inFlight.id} total={s.data?.total ?? 20} name={biz.name} aliases={biz.aliases} />
        </>,
      );
    }
    return wrap(
      <div className="card p-6 sm:p-8">
        <h1 className="m-0 text-[26px] font-semibold tracking-[-.03em]">{biz.name} isn’t tracked yet</h1>
        <p className="mt-2 text-[15px] text-muted">
          {biz.tracked
            ? "Your first full check is queued and will start shortly."
            : "Track it for the full report now and a fresh scan every week (uses a business slot), or get the full report once without tracking."}
        </p>
        <div className="mt-4 flex flex-wrap items-start gap-3">
          {!biz.tracked && !biz.isCheck && <TrackButton businessId={biz.id} blocked={(await trackBlockReason(user.id, plan))?.message} />}
          {!biz.tracked && !biz.isCheck && <OneOffButton businessId={biz.id} note={plan.admin ? "Admin: unlimited" : "Uses 1 Checker report"} />}
          <Link href="/app" className="btn">My businesses</Link>
        </div>
      </div>,
    );
  }

  const showTabs = !biz.isCheck;
  const tab: Tab = showTabs && (sp.tab === "questions" || sp.tab === "competitors" || sp.tab === "fixes") ? sp.tab : "overview";
  const statusBanner = biz.isCheck ? (
    <OneOff />
  ) : biz.trackingPaused ? (
    <div className="rounded-[18px] border-2 border-ink bg-white px-4 py-3 text-[15px]">
      <strong>Weekly scans are paused.</strong> Your plan tracks fewer businesses than you have. <Link href="/app">Choose which to keep →</Link>
    </div>
  ) : (
    <Unlocked next={biz.tracked ? fmtDay(biz.nextScanAt) : null} />
  );
  const tabs = showTabs ? <Tabs businessId={businessId} active={tab} /> : null;

  if (tab === "questions") {
    const db = supabaseAdmin();
    const [history, raw, rescansToday] = await Promise.all([
      loadQuestionHistory(biz),
      db.from("businesses").select("id, name, category, city, region, country, services, domain, custom_questions").eq("id", biz.id).single(),
      getCounter(keys.questionRescans(biz.id)),
    ]);
    const [current, suggested] = await Promise.all([questionsFor(raw.data!, "full"), questionsFor({ ...raw.data!, custom_questions: null }, "full")]);
    const latest = new Map(history.rows.map((r) => [`${r.engine}|${r.question.trim().toLowerCase()}`, r]));
    const engines = activeEngines();
    return wrap(
      <>
        {statusBanner}
        {tabs}
        <QuestionsTab
          businessId={biz.id}
          rows={history.rows}
          summary={history.summary}
          editable={paid}
          questions={current.questions.map((q) => ({
            q,
            results: engines.flatMap((e) => {
              const r = latest.get(`${e}|${q.trim().toLowerCase()}`);
              const w = r?.weeks.at(-1);
              return r && w && w.state !== "none" ? [{ engine: e, hit: w.state === "won", status: "done", rank: r.rank }] : [];
            }),
          }))}
          suggested={suggested.questions}
          isCustom={CustomQuestions.safeParse(raw.data!.custom_questions).success}
          rescansLeft={Math.max(0, QUESTION_RESCANS_PER_DAY - rescansToday)}
          engines={engines}
        />
        <details className="card p-5 text-[14px] sm:p-6">
          <summary className="cursor-pointer font-semibold">How each question is asked</summary>
          <p className="mb-0 mt-2 text-muted">Each question is sent exactly as written, to each AI assistant with web search on. Nothing is added to it, and no business name is suggested. {raw.data!.city ? `Location: ${[raw.data!.city, raw.data!.region, raw.data!.country].filter(Boolean).join(", ")}.` : "No location is sent."}</p>
        </details>
      </>,
    );
  }

  if (tab === "fixes") {
    const { fixes, latestScore } = await loadFixes(biz.id);
    return wrap(
      <>
        {statusBanner}
        {tabs}
        <FixTracker businessId={biz.id} fixes={fixes} latestScore={latestScore} />
      </>,
    );
  }

  if (tab === "competitors") {
    const watch = await loadCompetitorWatch(biz);
    return wrap(
      <>
        {statusBanner}
        {tabs}
        <CompetitorWatchPanel businessId={biz.id} businessName={biz.name} result={watch.result} suggestions={watch.suggestions} limit={WATCH_LIMIT[plan.plan]} />
      </>,
    );
  }

  const [scan, extras, trend] = await Promise.all([loadScan(scans.finished.id), loadReportExtras(scans.finished.id), showTabs ? loadTrend(biz.id) : null]);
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
          {statusBanner}
          {tabs}
          {trend && <TrendSection points={trend.points} markers={trend.markers} changes={trend.changes ?? extras.changes} />}
          {scans.inFlight && <ReportScanning scanId={scans.inFlight.id} total={20} name={biz.name} aliases={biz.aliases} />}
        </>
      }
    />,
  );
}

type Tab = "overview" | "fixes" | "questions" | "competitors";

function Tabs({ businessId, active }: { businessId: string; active: Tab }) {
  const items: [Tab, string][] = [["overview", "Overview"], ["fixes", "Fixes"], ["questions", "Questions"], ["competitors", "Competitors"]];
  return (
    <nav aria-label="Report sections" className="flex gap-1 border-b border-rule">
      {items.map(([id, label]) => (
        <Link
          key={id}
          href={id === "overview" ? `/app/b/${businessId}` : `/app/b/${businessId}?tab=${id}`}
          aria-current={active === id ? "page" : undefined}
          className={`-mb-px border-b-2 px-4 py-2.5 text-[15px] font-medium no-underline ${active === id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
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

function OneOff() {
  return (
    <div className="flex items-center justify-center gap-2 self-end rounded-full bg-tint px-4 py-2 text-[14px] text-blue">
      <strong>One-off check.</strong>
      <span className="text-[#3A3F4B]">Not re-scanned weekly. <Link href="/app/check">Checker →</Link></span>
    </div>
  );
}

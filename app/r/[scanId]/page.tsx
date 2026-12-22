import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { NavLink, SiteHeader } from "@/components/brand";
import { OneOffButton, TrackButton } from "@/components/businesses-client";
import { AnswerItem, CompetitorBars, EngineCounts, engineNames, HowMeasured, ScoreLabelLine, ScoreTile, Section } from "@/components/report-parts";
import { UnlockButton } from "@/components/unlock-modal";
import { checkScanAccess } from "@/lib/api";
import { getAccessPlan } from "@/lib/entitlements";
import { trackBlockReason } from "@/lib/rate-limit";
import { pluralLabel } from "@/lib/pipeline/categories";
import { loadBusiness, loadScan } from "@/lib/views";

export const metadata = { title: "Your free AI visibility check · Shortlisted" };

export default async function FreeResults({ params, searchParams }: PageProps<"/r/[scanId]">) {
  const { scanId } = await params;
  const sp = await searchParams;
  const access = await checkScanAccess(scanId);
  if (!access) notFound();
  if (access.scan.kind === "full") redirect(`/app/b/${access.business.id}`);
  if (["queued", "running"].includes(access.scan.status)) redirect(`/scan/${scanId}`);

  const [biz, scan, plan] = await Promise.all([
    loadBusiness(access.business.id),
    loadScan(scanId),
    access.userId ? getAccessPlan({ id: access.userId, email: access.userEmail }) : null,
  ]);
  if (!biz || !scan) notFound();

  const you = [biz.name, ...biz.aliases];
  const others = scan.competitors.length;
  const top = scan.competitors[0];
  const done = scan.answers.filter((a) => a.status === "done");
  // Two answers as evidence: one where they lost, one where they were named if any.
  const shown = [done.find((a) => !a.hit && a.names.length) ?? done.find((a) => !a.hit), done.find((a) => a.hit)].filter(Boolean).slice(0, 2) as typeof done;
  if (shown.length < 2) for (const a of done) if (shown.length < 2 && !shown.includes(a)) shown.push(a);
  const directoriesMissing = scan.sources.filter((s) => s.kind === "directory" || s.kind === "blog").length;
  const siteProblems = biz.siteFacts ? [biz.siteFacts.hasLocalBusinessJsonLd === false, biz.siteFacts.hasFaq === false].filter(Boolean).length : 0;
  const user = access.userId ? { id: access.userId, email: access.userEmail ?? "" } : null;
  const paid = plan && plan.plan !== "free";
  const trackBlocked = paid && access.userId && biz.ownerId === access.userId && !biz.tracked && !biz.isCheck
    ? (await trackBlockReason(access.userId, plan))?.message ?? null
    : null;

  return (
    <div className="min-h-dvh bg-page">
      <SiteHeader>
        <span className="hidden rounded-full bg-[#F2F4F7] px-2.5 py-1 text-xs font-semibold text-muted sm:inline">Free check</span>
        <NavLink href="/pricing">Pricing</NavLink>
        {user ? <NavLink href="/app">My businesses</NavLink> : <NavLink href={`/login?next=/r/${scanId}`}>Sign in</NavLink>}
      </SiteHeader>

      <main className="mx-auto flex max-w-[1040px] flex-col gap-6 px-4 pb-20 pt-8 sm:px-8 sm:pt-10">
        {sp.cached && (
          <div className="rounded-[18px] border border-rule bg-white px-4 py-3 text-[14px] text-[#3A3F4B]">
            <strong className="text-ink">Showing a recent check.</strong> {biz.name}{biz.city ? ` in ${biz.city}` : ""} was checked in the last 24 hours, so this is that report. Fresh scans every 24 hours.
          </div>
        )}
        {scan.status === "partial" && <PartialNotice scan={scan} />}

        {/* Summary */}
        <section className="card flex flex-col gap-6 p-5 shadow-[0_20px_50px_rgba(11,13,18,.06)] sm:p-8">
          <div className="flex flex-wrap items-center gap-6 sm:gap-7">
            <ScoreTile score={scan.score} />
            <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2">
              <div className="text-sm text-muted">
                {cap(biz.categoryLabel)} · {biz.place}{biz.domain && <> · <span className="mono">{biz.domain}</span></>}
              </div>
              <h1 className="m-0 text-[32px] font-semibold leading-[1.05] tracking-[-.04em] sm:text-[40px]">{biz.name}</h1>
              <p className="mt-1 text-[18px] leading-snug text-[#3A3F4B] sm:text-[20px]">
                {others > 0 ? <>AI recommended <strong className="text-ink">{others} other {others === 1 ? "business" : "businesses"}</strong>. </> : <>AI didn’t name specific businesses for most of these questions. </>}
                You came up in <strong className="text-ink">{scan.hits} of {scan.answered}</strong> answers.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-sm text-muted">
                <ScoreLabelLine label={scan.label} />
                <span>Estimated from live AI answers</span>
                {scan.linkRate != null && <span>· Website linked in {scan.links} of {scan.answered}</span>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#EDEFF3] pt-5">
            <EngineCounts perEngine={scan.perEngine} />
            <div className="flex flex-wrap gap-2.5">
              <a href="#answer" className="btn">Read the answers</a>
              <a href="#unlock" className="btn btn-primary">See how to fix it</a>
            </div>
          </div>
        </section>

        {/* Competitors */}
        <Section title="Recommended instead of you" sub={`Out of ${scan.answered} answers from ${engineNames(scan.perEngine)}.`}>
          {others > 0 ? (
            <CompetitorBars competitors={scan.competitors.slice(0, 7)} you={{ name: biz.name, hits: scan.hits }} total={scan.answered} />
          ) : (
            <NothingFound city={biz.city} />
          )}
        </Section>

        {/* Answers */}
        <Section id="answer" title="What the AI said" right={<span className="text-sm text-muted">{shown.length} of {scan.answered} answers · {biz.city ? `location ${biz.city}` : "no location"}</span>} className="!pb-3">
          {shown.map((a, i) => <AnswerItem key={a.id} a={a} you={you} open={i === 0} />)}
          <div className="border-t border-[#EDEFF3] pb-1 pt-3.5 text-sm text-muted">The other {Math.max(0, scan.total - shown.length)} answers come with the full report.</div>
        </Section>

        {/* Paywall */}
        <section id="unlock" className="flex flex-wrap items-center gap-8 rounded-[28px] bg-ink p-6 text-white sm:p-10">
          <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-[18px]">
            <h2 className="m-0 text-[30px] font-semibold leading-[1.1] tracking-[-.04em] sm:text-[36px]">
              Why AI picks them, <span className="accent text-[36px] text-[#9DB0FF] sm:text-[42px]">and how to fix it.</span>
            </h2>
            <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-base text-[#C9CDD8]">
              <li>{directoriesMissing > 0 ? <><strong className="text-white">{directoriesMissing} sites</strong> AI uses for {biz.city ? `${biz.city} ` : ""}{pluralLabel(biz.categoryLabel)}, checked for your listing</> : <><strong className="text-white">The sites</strong> AI uses for {biz.city ? `${biz.city} ` : ""}{pluralLabel(biz.categoryLabel)}, checked for your listing</>}</li>
              <li>{biz.domain ? <><strong className="text-white">{siteProblems > 0 ? `${siteProblems}+ problems` : "Website checks"}</strong> on {biz.domain}, each with a fix to paste</> : <><strong className="text-white">Google profile text</strong> and a listing description, written for you</>}</li>
              <li><strong className="text-white">5 things to do this week</strong>, then a re-check every week</li>
              {top && <li>All 20 answers: see every question where <strong className="text-white">{top.name}</strong> beats you</li>}
            </ul>
            <div className="flex flex-wrap items-center gap-3.5">
              {paid && biz.ownerId === access.userId ? (
                biz.tracked || biz.isCheck ? (
                  <Link href={`/app/b/${biz.id}`} className="btn btn-primary min-h-[52px] px-[26px] text-base">Open the full report →</Link>
                ) : (
                  <span className="flex flex-wrap items-start gap-3">
                    <TrackButton businessId={biz.id} blocked={trackBlocked} />
                    <OneOffButton businessId={biz.id} note={plan?.admin ? "Admin: unlimited" : "Uses 1 Checker report"} />
                  </span>
                )
              ) : (
                <UnlockButton scanId={scanId} businessId={biz.id} businessName={biz.name} user={user} autoOpen={sp.unlock === "1"} plan={plan?.plan ?? "free"} />
              )}
              {!paid && <span className="text-sm text-[#8D93A3]">Cancel anytime · Checkout by Paddle</span>}
            </div>
          </div>
          <div aria-hidden className="flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-[20px] bg-white p-5 text-ink">
            <div className="text-xs font-semibold text-muted">THIS WEEK</div>
            <div className="locked flex flex-col gap-3 text-[15px]">
              {["Get listed on yelp.com", "Unblock AI crawlers", "Add your hours to Google", "Ask 5 customers for reviews"].map((t) => (
                <div key={t} className="flex justify-between"><span>{t}</span><span className="font-semibold text-blue">Copy</span></div>
              ))}
            </div>
          </div>
        </section>

        <HowMeasured kind="free" city={biz.city} geminiOff={scan.perEngine.gemini.total === 0} />
      </main>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function PartialNotice({ scan }: { scan: Awaited<ReturnType<typeof loadScan>> & object }) {
  const worst = scan.perEngine.gemini.failed >= scan.perEngine.chatgpt.failed ? "gemini" : "chatgpt";
  const failedEngine = worst === "gemini" ? "Gemini" : "ChatGPT";
  const failed = scan.perEngine[worst].failed;
  const asked = scan.perEngine[worst].total;
  return (
    <div className="rounded-[18px] border border-rule bg-white px-4 py-3 text-[14px] text-[#3A3F4B]">
      <strong className="text-ink">! {failedEngine} didn’t answer {failed} of {asked} questions.</strong> It timed out. Your score uses the {scan.answered} answers we did get, so it’s less steady than usual.
    </div>
  );
}

function NothingFound({ city }: { city: string }) {
  return (
    <div className="rounded-2xl bg-page p-4 text-[15px] text-[#3A3F4B]">
      <strong className="block text-ink">AI didn’t name any businesses for these questions</strong>
      It gave general advice instead. {city ? <>This happens when an area is small or few sources cover it. Try the nearest larger city than {city}.</> : "Try adding a city, or check the business type is right."}
    </div>
  );
}

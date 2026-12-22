import type { ReactNode } from "react";
import type { BusinessView, ReportExtras, ScanView, SourceView } from "@/lib/views";
import { ACTIONABLE_KINDS, type SourceKind } from "@/lib/pipeline/rollup";
import { sourceTask } from "@/lib/pipeline/tasks";
import { businessMeta, pluralLabel } from "@/lib/pipeline/categories";
import { AnswerItem, CompetitorBars, engineNames, HowMeasured, initials, ScoreLabelLine, ScoreTile, Section } from "./report-parts";
import { EngineLogo } from "./brand";
import { ENGINE_LABEL } from "@/lib/engines/types";
import { FixPackTabs, TaskList } from "./report-client";
import { CopyButton } from "./copy-button";
import { ListingsSection } from "./listings-section";

const KIND_LABEL: Record<string, string> = {
  directory: "Listing site",
  blog: "Article",
  community: "Discussion",
  social: "Social",
  competitor: "Competitor’s site",
  other: "Not a listing",
  site: "Website",
};

/** Sources you can actually get onto, most cited first. */
function opportunities(sources: SourceView[]) {
  return sources.filter((s) => ACTIONABLE_KINDS.includes(s.kind as SourceKind) && !(s.kind === "directory" && (s.domain === "google.com" || s.domain.endsWith(".google.com"))));
}

/** The full report body, shared by /app/b/:id and the static /sample. */
export function FullReport({
  biz,
  scan,
  extras,
  freeScore,
  doneTasks,
  banner,
  readOnly = false,
}: {
  biz: BusinessView;
  scan: ScanView;
  extras: ReportExtras;
  freeScore: number | null;
  doneTasks: string[];
  banner?: ReactNode;
  readOnly?: boolean;
}) {
  const you = [biz.name, ...biz.aliases];
  const total = scan.answered;
  // Sites already covered by "Where you should be listed" aren't repeated below.
  const listed = new Set([...(extras.listings?.foundation ?? []), ...(extras.listings?.nicheSites ?? [])].map((l) => l.domain));
  const opps = opportunities(scan.sources).filter((s) => !listed.has(s.domain));
  const otherSources = scan.sources.filter((s) => !opps.includes(s) && !listed.has(s.domain));
  const missingSources = opps.filter((s) => s.listsYou === false);
  const gap =
    missingSources.length >= 2
      ? `Biggest gap: ${missingSources.length === 2 ? "two" : missingSources.length} sites AI relies on don’t list you.`
      : missingSources.length === 1
        ? `Biggest gap: ${missingSources[0].domain}, which AI relies on, doesn’t list you.`
        : scan.competitors[0]
          ? `${scan.competitors[0].name} was named most, in ${scan.competitors[0].count}.`
          : "";
  const fails = extras.siteChecks.filter((c) => c.status !== "pass");
  const fine = extras.siteChecks.filter((c) => c.status === "pass");
  const done = scan.answers.filter((a) => a.status !== "pending");
  const firstFour = [...done.filter((a) => !a.hit).slice(0, 2), ...done.filter((a) => a.hit).slice(0, 2)].sort((a, b) => a.questionNo - b.questionNo);
  const restAnswers = done.filter((a) => !firstFour.includes(a));

  // Only the assistants this scan actually asked; unconnected ones are left out.
  const asked = (["chatgpt", "gemini"] as const).filter((e) => scan.perEngine[e].total > 0);
  return (
    <div className="flex flex-col gap-6">
      {banner}

      {/* Summary */}
      <section className="card flex flex-col gap-6 p-5 shadow-[0_20px_50px_rgba(11,13,18,.06)] sm:p-8">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreTile score={scan.score} />
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2.5">
            <div className="text-sm text-muted">
              {businessMeta(biz)}{biz.domain && <>{businessMeta(biz) && " · "}<span className="mono">{biz.domain}</span></>}
            </div>
            <h1 className="m-0 text-[32px] font-semibold leading-[1.05] tracking-[-.04em] sm:text-[40px]">{biz.name}</h1>
            <div className="text-sm" title="Estimated from live AI answers"><ScoreLabelLine label={scan.label} /></div>
            <p className="m-0 text-[17px] leading-snug text-[#3A3F4B]">
              Named in <strong className="text-ink">{scan.hits} of {total}</strong> answers.
              {gap && <span className="text-muted"> {gap}</span>}
            </p>
          </div>
        </div>
        <dl className={`m-0 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[#EDEFF3] pt-5 ${asked.length > 1 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          {asked.map((e) => (
            <Stat key={e} label={<span className="flex items-center gap-1.5"><EngineLogo engine={e} size={16} />{ENGINE_LABEL[e]}</span>}>
              <strong>{scan.perEngine[e].hits}</strong> of {scan.perEngine[e].answered}
            </Stat>
          ))}
          <Stat label="Website linked"><strong>{scan.links}</strong> of {total}</Stat>
          {freeScore != null ? (
            <Stat label="Free → full check" title={`The full check asks ${total} questions instead of the free check’s 6, so it’s more accurate.`}>
              {freeScore} → <strong>{scan.score}</strong>
            </Stat>
          ) : (
            <Stat label="Questions asked"><strong>{total}</strong></Stat>
          )}
        </dl>
      </section>

      {extras.changes && extras.changes.previous_score != null && <WhatChanged changes={extras.changes} />}

      {/* This week */}
      {extras.tasks.length > 0 && (
        <Section title="This week" sub="Five things, most impact first. Each takes a few minutes.">
          <TaskList businessId={biz.id} tasks={extras.tasks} done={doneTasks} readOnly={readOnly} />
        </Section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Who’s ahead of you" sub={`How often each was named, out of ${total} answers.`}>
          {scan.competitors.length ? (
            <CompetitorBars competitors={scan.competitors.slice(0, 12)} you={{ name: biz.name, hits: scan.hits }} total={total} />
          ) : (
            <p className="m-0 text-[15px] text-muted">AI didn’t name specific competitors for these questions.</p>
          )}
        </Section>
        <Section title="What the AI said" sub="Tap a question to read the answer." className="!pb-3">
          {firstFour.map((a) => <AnswerItem key={a.id} a={a} you={you} />)}
          {restAnswers.length > 0 && (
            <details className="border-t border-[#EDEFF3] pt-3">
              <summary className="pb-2 text-[15px] font-semibold text-blue">All {done.length} answers →</summary>
              {restAnswers.map((a) => <AnswerItem key={a.id} a={a} you={you} />)}
            </details>
          )}
        </Section>
      </div>

      <ListingsSection scanId={scan.id} listings={extras.listings} running={extras.listingsRunning} texts={extras.fixPack} readOnly={readOnly} />

      {/* Sources */}
      {scan.sources.length > 0 && (
        <Section
          title="Where AI finds your competitors"
          sub={opps.length > 0 ? `The listing sites, articles and threads ${engineNames(scan.perEngine)} used. Get onto the ones that don’t list you.` : `The sites ${engineNames(scan.perEngine)} used. None of them is a list you can join, so start with your website and Google profile.`}
        >
          {opps.slice(0, 6).map((s) => {
            const task = extras.fixPack ? sourceTask({ domain: s.domain, top_url: s.topUrl, title: s.title, count: s.count, kind: s.kind, lists_you: s.listsYou, how_to: s.howTo }, extras.fixPack, total) : null;
            const named = s.kind !== "directory" && s.title;
            return (
              <div key={s.domain} className="flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] py-3.5 sm:flex-nowrap">
                <div className="min-w-0 flex-[1_1_240px]">
                  <div className="truncate text-[15px] font-medium">
                    {s.topUrl ? <a href={s.topUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-ink no-underline hover:underline">{named ? `“${s.title!.slice(0, 70)}”` : <span className="mono">{s.domain}</span>}</a> : <span className="mono">{s.domain}</span>}
                  </div>
                  <div className="text-sm text-muted">
                    {KIND_LABEL[s.kind] ?? "Website"} · used in {s.count} {s.count === 1 ? "answer" : "answers"}{named && <> · <span className="mono">{s.domain}</span></>}
                  </div>
                  {s.howTo && s.listsYou !== true && <div className="mt-0.5 text-sm text-[#3A3F4B]">{s.howTo}</div>}
                </div>
                {s.listsYou === true ? <span className="pill-yes">Lists you</span> : s.listsYou === false ? <span className="pill-no">{s.kind === "directory" ? "Not listed" : "Not included"}</span> : <span className="pill-check">Check</span>}
                {task?.copy && <CopyButton text={task.copy} label={task.action_label} openUrl={task.action === "copy_open" ? task.href : null} />}
              </div>
            );
          })}
          {otherSources.length > 0 && (
            <details className="border-t border-[#EDEFF3] pt-3">
              <summary className="text-[15px] font-semibold text-blue">
                {opps.length > 0 ? `Also cited: ${otherSources.length} ${otherSources.length === 1 ? "site" : "sites"} you can’t get listed on` : `Show all ${otherSources.length} cited sites`}
              </summary>
              <p className="mb-0 mt-2 text-sm text-muted">Competitors’ own websites, social posts and pages that aren’t lists. Useful context, nothing to do.</p>
              <div className="mono mt-3 flex flex-wrap gap-2 text-[13px]">
                {otherSources.map((s) => (
                  <span key={s.domain} className="rounded-md bg-page px-2 py-1">{s.domain} · {s.count} · <span className="font-sans text-muted">{KIND_LABEL[s.kind] ?? "Website"}</span></span>
                ))}
              </div>
            </details>
          )}
          {opps.length > 6 && (
            <details className="border-t border-[#EDEFF3] pt-3">
              <summary className="text-[15px] font-semibold text-blue">Show {opps.length - 6} more places to get listed</summary>
              <div className="mono mt-3 flex flex-wrap gap-2 text-[13px]">
                {opps.slice(6).map((s) => <span key={s.domain} className="rounded-md bg-page px-2 py-1">{s.domain} · {s.count}</span>)}
              </div>
            </details>
          )}
        </Section>
      )}

      {/* Website */}
      {extras.siteChecks.length > 0 && biz.domain && (
        <Section
          title="Your website"
          sub={<><span className="mono">{biz.domain}</span> · {fails.length} {fails.length === 1 ? "thing" : "things"} to fix, {fine.length} already fine</>}
        >
          {fails.map((c) => (
            <div key={c.key} className="flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] py-3.5 sm:flex-nowrap">
              {c.status === "fail" ? <span className="pill-no">Fix</span> : <span className="pill-check">Check</span>}
              <div className="min-w-0 flex-[1_1_240px]"><strong className="block font-semibold">{c.label}</strong><span className="text-sm text-muted">{c.detail}</span></div>
              {c.fix === "robots" && extras.fixPack && <CopyButton text={extras.fixPack.robots_txt} label="Copy fix" />}
              {c.fix === "schema" && <a href="#paste" className="btn btn-sm">Get code</a>}
              {c.fix === "faq" && <a href="#paste" className="btn btn-sm">Get 5 answers</a>}
              {c.fix === "llms" && <a href="#paste" className="btn btn-sm">Get file</a>}
            </div>
          ))}
          {fine.length > 0 && (
            <details className="border-t border-[#EDEFF3] pt-3">
              <summary className="text-[15px] font-semibold text-blue">Show the {fine.length} that are fine</summary>
              <p className="mb-0 mt-2 text-sm text-muted">{fine.map((c) => `✓ ${c.label}`).join(" · ")}</p>
            </details>
          )}
        </Section>
      )}

      {/* Ready to paste */}
      {extras.fixPack && (
        <Section id="paste" title="Ready to paste" sub={<>Written for {biz.name}. Fill in anything in [brackets].</>}>
          <FixPackTabs pack={extras.fixPack} />
        </Section>
      )}

      <HowMeasured kind="full" city={biz.city} geminiOff={scan.perEngine.gemini.total === 0} />
      <p className="m-0 px-1 text-[13px] text-faint">
        Questions stay the same every week{biz.city ? ` for ${pluralLabel(biz.categoryLabel)} in ${biz.city}` : ""} unless you edit them, so scores compare week to week.
      </p>
    </div>
  );
}

function WhatChanged({ changes }: { changes: NonNullable<ReportExtras["changes"]> }) {
  const d = changes.score_delta ?? 0;
  const items: ReactNode[] = [];
  for (const g of changes.gained.slice(0, 3)) items.push(<><span className="font-semibold text-blue">✓ Gained</span> a mention: <span className="mono text-[13px]">“{g.question}”</span> on {g.engine === "chatgpt" ? "ChatGPT" : "Gemini"}</>);
  for (const g of changes.lost.slice(0, 3)) items.push(<><strong>Lost</strong> a mention: <span className="mono text-[13px]">“{g.question}”</span> on {g.engine === "chatgpt" ? "ChatGPT" : "Gemini"}</>);
  for (const c of changes.new_competitors) items.push(<><strong>× New competitor:</strong> {c} is now in the top 5</>);
  return (
    <Section title="What changed since last week" right={<span className={`text-[15px] font-semibold ${d >= 0 ? "text-blue" : "text-ink"}`}>{d > 0 ? "↑" : d < 0 ? "↓" : "→"} {changes.previous_score} → {changes.previous_score! + d}</span>}>
      {items.length ? (
        <ul className="m-0 flex list-none flex-col p-0">
          {items.map((it, i) => <li key={i} className="border-t border-[#EDEFF3] py-3 text-[15px]">{it}</li>)}
        </ul>
      ) : (
        <p className="m-0 text-[15px] text-muted">No change in which questions name you. Scores move a few points between scans even when nothing changed.</p>
      )}
    </Section>
  );
}

export { initials };

function Stat({ label, title, children }: { label: ReactNode; title?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1" title={title}>
      <dt className="text-[12px] font-medium uppercase tracking-[.04em] text-muted">{label}</dt>
      <dd className="m-0 text-[17px] text-[#3A3F4B]">{children}</dd>
    </div>
  );
}

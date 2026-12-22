"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CompetitorWatch as Row, WatchResult } from "@/lib/competitor-watch";
import { Sparkline } from "@/components/score-chart";

type Suggestion = { name: string; domain: string | null; count: number };

const fmtDelta = (d: number | null) => (d == null ? "" : d > 0 ? `+${d}` : d < 0 ? `${d}` : "±0");

/** Competitors tab: weekly scores side by side, head-to-head questions and the sites AI cites for them. */
export function CompetitorWatchPanel({ businessId, businessName, result, suggestions, limit }: { businessId: string; businessName: string; result: WatchResult; suggestions: Suggestion[]; limit: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [site, setSite] = useState("");
  const full = result.competitors.length >= limit;

  async function add(n: string, domain: string | null) {
    setBusy(n);
    setError(null);
    const res = await fetch(`/api/businesses/${businessId}/competitors`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: n, domain }) });
    const json = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setError(json?.error?.message ?? "Couldn't add that competitor. Please try again.");
    setName("");
    setSite("");
    router.refresh();
  }

  async function remove(id: string) {
    setBusy(id);
    setError(null);
    const res = await fetch(`/api/businesses/${businessId}/competitors/${id}`, { method: "DELETE" });
    setBusy(null);
    if (!res.ok) return setError("Couldn't remove that competitor. Please try again.");
    router.refresh();
  }

  const youScores = result.you.history.map((h) => h.score ?? 0);
  const youDelta = result.you.history.length > 1 && result.you.score != null && result.you.history.at(-2)?.score != null ? result.you.score - result.you.history.at(-2)!.score! : null;

  return (
    <div className="flex flex-col gap-6">
      <section className="card flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="m-0 text-[24px] font-semibold tracking-[-.03em]">Competitor watch</h2>
            <p className="mt-1.5 text-[15px] text-muted">Scored the same way as you: the share of this week&apos;s answers that name them or cite their website.</p>
          </div>
          <span className="eyebrow text-[11px]">Watching {result.competitors.length} of {limit}</span>
        </div>

        <ul className="m-0 flex list-none flex-col p-0">
          <ScoreRow label={<>{businessName} <span className="text-muted">(you)</span></>} score={result.you.score} delta={youDelta} values={youScores} you />
          {result.competitors.map((c) => (
            <ScoreRow
              key={c.id}
              label={<>{c.name}{c.overtook && <span className="pill-no ml-2">Overtook you</span>}</>}
              score={c.score}
              delta={c.delta}
              values={c.history.map((h) => h.score ?? 0)}
              action={<button type="button" className="text-[13px] text-muted underline-offset-2 hover:text-ink hover:underline" disabled={busy === c.id} onClick={() => remove(c.id)}>{busy === c.id ? "Removing…" : "Remove"}</button>}
            />
          ))}
        </ul>
        {!result.competitors.length && <p className="m-0 text-[15px] text-muted">Pick up to {limit} competitors below to follow them every week.</p>}
      </section>

      {result.competitors.map((c) => <Detail key={c.id} c={c} you={businessName} youScore={result.you.score} answered={result.answered} youFirst={result.you.namedFirst} />)}

      <section className="card flex flex-col gap-4 p-6 sm:p-8">
        <h3 className="m-0 text-[18px] font-semibold tracking-[-.02em]">Add a competitor</h3>
        {full ? (
          <p className="m-0 text-[15px] text-muted">You&apos;re watching {limit}, the most your plan allows. Remove one to add another.</p>
        ) : (
          <>
            {suggestions.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[14px] text-muted">Named most often by AI this week</span>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <button key={s.name} type="button" className="btn btn-sm" disabled={!!busy} onClick={() => add(s.name, s.domain)}>
                      {busy === s.name ? "Adding…" : <>+ {s.name} <span className="text-muted">· {s.count}</span></>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add(name.trim(), site.trim() || null); }}>
              <label className="flex min-w-[200px] flex-[1_1_200px] flex-col gap-1 text-[13px] text-muted">
                Name
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bright Smiles" maxLength={120} />
              </label>
              <label className="flex min-w-[200px] flex-[1_1_200px] flex-col gap-1 text-[13px] text-muted">
                Website (optional)
                <input className="input" value={site} onChange={(e) => setSite(e.target.value)} placeholder="brightsmiles.com" maxLength={253} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={!name.trim() || !!busy}>{busy === name.trim() ? "Adding…" : "Watch"}</button>
            </form>
          </>
        )}
        {error && <p className="m-0 text-[14px] text-ink" role="alert">{error}</p>}
      </section>
    </div>
  );
}

function ScoreRow({ label, score, delta, values, you = false, action }: { label: React.ReactNode; score: number | null; delta: number | null; values: number[]; you?: boolean; action?: React.ReactNode }) {
  return (
    <li className={`flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#EDEFF3] py-3 ${you ? "font-semibold" : ""}`}>
      <span className="min-w-0 flex-[1_1_220px] text-[15px]">{label}</span>
      <Sparkline values={values} />
      <span className="mono w-[44px] text-right text-[18px]">{score ?? "–"}</span>
      <span className={`mono w-[44px] text-[13px] ${delta != null && delta > 0 ? "text-blue" : "text-muted"}`}>{fmtDelta(delta)}</span>
      <span className="w-[64px] text-right">{action}</span>
    </li>
  );
}

function Detail({ c, you, youScore, answered, youFirst }: { c: Row; you: string; youScore: number | null; answered: number; youFirst: number }) {
  const total = c.theyWin.length + c.youWin.length + c.both + c.neither;
  const maxCites = Math.max(1, ...c.sources.map((x) => x.count));
  return (
    <section className="card flex flex-col gap-6 p-6 sm:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={c.name} domain={c.domain} />
        <div className="min-w-0 flex-1">
          <h3 className="m-0 text-[20px] font-semibold leading-tight tracking-[-.02em]">{c.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            {c.domain && <a href={`https://${c.domain}`} target="_blank" rel="noreferrer" className="text-muted">{c.domain} ↗</a>}
            {answered > 0 && (
              <span className="rounded-full bg-[#F2F4F7] px-2.5 py-0.5 text-ink" title="How often AI recommended them first this week. Your count is in brackets.">
                <strong>Named first in {c.namedFirst} of {answered}</strong> <span className="text-muted">(you: {youFirst})</span>
              </span>
            )}
            {c.overtook && <span className="pill-no">Overtook you</span>}
          </div>
        </div>
      </div>

      {/* You vs them */}
      <div className="grid gap-2.5">
        <VsBar label={`${you} (you)`} score={youScore} tone="you" />
        <VsBar label={c.name} score={c.score} tone="them" />
      </div>

      {/* Head to head */}
      {total > 0 && (
        <div className="flex flex-col gap-2.5">
          <span className="eyebrow text-[11px]">Head to head · {total} questions this week</span>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F2F4F7]" role="img" aria-label={`They win ${c.theyWin.length}, both named ${c.both}, you win ${c.youWin.length}, neither ${c.neither}`}>
            {[[c.theyWin.length, "bg-ink"], [c.both, "bg-[#9DB0FF]"], [c.youWin.length, "bg-blue"]].map(([n, cls], i) =>
              (n as number) > 0 ? <span key={i} className={`h-full ${cls}`} style={{ width: `${(100 * (n as number)) / total}%` }} /> : null,
            )}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-muted">
            <Legend cls="bg-ink" label={`They win ${c.theyWin.length}`} />
            <Legend cls="bg-[#9DB0FF]" label={`Both named ${c.both}`} />
            <Legend cls="bg-blue" label={`You win ${c.youWin.length}`} />
            <Legend cls="bg-[#F2F4F7] border border-[#E3E6EC]" label={`Neither ${c.neither}`} />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <QuestionList title="Named instead of you" tone="them" empty="None this week. Nice." items={c.theyWin} />
        <QuestionList title="You're named, they aren't" tone="you" empty="None this week." items={c.youWin} />
      </div>

      {/* Sources */}
      <div className="flex flex-col gap-2">
        <span className="eyebrow text-[11px]">Sites AI cites when it recommends them</span>
        {c.sources.length ? (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {c.sources.slice(0, 8).map((x) => (
              <li key={x.domain} className="flex items-center gap-3 rounded-xl px-2 py-2 text-[14px] hover:bg-page">
                <SiteIcon domain={x.domain} />
                <a href={`https://${x.domain}`} target="_blank" rel="noreferrer" className="w-[170px] flex-none truncate font-medium text-ink no-underline hover:underline sm:w-[220px]">{x.domain}</a>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-[#F2F4F7]">
                  <span className="block h-full rounded-full bg-[#C9CDD8]" style={{ width: `${(100 * x.count) / maxCites}%` }} />
                </span>
                <span className="mono w-[24px] flex-none text-right text-[13px] text-muted">{x.count}</span>
                {x.isNew && <span className="pill-yes">New</span>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 text-[14px] text-muted">No sites cited for them this week.</p>
        )}
        {c.sources.some((x) => x.isNew) && <p className="m-0 text-[13px] text-muted">A site that started citing them is worth getting onto too.</p>}
      </div>
    </section>
  );
}

function VsBar({ label, score, tone }: { label: string; score: number | null; tone: "you" | "them" }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`w-[38%] min-w-0 truncate text-[14px] ${tone === "you" ? "font-semibold" : ""}`}>{label}</span>
      <span className="h-3 flex-1 overflow-hidden rounded-full bg-[#F2F4F7]">
        <span className={`block h-full rounded-full ${tone === "you" ? "bg-blue" : "bg-ink"}`} style={{ width: `${Math.max(score ?? 0, score ? 2 : 0)}%` }} />
      </span>
      <span className="mono w-[32px] text-right text-[16px] font-semibold">{score ?? "–"}</span>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return <span className="flex items-center gap-1.5"><span aria-hidden className={`inline-block h-2.5 w-2.5 rounded-full ${cls}`} />{label}</span>;
}

function Avatar({ name, domain }: { name: string; domain: string | null }) {
  const [failed, setFailed] = useState(false);
  const letter = (name.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
  return (
    <span className="flex h-12 w-12 flex-none items-center justify-center overflow-hidden rounded-2xl bg-ink text-[20px] font-semibold text-white">
      {domain && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://${domain}/favicon.ico`} alt="" className="h-7 w-7 rounded" onError={() => setFailed(true)} />
      ) : letter}
    </span>
  );
}

function SiteIcon({ domain }: { domain: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="flex h-6 w-6 flex-none items-center justify-center overflow-hidden rounded-md border border-[#E3E6EC] bg-white text-[11px] font-semibold text-muted">
      {!failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`https://${domain}/favicon.ico`} alt="" className="h-4 w-4" onError={() => setFailed(true)} />
      ) : domain[0].toUpperCase()}
    </span>
  );
}

function QuestionList({ title, tone, empty, items }: { title: string; tone: "you" | "them"; empty: string; items: string[] }) {
  return (
    <div className={`flex flex-col gap-2.5 rounded-2xl border-l-4 bg-page p-4 ${tone === "you" ? "border-blue" : "border-ink"}`}>
      <span className="flex items-center justify-between gap-2">
        <span className="eyebrow text-[11px]">{title}</span>
        <span className={`mono rounded-full px-2 py-0.5 text-[12px] font-semibold ${tone === "you" ? "bg-tint text-blue" : "bg-ink text-white"}`}>{items.length}</span>
      </span>
      {items.length ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[14px] leading-snug">
          {items.slice(0, 6).map((q) => (
            <li key={q} className="flex gap-2">
              <span aria-hidden className={`mt-[7px] h-1.5 w-1.5 flex-none rounded-full ${tone === "you" ? "bg-blue" : "bg-ink"}`} />
              <span>{q}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-[14px] text-muted">{empty}</p>
      )}
    </div>
  );
}

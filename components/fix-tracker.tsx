"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Fix, FixStatus } from "@/lib/fix-tracker";
import { CopyButton } from "./copy-button";

const STATES: [FixStatus, string][] = [["todo", "To do"], ["in_progress", "In progress"], ["done", "Done"], ["skipped", "Skip"]];
const GROUPS: [FixStatus, string][] = [["in_progress", "In progress"], ["todo", "To do"], ["done", "Done"], ["skipped", "Skipped"]];
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Fixes tab: one running list of fixes, each with a state; done fixes are checked on the next weekly scan. */
export function FixTracker({ businessId, fixes, latestScore }: { businessId: string; fixes: Fix[]; latestScore: number | null }) {
  const router = useRouter();
  const [state, setState] = useState(() => new Map(fixes.map((f) => [f.key, f.status])));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSkipped, setShowSkipped] = useState(false);

  async function set(key: string, status: FixStatus) {
    const before = state.get(key)!;
    setState(new Map(state).set(key, status));
    setBusy(key);
    setError(null);
    const res = await fetch(`/api/businesses/${businessId}/tasks/${encodeURIComponent(key)}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
    setBusy(null);
    if (!res.ok) {
      setState(new Map(state).set(key, before));
      return setError("Couldn't save that. Please try again.");
    }
    router.refresh();
  }

  if (!fixes.length) return <section className="card p-6 text-[15px] text-muted sm:p-8">Fixes appear after your first full report.</section>;

  const count = (s: FixStatus) => fixes.filter((f) => state.get(f.key) === s).length;
  const confirmed = fixes.filter((f) => state.get(f.key) === "done" && f.verification?.state === "confirmed").length;

  return (
    <div className="flex flex-col gap-6">
      <section className="card flex flex-col gap-2 p-6 sm:p-8">
        <h2 className="m-0 text-[24px] font-semibold tracking-[-.03em]">Your fixes</h2>
        <p className="m-0 text-[15px] text-muted">
          <strong className="text-ink">{count("done")} done</strong>{confirmed > 0 && <> · <strong className="text-blue">{confirmed} confirmed</strong></>} · {count("in_progress")} in progress · {count("todo")} to do.
        </p>
        {error && <p className="m-0 text-[14px] text-ink" role="alert">{error}</p>}
      </section>

      {GROUPS.map(([status, label]) => {
        const items = fixes.filter((f) => state.get(f.key) === status);
        if (!items.length) return null;
        if (status === "skipped" && !showSkipped) {
          return <button key={status} type="button" className="self-start text-[14px] text-muted hover:text-ink" onClick={() => setShowSkipped(true)}>Show {items.length} skipped</button>;
        }
        return (
          <section key={status} className="card flex flex-col p-6 sm:p-8">
            <h3 className="eyebrow m-0 mb-1 text-[11px]">{label} · {items.length}</h3>
            {items.map((f) => (
              <FixRow key={f.key} businessId={businessId} fix={f} status={status} busy={busy === f.key} latestScore={latestScore} onSet={(s) => set(f.key, s)} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

function FixRow({ businessId, fix, status, busy, latestScore, onSet }: { businessId: string; fix: Fix; status: FixStatus; busy: boolean; latestScore: number | null; onSet: (s: FixStatus) => void }) {
  // The check result belongs to the state loaded from the server; hide it while a change is saving.
  const v = status === fix.status ? fix.verification : null;
  const since = status === "done" && fix.status === "done" && fix.scoreAtDone != null && latestScore != null && v && v.state !== "pending" ? latestScore - fix.scoreAtDone : null;

  return (
    <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-[#EDEFF3] py-4">
      <div className="min-w-0 flex-[1_1_320px]">
        <strong className={`block font-semibold ${status === "skipped" ? "text-muted" : ""}`}>{fix.title}</strong>
        {status !== "done" && fix.detail && <span className="mt-0.5 block text-sm text-muted">{fix.detail}</span>}
        {v && <Check v={v} doneAt={fix.doneAt} />}
        {since != null && (
          <span className="mt-1 block text-[13px] text-muted">
            Score {fix.scoreAtDone} → {latestScore} since you marked it done ({since > 0 ? "+" : ""}{since}). Other changes can move the score too.
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {status !== "done" && status !== "skipped" && (fix.action === "anchor" ? (
          <a href={`/app/b/${businessId}${fix.href ?? "#paste"}`} className="btn btn-sm">{fix.action_label}</a>
        ) : (
          <CopyButton text={fix.copy ?? ""} label={fix.action_label} openUrl={fix.action === "copy_open" ? fix.href : null} className="btn btn-sm" />
        ))}
        <div role="radiogroup" aria-label={`State of “${fix.title}”`} className="inline-flex rounded-full bg-[#F2F4F7] p-1">
          {STATES.map(([s, l]) => {
            const on = s === status;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={busy}
                onClick={() => !on && onSet(s)}
                className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors ${
                  on ? (s === "done" ? "bg-blue text-white" : "bg-white text-ink shadow-[0_1px_2px_rgba(11,13,18,.1)]") : "text-muted hover:text-ink"
                }`}
              >
                {s === "done" && <span aria-hidden>✓</span>}
                {l}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Check({ v, doneAt }: { v: NonNullable<Fix["verification"]>; doneAt: string | null }) {
  const when = doneAt ? `Marked done ${day(doneAt)}` : "Marked done";
  if (v.state === "pending") return <span className="mt-1 block text-[13px] text-muted">{when} · we&apos;ll check it on the next weekly scan.</span>;
  if (v.state === "self") return <span className="mt-1 block text-[13px] text-muted">{when} · we can&apos;t check this one automatically.</span>;
  if (v.state === "confirmed") {
    return (
      <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
        <span className="pill-yes">Confirmed</span>
        <span className="text-muted">{v.detail}</span>
        {v.url && <a href={v.url} target="_blank" rel="noreferrer">See it ↗</a>}
      </span>
    );
  }
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
      <span className="rounded-full bg-[#F2F4F7] px-2.5 py-1 text-[12px] font-semibold text-muted">{v.state === "not_yet" ? "Not yet" : "Couldn't check"}</span>
      <span className="text-muted">{v.detail}</span>
    </span>
  );
}

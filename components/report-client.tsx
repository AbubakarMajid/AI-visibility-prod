"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { FixPack } from "@/lib/pipeline/fix-pack";
import type { Task } from "@/lib/pipeline/tasks";
import type { StepResult } from "@/lib/pipeline/run-answers";
import { CopyButton } from "./copy-button";
import { LiveAnswers } from "./scan-runner";

/** Weekly tasks with ticks saved to task_progress. */
export function TaskList({ businessId, tasks, done: initialDone, readOnly = false }: { businessId: string; tasks: Task[]; done: string[]; readOnly?: boolean }) {
  const [done, setDone] = useState(new Set(initialDone));
  const count = tasks.filter((t) => done.has(t.key)).length;

  async function toggle(key: string, value: boolean) {
    const next = new Set(done);
    if (value) next.add(key);
    else next.delete(key);
    setDone(next);
    if (readOnly) return;
    const res = await fetch(`/api/businesses/${businessId}/tasks/${encodeURIComponent(key)}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ done: value }) });
    if (!res.ok) setDone(new Set(done)); // roll back
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-end gap-3 text-[13px] text-muted">
        <div className="h-1.5 w-20 rounded-full bg-line"><div className="h-1.5 rounded-full bg-blue" style={{ width: `${(100 * count) / Math.max(tasks.length, 1)}%` }} /></div>
        {count} of {tasks.length} done
      </div>
      {tasks.map((t) => {
        const isDone = done.has(t.key);
        return (
          <div key={t.key} className="flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] py-3.5 sm:flex-nowrap">
            <input id={`t-${t.key}`} type="checkbox" checked={isDone} onChange={(e) => toggle(t.key, e.target.checked)} className="h-5 w-5 flex-none accent-blue" />
            <label htmlFor={`t-${t.key}`} className={`min-w-0 flex-[1_1_260px] ${isDone ? "text-faint" : ""}`}>
              <strong className={`block font-semibold ${isDone ? "line-through" : ""}`}>{t.title}</strong>
              <span className="block text-sm text-muted">{isDone ? "Done · we’ll confirm on the next re-check" : t.detail}</span>
            </label>
            {t.action === "anchor" ? (
              <a href={t.href ?? "#paste"} className="btn btn-sm">{t.action_label}</a>
            ) : (
              <CopyButton text={t.copy ?? ""} label={t.action_label} openUrl={t.action === "copy_open" ? t.href : null} className={`btn btn-sm ${t.action === "copy_open" && !isDone ? "btn-primary" : ""}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

const TABS = [["schema", "Business details code"], ["faq", "5 FAQ answers"], ["gbp", "Google profile text"], ["llms", "llms.txt"]] as const;

export function FixPackTabs({ pack }: { pack: FixPack }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("schema");
  const faqText = pack.faqs.map((f) => `${f.q}\n${f.a}`).join("\n\n");
  return (
    <div>
      <div role="tablist" className="mb-4 inline-flex flex-wrap gap-1 rounded-full bg-[#F2F4F7] p-1">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === id ? "bg-white text-ink shadow-[0_1px_2px_rgba(11,13,18,.08)]" : "text-muted"}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === "schema" && (
        <div className="relative">
          <CopyButton text={pack.json_ld} label="Copy code" className="btn btn-sm btn-dark absolute right-3 top-3" />
          <pre className="code">{pack.json_ld}</pre>
          <p className="mt-2 text-sm text-muted">Paste into your homepage’s &lt;head&gt;. Fill in anything in [brackets].</p>
        </div>
      )}
      {tab === "faq" && (
        <div className="flex flex-col gap-3.5 rounded-2xl bg-page p-5 text-[15px] leading-relaxed">
          {pack.faqs.map((f) => (
            <div key={f.q}><strong>{f.q}</strong><div className="text-[#3A3F4B]">{f.a}</div></div>
          ))}
          <div><CopyButton text={faqText} label="Copy all 5 answers" /></div>
        </div>
      )}
      {tab === "gbp" && (
        <div className="flex flex-col gap-3 rounded-2xl bg-page p-5 text-[15px] leading-relaxed">
          <div className="whitespace-pre-line">{pack.gbp_description}</div>
          <div className="text-sm text-muted">Suggested categories: {pack.gbp_categories.map((c, i) => <span key={c}>{i > 0 && " · "}<strong className="text-ink">{c}</strong></span>)}</div>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={pack.gbp_description} label="Copy description" />
            <CopyButton text={pack.listing_description} label="Copy listing description" />
          </div>
        </div>
      )}
      {tab === "llms" && (
        <div className="relative">
          <CopyButton text={pack.llms_txt} label="Copy" className="btn btn-sm btn-dark absolute right-3 top-3" />
          <pre className="code">{pack.llms_txt}</pre>
          <p className="mt-2 text-sm text-muted">Save as llms.txt at the root of your site.</p>
        </div>
      )}
    </div>
  );
}

/** Drives an in-flight full scan from the report page, then refreshes into the report. */
export function ReportScanning({ scanId, total: initialTotal, name, aliases = [] }: { scanId: string; total: number; name?: string; aliases?: string[] }) {
  const router = useRouter();
  const [p, setP] = useState<{ completed: number; total: number; namedSoFar: number } | StepResult>({ completed: 0, total: initialTotal, namedSoFar: 0 });
  useEffect(() => {
    let stop = false;
    let last = -1;
    (async () => {
      while (!stop) {
        const res = await fetch(`/api/scans/${scanId}/step`, { method: "POST" }).catch(() => null);
        const json = res?.ok ? await res.json() : null;
        if (json) {
          const stalled = json.completed === last;
          last = json.completed;
          setP(json);
          if (["done", "partial", "failed"].includes(json.status)) {
            router.refresh();
            return;
          }
          if (stalled) await new Promise((r) => setTimeout(r, 2000));
        } else await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    // Live progress between batches (each POST can take ~25 s).
    // The POST loop above drives the scan and keeps going in background tabs;
    // this read-only poll pauses there and catches up when the tab is visible.
    const read = async () => {
      if (stop || document.hidden) return;
      const res = await fetch(`/api/scans/${scanId}/step`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok || stop) return;
      const next = await res.json();
      setP((prev) => (next.completed >= prev.completed ? next : prev));
    };
    read(); // show reused answers at once instead of "0 of 10"
    const poll = setInterval(read, 1500);
    const onVisible = () => !document.hidden && read();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [scanId, router]);
  const pct = p.total ? Math.round((100 * p.completed) / p.total) : 0;
  return (
    <div className="card flex flex-col gap-4 p-6 sm:p-8" aria-live="polite">
      <strong className="flex items-center gap-2 text-[17px]"><span className="spin inline-block h-4 w-4 rounded-full border-2 border-blue border-t-transparent" /> Your full report is being written</strong>
      <p className="m-0 text-[15px] text-muted">Asking AI assistants 10 questions, then checking your website and the sites AI cites. Usually under two minutes. You can leave this page; it keeps going.</p>
      <div className="flex items-center gap-4">
        <div className="h-2 flex-1 rounded-full bg-[#E3E6EC]"><div className="h-2 rounded-full bg-blue transition-[width] duration-500" style={{ width: `${Math.max(3, pct)}%` }} /></div>
        <span className="text-sm"><strong>{p.completed} of {p.total}</strong> answers · named you in {p.namedSoFar}</span>
      </div>
      {p.completed >= p.total && p.total > 0 && <p className="m-0 text-sm text-muted">All answers in. Building your fix pack and checking your website…</p>}
      {name && "answers" in p && <LiveAnswers p={p} you={[name, ...aliases]} name={name} doneLabel="All answers in. Writing your report…" />}
    </div>
  );
}

export function AdminRescan({ businessId, running = false }: { businessId: string; running?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (running) return <button className="btn btn-sm" disabled>Scanning…</button>;
  return (
    <span className="flex items-center gap-2">
      {err && <span className="text-sm text-muted">{err}</span>}
      <button
        className="btn btn-sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const res = await fetch(`/api/businesses/${businessId}/rescan`, { method: "POST" }).catch(() => null);
          if (!res?.ok) {
            const j = await res?.json().catch(() => null);
            setErr(j?.error?.message ?? "Couldn't start the re-scan.");
          }
          router.refresh(); // the page swaps this for "Scanning…" once the scan exists
          setBusy(false);
        }}
      >
        {busy ? "Starting…" : "Re-scan now (admin)"}
      </button>
    </span>
  );
}

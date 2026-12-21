"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ENGINE_LABEL, type Engine } from "@/lib/engines/types";
import { CATEGORIES, pluralLabel as plural, type Category } from "@/lib/pipeline/categories";
import type { StepResult } from "@/lib/pipeline/run-answers";
import { BrandMark, EngineLogo } from "./brand";
import { AnswerText } from "./report-parts";

type Biz = { id: string; name: string; category: string; categoryLabel: string; place: string; domain: string | null; aliases: string[] };

const FINAL = ["done", "partial", "failed"];

export function ScanRunner({ scanId, kind, initial, business }: { scanId: string; kind: "free" | "full"; initial: StepResult; business: Biz }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [biz, setBiz] = useState(business);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editingRef = useRef(false);
  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  // Step loop: when one call returns, the next one starts, until the scan is final.
  useEffect(() => {
    let stop = false;
    let failures = 0;
    let last = -1;
    async function loop() {
      // Give the inline confirm a moment before the first batch, without blocking.
      if (initial.completed === 0) await sleep(2500);
      while (!stop) {
        if (editingRef.current) {
          await sleep(500);
          continue;
        }
        try {
          const res = await fetch(`/api/scans/${scanId}/step`, { method: "POST" });
          if (!res.ok) throw new Error((await res.json()).error?.message ?? "Step failed");
          const next: StepResult = await res.json();
          failures = 0;
          setError(null);
          setP(next);
          if (FINAL.includes(next.status)) {
            router.replace(kind === "free" ? `/r/${scanId}` : `/app/b/${business.id}`);
            return;
          }
          if (next.completed === last) await sleep(1500); // all answers in, roll-up running elsewhere
          last = next.completed;
        } catch (e) {
          failures++;
          setError(e instanceof Error ? e.message : "Connection problem");
          await sleep(Math.min(15000, 1500 * failures));
        }
      }
    }
    loop();
    return () => {
      stop = true;
    };
  }, [scanId, kind, business.id, initial.completed, router]);

  const pct = p.total ? Math.round((100 * p.completed) / p.total) : 0;
  const answered = p.answers.filter((a) => a.status === "done" || a.status === "failed");
  const queued = p.total - answered.length;
  const currentNo = Math.min(p.total, p.completed + 1);
  const answering = p.answers.find((a) => a.status === "running")?.engine ?? "chatgpt";
  const foundSoFar = [...new Set(p.newest?.names ?? [])].slice(0, 3);

  return (
    <div className="min-h-dvh bg-page">
      <header className="border-b border-rule bg-white">
        <div className="mx-auto flex max-w-[760px] items-center justify-between px-5 py-4 sm:px-8">
          <BrandMark />
          <Link href="/" className="text-[15px] text-muted no-underline hover:text-ink">Cancel</Link>
        </div>
      </header>
      <main className="mx-auto flex max-w-[760px] flex-col gap-5 px-5 pb-20 pt-10 sm:px-8">
        <div className="flex items-center gap-2 text-[13px] text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-blue" style={{ animation: "pulse 1.4s infinite" }} />
          Checking live · location set to {biz.place}
        </div>
        <h1 className="m-0 text-[34px] font-semibold leading-[1.08] tracking-[-.04em] sm:text-[40px]">
          Asking AI what your customers ask <span className="accent text-blue">about {plural(biz.categoryLabel)}.</span>
        </h1>

        <BusinessConfirm scanId={scanId} biz={biz} editing={editing} setEditing={setEditing} locked={p.completed > 0} onSaved={(b) => setBiz({ ...biz, ...b })} />

        <div className="flex items-center gap-4">
          <div className="h-2 flex-1 rounded-full bg-[#E3E6EC]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-2 rounded-full bg-blue transition-[width] duration-500" style={{ width: `${Math.max(3, pct)}%` }} />
          </div>
          <span className="whitespace-nowrap text-[14px]"><strong>{p.completed} of {p.total}</strong> answers in</span>
        </div>
        <div className="flex flex-wrap gap-2 text-[13px]">
          {(["chatgpt", "gemini"] as Engine[]).map((e) =>
            p.perEngine[e].total === 0 ? (
              <span key={e} className="flex items-center gap-2 rounded-full border border-rule bg-white py-1 pl-1 pr-3 text-faint">
                <EngineLogo engine={e} size={22} dim /> {ENGINE_LABEL[e]} · not connected
              </span>
            ) : (
              <span key={e} className="flex items-center gap-2 rounded-full border border-rule bg-white py-1 pl-1 pr-3">
                <EngineLogo engine={e} size={22} /> {ENGINE_LABEL[e]} · {p.perEngine[e].done} of {p.perEngine[e].total}
              </span>
            ),
          )}
          <span className="rounded-full bg-tint px-3 py-1.5 text-blue">Named you so far: <strong>{p.namedSoFar} of {p.completed}</strong></span>
        </div>

        <section className="card p-5 shadow-[0_16px_40px_rgba(11,13,18,.05)] sm:p-6" aria-live="polite">
          <div className="flex items-center justify-between text-[13px]">
            <span className="flex items-center gap-2 font-medium">
              <EngineLogo engine={p.newest && FINAL.includes(p.status) ? p.newest.engine : answering} size={22} />
              {FINAL.includes(p.status) ? "All answers in. Opening your report…" : `${ENGINE_LABEL[answering]} is answering…`}
            </span>
            <span className="mono text-[11px] uppercase text-muted">Question {currentNo} of {p.total}</span>
          </div>
          {p.newest ? (
            <div key={p.newest.question + p.newest.engine} className="fade-up">
              <div className="mt-4 flex justify-end"><span className="max-w-[85%] rounded-[18px] bg-ink px-4 py-2 text-[14px] text-white">{p.newest.question}</span></div>
              <div className="mt-3 max-h-48 overflow-hidden whitespace-pre-line rounded-2xl bg-page px-4 py-3 text-[15px] leading-[1.65] text-[#3A3F4B]">
                <AnswerText text={p.newest.text} names={p.newest.names} you={[biz.name, ...biz.aliases]} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                Found so far:
                {foundSoFar.map((n) => <span key={n} className="rounded-md bg-[#F2F4F7] px-2 py-1 text-ink">{n}</span>)}
                <span>· {biz.name} {p.newest.mentioned ? <strong className="text-blue">named</strong> : "not yet"}</span>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-2">
              <div className="skeleton h-4 w-3/4" />
              <div className="skeleton h-4 w-1/2" />
              <div className="skeleton h-4 w-2/3" />
            </div>
          )}
        </section>

        {answered.length > 0 && (
          <section className="card px-5 py-2 sm:px-6">
            {answered.slice(-3).reverse().map((a) => (
              <div key={a.engine + a.questionNo} className="flex items-center gap-3 border-b border-[#EDEFF3] py-3 last:border-0">
                <EngineLogo engine={a.engine} size={22} />
                <span className="mono min-w-0 flex-1 truncate text-[13px]">“{a.question}”</span>
                {a.status === "failed" ? <span className="pill-check">No answer</span> : a.hit ? <span className="pill-yes">You{a.rank ? ` · #${a.rank}` : ""}</span> : <span className="pill-no">Not mentioned</span>}
              </div>
            ))}
            {answered.length > 3 && (
              <div className="flex justify-between py-3 text-[13px] text-muted"><span>+{answered.length - 3} earlier answers</span><span>{queued} more queued</span></div>
            )}
          </section>
        )}

        {error && <p role="alert" className="text-center text-sm text-muted">Reconnecting… ({error})</p>}
        <p className="text-center text-[13px] text-muted">
          Your report opens by itself when all {p.total} answers are in. You can close this tab; the check keeps its place.
        </p>
      </main>
    </div>
  );
}

function BusinessConfirm({ scanId, biz, editing, setEditing, locked, onSaved }: { scanId: string; biz: Biz; editing: boolean; setEditing: (v: boolean) => void; locked: boolean; onSaved: (b: Partial<Biz>) => void }) {
  const [name, setName] = useState(biz.name);
  const [category, setCategory] = useState(biz.category);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (!editing) {
    return (
      <p className="m-0 rounded-[18px] border border-rule bg-white px-4 py-3 text-[15px]">
        Checking <strong>{biz.name}</strong>, {biz.categoryLabel}, {biz.place}{biz.domain && <span className="mono text-[13px] text-muted"> · {biz.domain}</span>}.{" "}
        <button type="button" className="font-semibold text-blue" onClick={() => setEditing(true)}>Edit</button>
        {note && <span className="block text-[13px] text-muted">{note}</span>}
      </p>
    );
  }
  return (
    <form
      className="flex flex-col gap-2.5 rounded-[18px] border border-blue bg-white p-4 sm:flex-row sm:items-center"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        const body: Record<string, string> = {};
        if (name.trim() && name.trim() !== biz.name) body.name = name.trim();
        if (category !== biz.category && !locked) body.category = category;
        if (Object.keys(body).length) {
          const res = await fetch(`/api/scans/${scanId}/business`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
          const json = await res.json().catch(() => ({}));
          if (res.ok || json.error?.code === "already_started") {
            onSaved({ name: body.name ?? biz.name, ...(res.ok && body.category ? { category, categoryLabel: CATEGORIES[category as Category].label } : {}) });
            setNote(res.ok ? "Saved." : "Name saved. The questions had already started, so the category stays.");
          } else setNote(json.error?.message ?? "Couldn't save.");
        }
        setSaving(false);
        setEditing(false);
      }}
    >
      <label className="sr-only" htmlFor="biz-name">Business name</label>
      <input id="biz-name" className="input" value={name} onChange={(e) => setName(e.target.value)} minLength={2} required />
      <label className="sr-only" htmlFor="biz-cat">Category</label>
      <select id="biz-cat" className="input sm:max-w-[200px]" value={category} onChange={(e) => setCategory(e.target.value)} disabled={locked}>
        {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
      <button className="btn btn-primary" disabled={saving}>{saving ? "Saving…" : "Save"}</button>
    </form>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

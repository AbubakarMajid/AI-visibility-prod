"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ENGINE_LABEL, type Engine } from "@/lib/engines/types";
import { pluralLabel as plural } from "@/lib/pipeline/categories";
import type { StepResult } from "@/lib/pipeline/run-answers";
import { BrandMark, EngineLogo } from "./brand";
import { AnswerText } from "./report-parts";
import { QuestionReview } from "./question-review";

type Biz = { id: string; name: string; category: string; categoryLabel: string; place: string; domain: string | null; aliases: string[] };

const FINAL = ["done", "partial", "failed"];

export function ScanRunner({ scanId, kind, initial, business }: { scanId: string; kind: "free" | "full"; initial: StepResult; business: Biz }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const biz = business;
  const approvedRef = useRef(initial.approved);
  useEffect(() => {
    approvedRef.current = p.approved;
  }, [p.approved]);
  const [error, setError] = useState<string | null>(null);

  // Step loop: when one call returns, the next one starts, until the scan is final.
  useEffect(() => {
    let stop = false;
    let failures = 0;
    let last = -1;
    async function loop() {
      while (!stop) {
        if (!approvedRef.current) {
          await sleep(400);
          continue;
        }
        try {
          const res = await fetch(`/api/scans/${scanId}/step`, { method: "POST" });
          if (!res.ok) throw new Error((await res.json()).error?.message ?? "Step failed");
          const next: StepResult = await res.json();
          failures = 0;
          setError(null);
          setP((prev) => ({ ...next, approved: prev.approved || next.approved }));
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

  // Live progress: a batch POST can take ~25 s, so read progress in between.
  useEffect(() => {
    let stop = false;
    const read = async () => {
      if (stop || document.hidden) return; // read-only poll: pause in background tabs
      const res = await fetch(`/api/scans/${scanId}/step`, { cache: "no-store" }).catch(() => null);
      if (!res?.ok || stop) return;
      const next: StepResult = await res.json();
      setP((prev) => (next.completed >= prev.completed ? { ...next, approved: prev.approved || next.approved } : prev));
    };
    const id = setInterval(read, 1500);
    const onVisible = () => !document.hidden && read();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [scanId]);

  const pct = p.total ? Math.round((100 * p.completed) / p.total) : 0;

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
          {p.approved ? "Checking live" : "Ready to check"} · {biz.place === "No location" ? "no location set" : `location set to ${biz.place}`}
        </div>
        <h1 className="m-0 text-[34px] font-semibold leading-[1.08] tracking-[-.04em] sm:text-[40px]">
          {p.approved ? "Asking AI what your customers ask" : "What your customers will ask AI"} <span className="accent text-blue">{biz.category === "other" ? "about businesses like yours." : `about ${plural(biz.categoryLabel)}.`}</span>
        </h1>

        <Checking biz={business} />

        {p.approved && <div className="flex items-center gap-4">
          <div className="h-2 flex-1 rounded-full bg-[#E3E6EC]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-2 rounded-full bg-blue transition-[width] duration-500" style={{ width: `${Math.max(3, pct)}%` }} />
          </div>
          <span className="whitespace-nowrap text-[14px]"><strong>{p.completed} of {p.total}</strong> answers in</span>
        </div>}
        {p.approved ? (
          <LiveAnswers p={p} you={[biz.name, ...biz.aliases]} name={biz.name} doneLabel="All answers in. Opening your report…" />
        ) : (
          <QuestionReview
            scanId={scanId}
            questions={reviewQuestions(p)}
            engines={engineList(p)}
            onApproved={() => setP((x) => ({ ...x, approved: true }))}
          />
        )}

        {error && <p role="alert" className="text-center text-sm text-muted">Reconnecting… ({error})</p>}
        {p.approved && <p className="text-center text-[13px] text-muted">
          Your report opens by itself when all {p.total} answers are in. You can close this tab; the check keeps its place.
        </p>}
      </main>
    </div>
  );
}

/** Engine chips, the newest answer as it lands, and the last few results. Used by the free scan page and the full report's scanning card. */
export function LiveAnswers({ p, you, name, doneLabel }: { p: StepResult; you: string[]; name: string; doneLabel: string }) {
  const answered = p.answers.filter((a) => a.status === "done" || a.status === "failed");
  const queued = p.total - answered.length;
  const currentNo = Math.min(p.total, p.completed + 1);
  const answering = p.answers.find((a) => a.status === "running")?.engine ?? "chatgpt";
  const foundSoFar = [...new Set(p.newest?.names ?? [])].slice(0, 3);
  const allIn = FINAL.includes(p.status) || (p.total > 0 && p.completed >= p.total);
  return (
    <>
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
            <EngineLogo engine={p.newest && allIn ? p.newest.engine : answering} size={22} />
            {allIn ? doneLabel : `${ENGINE_LABEL[answering]} is answering…`}
          </span>
          <span className="mono text-[11px] uppercase text-muted">Question {currentNo} of {p.total}</span>
        </div>
        {p.newest ? (
          <div key={p.newest.question + p.newest.engine} className="fade-up">
            <div className="mt-4 flex justify-end"><span className="max-w-[85%] rounded-[18px] bg-ink px-4 py-2 text-[14px] text-white">{p.newest.question}</span></div>
            <div className="mt-3 max-h-48 overflow-hidden whitespace-pre-line rounded-2xl bg-page px-4 py-3 text-[15px] leading-[1.65] text-[#3A3F4B]">
              <AnswerText text={p.newest.text} names={p.newest.names} you={[...you]} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-muted">
              Found so far:
              {foundSoFar.map((n) => <span key={n} className="rounded-md bg-[#F2F4F7] px-2 py-1 text-ink">{n}</span>)}
              <span>· {name} {p.newest.mentioned ? <strong className="text-blue">named</strong> : "not yet"}</span>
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
    </>
  );
}

/** What is being checked. Category and place only when they say something. */
function Checking({ biz }: { biz: Biz }) {
  const bits = [biz.category !== "other" ? biz.categoryLabel : null, biz.place !== "No location" ? biz.place : null].filter(Boolean);
  return (
    <p className="m-0 rounded-[18px] border border-rule bg-white px-4 py-3 text-[15px]">
      Checking <strong>{biz.name}</strong>
      {bits.length > 0 && <>, {bits.join(", ")}</>}
      {biz.domain && <span className="mono text-[13px] text-muted"> · {biz.domain}</span>}
    </p>
  );
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One question per number, in order (answer rows repeat it per engine). */
export function reviewQuestions(p: StepResult): string[] {
  const m = new Map<number, string>();
  for (const a of p.answers) if (!m.has(a.questionNo)) m.set(a.questionNo, a.question);
  return [...m.entries()].sort((a, b) => a[0] - b[0]).map(([, q]) => q);
}

export function engineList(p: StepResult): string {
  return (["chatgpt", "gemini"] as Engine[]).filter((e) => p.perEngine[e].total > 0).map((e) => ENGINE_LABEL[e]).join(" and ") || "AI assistants";
}

"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const STEPS = ["Reading the links on your website", "Looking you up on review sites and directories", "Finding the top sites for your niche", "Checking each page for your name"];

/**
 * Runs the listings check for a finished report (POST, ~20-40 s), then
 * refreshes the page. If another tab already started it, waits for that run.
 */
export function ListingsLoader({ scanId, running }: { scanId: string; running: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stop = false;
    const tick = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 7000);
    (async () => {
      if (running) await new Promise((r) => setTimeout(r, 4000));
      for (let i = 0; i < 20 && !stop; i++) {
        const res = await fetch(`/api/scans/${scanId}/listings`, { method: "POST" }).catch(() => null);
        const json = res ? await res.json().catch(() => ({})) : {};
        if (stop) return;
        if (res?.ok && json.done) return router.refresh();
        if (!res?.ok) return setError(json?.error?.message ?? "Couldn't check listings right now.");
        await new Promise((r) => setTimeout(r, 5000)); // another run is in progress
      }
    })();
    return () => {
      stop = true;
      clearInterval(tick);
    };
  }, [scanId, running, router, attempt]);

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] pt-3.5 text-sm text-muted">
        {error}
        <button className="btn btn-sm" onClick={() => { setError(null); setStep(0); setAttempt((a) => a + 1); }}>Try again</button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 border-t border-[#EDEFF3] pt-3.5" role="status" aria-live="polite">
      <div className="relative h-1 overflow-hidden rounded-full bg-[#EEF0F4]"><span className="sweep absolute inset-y-0 left-0 w-2/5 rounded-full bg-blue/70" /></div>
      <ol className="m-0 mt-1 flex list-none flex-col gap-1.5 p-0 text-[14px]">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-2.5 ${i > step ? "text-faint" : i < step ? "text-muted" : "font-medium text-ink"}`}>
            {i < step ? "✓" : i === step ? <span className="spin inline-block h-3.5 w-3.5 rounded-full border-2 border-blue border-t-transparent" /> : "·"} {s}
          </li>
        ))}
      </ol>
      <p className="m-0 text-[13px] text-muted">Usually under a minute. Your tasks update when it’s done.</p>
    </div>
  );
}

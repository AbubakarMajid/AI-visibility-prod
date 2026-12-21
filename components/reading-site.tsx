"use client";
import { useEffect, useState } from "react";

/**
 * Shown while the server reads the website and writes the questions (one
 * request, ~5–15 s). The steps are the real steps in order; their timing is
 * estimated, and the last one waits until the server answers.
 */
const STEPS = [
  { at: 0, text: (d: string) => `Opening ${d}` },
  { at: 2200, text: () => "Reading the homepage and contact page" },
  { at: 5200, text: () => "Picking out the name, category and services" },
  { at: 8500, text: () => "Writing the questions your customers ask AI" },
];

export function ReadingSite({ site, className = "" }: { site: string; className?: string }) {
  const domain = site.replace(/^https?:\/\//i, "").replace(/^www\./i, "").split("/")[0] || "the website";
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Date.now() - t0), 250);
    return () => clearInterval(id);
  }, []);
  const current = STEPS.reduce((n, s, i) => (elapsed >= s.at ? i : n), 0);

  return (
    <div className={`fade-up rounded-[20px] border border-rule bg-white p-4 text-left shadow-[0_12px_32px_rgba(11,13,18,.05)] ${className}`} role="status" aria-live="polite">
      <div className="flex items-center gap-2.5">
        <span className="h-2 w-2 flex-none rounded-full bg-blue" style={{ animation: "pulse 1.2s infinite" }} />
        <span className="mono min-w-0 flex-1 truncate text-[13px] text-muted">{domain}</span>
        <span className="mono text-[11px] uppercase text-faint">{(elapsed / 1000).toFixed(0)}s</span>
      </div>
      <div className="relative mt-3 h-1 overflow-hidden rounded-full bg-[#EEF0F4]">
        <span className="sweep absolute inset-y-0 left-0 w-2/5 rounded-full bg-blue/70" />
      </div>
      <ol className="m-0 mt-3 flex list-none flex-col gap-2 p-0 text-[14px]">
        {STEPS.map((s, i) => (
          <li key={i} className={`flex items-center gap-2.5 ${i > current ? "text-faint" : i < current ? "text-muted" : "font-medium text-ink"}`}>
            {i < current ? (
              <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#3452FF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
            ) : i === current ? (
              <span className="spin inline-block h-3.5 w-3.5 rounded-full border-2 border-blue border-t-transparent" />
            ) : (
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-line" style={{ margin: "0 4px" }} />
            )}
            {s.text(domain)}
          </li>
        ))}
      </ol>
    </div>
  );
}

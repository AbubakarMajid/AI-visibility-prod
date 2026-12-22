"use client";

import { useState } from "react";
import type { QuestionRow, QuestionSummary } from "@/lib/question-history";

const ENGINE: Record<string, string> = { chatgpt: "ChatGPT", gemini: "Gemini" };
const day = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

type Filter = "all" | "won" | "lost";

/** Questions tab: one row per question and AI assistant, with weekly won/lost dots. */
export function QuestionTracking({ rows, summary, action }: { rows: QuestionRow[]; summary: QuestionSummary; action?: React.ReactNode }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = rows.filter((r) => filter === "all" || (filter === "won" ? r.won === true : r.won === false));
  const multiEngine = new Set(rows.map((r) => r.engine)).size > 1;

  if (!rows.length) {
    return <section className="card p-6 text-[15px] text-muted sm:p-8">Question history appears after your first full report.</section>;
  }

  return (
    <section className="card flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="m-0 text-[24px] font-semibold tracking-[-.03em]">Question by question</h2>
          <p className="mt-1.5 text-[15px] text-muted">
            Named in <strong className="text-ink">{summary.won} of {summary.total}</strong> answers this week
            {summary.newWins > 0 && <> · <strong className="text-blue">{summary.newWins} new win{summary.newWins > 1 ? "s" : ""}</strong></>}
            {summary.lost > 0 && <> · <strong className="text-ink">{summary.lost} lost</strong></>}

          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {action}
        <div className="flex gap-1.5" role="group" aria-label="Filter questions">
          {(["all", "won", "lost"] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className={`btn btn-sm ${filter === f ? "btn-primary" : ""}`}>
              {f === "all" ? "All" : f === "won" ? "Named" : "Not named"}
            </button>
          ))}
        </div>
        </div>
      </div>

      <div className="flex items-center gap-4 text-[12px] text-muted">
        <span className="flex items-center gap-1.5"><Dot state="won" /> Named</span>
        <span className="flex items-center gap-1.5"><Dot state="lost" /> Not named</span>
        <span className="flex items-center gap-1.5"><Dot state="none" /> Not asked that week</span>
      </div>

      <ul className="m-0 flex list-none flex-col p-0">
        {shown.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#EDEFF3] py-3.5">
            <div className="min-w-0 flex-[1_1_320px]">
              <div className="text-[15px] font-medium">{r.question}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted">
                {multiEngine && <span>{ENGINE[r.engine] ?? r.engine}</span>}
                {r.won ? (
                  <span>{r.rank ? `You're #${r.rank}` : "You're named"}{r.streak > 1 ? ` · ${r.streak} weeks in a row` : ""}</span>
                ) : r.won === false ? (
                  <span>{r.winner ? <>Named instead: <strong className="text-ink">{r.winner}</strong></> : "No business named"}{r.streak > 1 ? ` · ${r.streak} weeks` : ""}</span>
                ) : (
                  <span>No answer yet</span>
                )}
                {r.badge === "new_win" && <span className="pill-yes">New win</span>}
                {r.badge === "lost" && <span className="pill-no">Lost this week</span>}
              </div>
            </div>
            <div className="flex items-center gap-1.5" aria-label={`Last ${r.weeks.length} weeks`}>
              {r.weeks.map((w) => (
                <span key={w.scanId} title={`${day(w.at)}: ${w.state === "won" ? "named" : w.state === "lost" ? "not named" : "not asked"}`}>
                  <Dot state={w.state} />
                </span>
              ))}
            </div>
          </li>
        ))}
        {!shown.length && <li className="border-t border-[#EDEFF3] py-4 text-[14px] text-muted">No questions match this filter.</li>}
      </ul>
    </section>
  );
}

function Dot({ state }: { state: "won" | "lost" | "none" }) {
  const cls = state === "won" ? "bg-blue" : state === "lost" ? "bg-[#C9CDD8]" : "border border-[#C9CDD8] bg-white";
  return <span aria-hidden className={`inline-block h-3 w-3 rounded-full ${cls}`} />;
}

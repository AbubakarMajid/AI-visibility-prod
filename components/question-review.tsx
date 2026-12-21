"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Step between "questions written" and "AI is asked": the user reads and can
 * reword each question. Nothing is sent to an AI until they press start.
 */
export function QuestionReview({ scanId, questions, engines, onApproved }: { scanId: string; questions: string[]; engines: string; onApproved?: () => void }) {
  const router = useRouter();
  const [list, setList] = useState(questions);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const changed = list.some((q, i) => q.trim() !== questions[i]);
  const invalid = list.some((q) => q.trim().length < 8 || q.trim().length > 200);

  async function start() {
    setBusy(true);
    setErr(null);
    const res = await fetch(`/api/scans/${scanId}/approve`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(changed ? { questions: list.map((q) => q.trim()) } : {}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      setErr(json?.error?.message ?? "Couldn't start. Please try again.");
      return;
    }
    if (onApproved) onApproved();
    else router.refresh();
  }

  return (
    <section className="card fade-up flex flex-col gap-4 p-5 sm:p-6">
      <div>
        <h2 className="m-0 text-[20px] font-semibold tracking-[-.02em]">Check the questions first</h2>
        <p className="m-0 mt-1 text-[14px] text-muted">
          We wrote these from your website. They’re what customers type into {engines}. Reword any that don’t fit, then start. Nothing is sent to AI until you do.
        </p>
      </div>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {list.map((q, i) => (
          <li key={i} className="flex items-start gap-3 rounded-2xl border border-rule bg-page px-3.5 py-2.5">
            <span className="mono mt-[3px] w-5 flex-none text-[12px] text-muted">{String(i + 1).padStart(2, "0")}</span>
            {editing === i ? (
              <textarea
                autoFocus
                rows={2}
                className="min-w-0 flex-1 resize-none bg-transparent text-[15px] outline-none"
                value={q}
                maxLength={200}
                onChange={(e) => setList(list.map((x, j) => (j === i ? e.target.value : x)))}
                onBlur={() => setEditing(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setEditing(null);
                  }
                }}
              />
            ) : (
              <button type="button" className="min-w-0 flex-1 text-left text-[15px]" onClick={() => setEditing(i)} title="Click to reword">
                {q}
                {q.trim() !== questions[i] && <span className="ml-2 text-[12px] text-blue">edited</span>}
              </button>
            )}
            {editing !== i && (
              <button type="button" className="text-[13px] font-semibold text-blue" onClick={() => setEditing(i)}>Edit</button>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={busy || invalid} onClick={start}>
          {busy ? "Starting…" : `Ask AI these ${list.length} questions →`}
        </button>
        {changed && !busy && (
          <button type="button" className="text-sm text-muted underline-offset-2 hover:underline" onClick={() => setList(questions)}>Undo my edits</button>
        )}
        {invalid && <span className="text-sm text-muted">Each question needs 8–200 characters.</span>}
        {err && <span role="alert" className="text-sm">{err}</span>}
      </div>
    </section>
  );
}

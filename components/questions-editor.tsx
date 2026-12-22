"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EngineLogo } from "./brand";

type Engine = "chatgpt" | "gemini";
type Hit = { engine: Engine; hit: boolean; status: string; rank: number | null };

const MIN = 3;
const MAX = 10;
const LABEL: Record<Engine, string> = { chatgpt: "ChatGPT", gemini: "Gemini" };

/** Read-only list with last results, plus an edit mode that saves and re-scans. */
export function QuestionsEditor({
  businessId,
  editable,
  questions,
  suggested,
  isCustom,
  rescansLeft,
  engines,
  startEditing = false,
  onCancel,
}: {
  businessId: string;
  editable: boolean;
  questions: { q: string; results: Hit[] }[];
  suggested: string[];
  isCustom: boolean;
  rescansLeft: number;
  engines: Engine[];
  startEditing?: boolean;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(questions.map((x) => x.q));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const cleaned = draft.map((q) => q.trim()).filter(Boolean);
  const tooShort = cleaned.some((q) => q.length < 8);
  const valid = cleaned.length >= MIN && cleaned.length <= MAX && !tooShort && draft.every((q) => q.trim().length <= 200);

  async function save(payload: { questions: string[] } | { reset: true }) {
    setBusy(true);
    setErr(null);
    const res = await fetch(`/api/businesses/${businessId}/questions`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(json.error?.message ?? "Couldn't save your questions.");
    if (json.unchanged) {
      setEditing(false);
      onCancel?.();
      return;
    }
    router.push(`/app/b/${businessId}`);
    router.refresh();
  }

  if (!editing) {
    return (
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-[17px] font-semibold">Questions</h2>
          {editable && <button className="btn btn-sm" onClick={() => setEditing(true)}>Edit questions</button>}
        </div>
        <ol className="m-0 mt-3 flex list-none flex-col p-0">
          {questions.map((x, i) => (
            <li key={x.q + i} className="flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] py-3.5 sm:flex-nowrap">
              <span className="w-6 flex-none text-[13px] font-semibold text-muted">{i + 1}</span>
              <span className="mono min-w-0 flex-[1_1_260px] text-[14px]">“{x.q}”</span>
              <span className="flex flex-none gap-2">
                {engines.map((e) => {
                  const r = x.results.find((h) => h.engine === e);
                  return (
                    <span key={e} className="flex items-center gap-1.5 text-[12px]" title={`${LABEL[e]}: ${!r ? "not asked yet" : r.hit ? "named you" : r.status === "failed" ? "didn't answer" : "didn't name you"}`}>
                      <EngineLogo engine={e} size={20} />
                      {!r ? <span className="pill-soft">Not asked yet</span> : r.hit ? <span className="pill-yes">Named you{r.rank ? ` · #${r.rank}` : ""}</span> : r.status === "failed" ? <span className="pill-check">No answer</span> : <span className="pill-no">Not mentioned</span>}
                    </span>
                  );
                })}
              </span>
            </li>
          ))}
        </ol>
        {!editable && <p className="mb-0 mt-3 text-sm text-muted">Questions can be edited on tracked businesses with a Pro or Agency plan.</p>}
      </section>
    );
  }

  return (
    <section className="card p-5 sm:p-6">
      <h2 className="m-0 text-[17px] font-semibold">Edit questions</h2>
      <p className="mb-0 mt-1 text-sm text-muted">
        Write them the way a customer would ask. {MIN} to {MAX} questions. Saving starts a fresh full scan now, and weekly scans keep using this list.
        Your score history marks the week the questions changed. {rescansLeft} {rescansLeft === 1 ? "change" : "changes"} with re-scan left today.
      </p>
      <ol className="m-0 mt-4 flex list-none flex-col gap-2.5 p-0">
        {draft.map((q, i) => (
          <li key={i} className="flex items-start gap-2.5">
            <span className="w-6 flex-none pt-3 text-[13px] font-semibold text-muted">{i + 1}</span>
            <label className="sr-only" htmlFor={`q${i}`}>Question {i + 1}</label>
            <textarea
              id={`q${i}`}
              rows={1}
              maxLength={200}
              className="input mono min-h-12 flex-1 resize-y rounded-2xl py-3 text-[14px] leading-snug"
              value={q}
              onChange={(e) => setDraft(draft.map((d, j) => (j === i ? e.target.value : d)))}
            />
            <button type="button" className="btn btn-sm mt-1" disabled={draft.length <= MIN} onClick={() => setDraft(draft.filter((_, j) => j !== i))} aria-label={`Remove question ${i + 1}`}>
              Remove
            </button>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm" disabled={draft.length >= MAX} onClick={() => setDraft([...draft, ""])}>+ Add a question</button>
        {isCustom && (
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => setDraft(suggested)}>Use the suggested questions</button>
        )}
      </div>
      {tooShort && <p className="mb-0 mt-3 text-sm">Each question needs at least 8 characters.</p>}
      {err && <p role="alert" className="mb-0 mt-3 text-sm font-medium">{err}</p>}
      <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] pt-4">
        <button
          className="btn btn-primary"
          disabled={busy || !valid || rescansLeft === 0}
          onClick={() => {
            const same = cleaned.join("\n").toLowerCase() === suggested.map((s) => s.trim()).join("\n").toLowerCase();
            save(same ? { reset: true } : { questions: cleaned });
          }}
        >
          {busy ? "Saving…" : "Save and re-scan now"}
        </button>
        <button className="btn" disabled={busy} onClick={() => { setDraft(questions.map((x) => x.q)); setEditing(false); setErr(null); onCancel?.(); }}>Cancel</button>
      </div>
    </section>
  );
}

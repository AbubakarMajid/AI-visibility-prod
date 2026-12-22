import type { ReactNode } from "react";
import type { Engine } from "@/lib/engines/types";
import { ENGINE_LABEL } from "@/lib/engines/types";
import type { AnswerView, CompetitorView } from "@/lib/views";
import { EngineLogo } from "./brand";

const LABEL_TEXT: Record<string, string> = {
  Low: "Low · rarely recommended",
  Some: "Some · recommended now and then",
  Good: "Good · often recommended",
  Strong: "Strong · usually recommended",
};
const LABEL_BARS: Record<string, number> = { Low: 1, Some: 2, Good: 3, Strong: 4 };

export function ScoreTile({ score, size = "lg" }: { score: number | null; size?: "lg" | "sm" }) {
  const lg = size === "lg";
  return (
    <div className={`flex flex-none flex-col items-center justify-center bg-tint ${lg ? "h-28 w-28 rounded-[28px] sm:h-32 sm:w-32" : "h-16 w-16 rounded-2xl"}`}>
      <span className={`font-bold leading-none tracking-[-.05em] text-blue ${lg ? "text-[52px] sm:text-[60px]" : "text-[28px]"}`}>{score ?? "–"}</span>
      <span className={`text-muted ${lg ? "mt-0.5 text-[13px]" : "text-[10px]"}`}>out of 100</span>
    </div>
  );
}

export function ScoreLabelLine({ label }: { label: string | null }) {
  if (!label) return null;
  const n = LABEL_BARS[label] ?? 1;
  return (
    <span className="inline-flex items-center gap-2.5 font-semibold text-ink">
      <span aria-hidden className="inline-flex gap-[3px]">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={`h-1.5 w-[22px] rounded-full ${i <= n ? "bg-blue" : "bg-line"}`} />
        ))}
      </span>
      {LABEL_TEXT[label]}
    </span>
  );
}

/** `total` = answers asked of that engine; 0 means it wasn't connected for this scan. */
export function EngineCounts({ perEngine, showSoon = false }: { perEngine: Record<Engine, { hits: number; answered: number; total: number }>; showSoon?: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#3A3F4B]">
      {(["chatgpt", "gemini"] as Engine[]).map((e) =>
        perEngine[e].total === 0 ? (
          <span key={e} className="flex items-center gap-2 text-faint">
            <EngineLogo engine={e} dim />
            {ENGINE_LABEL[e]} not connected
          </span>
        ) : (
          <span key={e} className="flex items-center gap-2">
            <EngineLogo engine={e} />
            {ENGINE_LABEL[e]} <strong className="text-ink">{perEngine[e].hits} of {perEngine[e].answered}</strong>
          </span>
        ),
      )}
      {showSoon && (
        <span className="flex items-center gap-2 text-faint">
          <EngineLogo engine="perplexity" dim />
          Perplexity soon
        </span>
      )}
    </div>
  );
}

/** "ChatGPT and Gemini", or just the engines this scan actually asked. */
export function engineNames(perEngine: Record<Engine, { total: number }>) {
  return (["chatgpt", "gemini"] as Engine[]).filter((e) => perEngine[e].total > 0).map((e) => ENGINE_LABEL[e]).join(" and ");
}

export function initials(name: string) {
  const w = name.replace(/[^A-Za-z0-9 ]/g, "").replace(/([a-z])([A-Z])/g, "$1 $2").split(/\s+/).filter((x) => x && !/^(the|and|of)$/i.test(x));
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? w[0]?.[1] ?? "")).toUpperCase();
}

export function CompetitorBars({ competitors, you, total, top = 3 }: { competitors: CompetitorView[]; you: { name: string; hits: number }; total: number; top?: number }) {
  const shown = competitors.slice(0, top);
  const rest = competitors.slice(top);
  const pct = (n: number) => `${Math.max(3, Math.round((100 * n) / Math.max(total, 1)))}%`;
  return (
    <div>
      <div className="flex flex-col gap-1.5">
        {shown.map((c) => (
          <div key={c.name} className="flex items-center gap-3.5 py-2">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] bg-[#F2F4F7] text-[13px] font-bold text-[#3A3F4B]">{initials(c.name)}</span>
            <span className="w-32 truncate font-semibold sm:w-[200px]">{c.name}</span>
            <div className="h-2 flex-1 rounded-full bg-[#F2F4F7]"><div className="h-2 rounded-full bg-ink" style={{ width: pct(c.count) }} /></div>
            <span className="w-16 text-right text-sm text-[#3A3F4B]">{c.count} of {total}</span>
          </div>
        ))}
        <div className="-mx-3 mt-1 flex items-center gap-3.5 rounded-[14px] border-[1.5px] border-dashed border-[#B9C2FF] bg-[#F8F9FF] px-3 py-2.5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-[10px] bg-blue text-[13px] font-bold text-white">You</span>
          <span className="w-32 truncate font-semibold sm:w-[200px]">{you.name}</span>
          <div className="h-2 flex-1 rounded-full bg-[#E3E8FF]"><div className="h-2 rounded-full bg-blue" style={{ width: you.hits ? pct(you.hits) : "0%" }} /></div>
          <span className="w-16 text-right text-sm font-bold text-blue">{you.hits} of {total}</span>
        </div>
      </div>
      {rest.length > 0 && (
        <details className="mt-4">
          <summary className="text-[15px] font-semibold text-blue">Show {rest.length} more</summary>
          <div className="mt-3 flex flex-col gap-2 text-[15px] text-[#3A3F4B]">
            {rest.slice(0, 20).map((c) => (
              <div key={c.name} className="flex justify-between gap-4"><span>{c.name}</span><span className="mono text-sm">{c.count} of {total}</span></div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/** Turn model markdown into plain lines, then highlight business names. Never rendered as HTML. */
function cleanText(t: string) {
  return t
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function AnswerText({ text, names, you }: { text: string; names: string[]; you: string[] }) {
  const clean = cleanText(text);
  const all = [...you.map((n) => ({ n, you: true })), ...names.map((n) => ({ n, you: false }))].filter((x) => x.n.length >= 3).sort((a, b) => b.n.length - a.n.length);
  if (!all.length) return <>{clean}</>;
  const re = new RegExp(`(${all.map((x) => x.n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  const parts = clean.split(re);
  return (
    <>
      {parts.map((p, i) => {
        const m = all.find((x) => x.n.toLowerCase() === p.toLowerCase());
        if (!m) return <span key={i}>{p}</span>;
        return <span key={i} className="mk" style={m.you ? { background: "#3452FF", color: "#fff" } : undefined}>{p}</span>;
      })}
    </>
  );
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

export function AnswerPill({ a }: { a: AnswerView }) {
  if (a.status === "failed") return <span className="pill-check">No answer</span>;
  if (a.status !== "done") return <span className="pill-soft">Queued</span>;
  if (a.hit) return <span className="pill-yes">You{a.rank ? ` · ${ordinal(a.rank)}` : ""}</span>;
  return <span className="pill-no">Not mentioned</span>;
}

export function AnswerItem({ a, you, open = false }: { a: AnswerView; you: string[]; open?: boolean }) {
  return (
    <details className="ans" open={open}>
      <summary>
        <EngineLogo engine={a.engine} size={24} />
        <span className="mono min-w-0 flex-1 text-[14px] sm:text-[15px]">“{a.question}”</span>
        <AnswerPill a={a} />
      </summary>
      <div className="mb-3.5 ml-9 whitespace-pre-line rounded-[14px] bg-page px-4 py-3.5 text-[15px] leading-[1.65] text-[#3A3F4B]">
        {a.status === "done" && a.text ? (
          <AnswerText text={a.text.slice(0, 2500)} names={a.names} you={you} />
        ) : a.status === "failed" ? (
          `${ENGINE_LABEL[a.engine]} didn't answer this one${a.error ? ` (${a.error.slice(0, 80)})` : ""}. The score uses only the answers that came back.`
        ) : (
          "Waiting for this answer."
        )}
      </div>
    </details>
  );
}

export function Section({ title, sub, right, children, id, className = "" }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section id={id} className={`card px-5 py-6 sm:px-8 sm:py-7 ${className}`}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="m-0 text-[22px] font-semibold tracking-[-.03em] sm:text-2xl">{title}</h2>
          {sub && <p className="mt-1 text-[15px] text-muted">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

export function HowMeasured({ kind, city, geminiOff = false }: { kind: "free" | "full"; city: string; geminiOff?: boolean }) {
  return (
    <details className="px-1 pt-1">
      <summary className="text-sm font-medium text-muted">How we measure this</summary>
      <p className="mt-2.5 max-w-[720px] text-sm leading-relaxed text-muted">
        We ask ChatGPT (with web search){geminiOff ? "" : " and Gemini (with Google Search)"} {kind === "free" ? "6" : "10"} questions your customers ask, {city ? `with the location set to ${city}` : "with no location set"}.
        Your score is the share of answers that name you or link your website. The apps also personalise answers for each person, and answers vary between runs, so
        this is an estimate. The raw answers are your evidence.{" "}
        {kind === "free" ? "The full report asks 10 questions and re-checks every week." : "Website checks read your site directly and are exact."}
        {geminiOff && " Gemini wasn’t connected for this scan, so the score uses ChatGPT only."}
      </p>
    </details>
  );
}

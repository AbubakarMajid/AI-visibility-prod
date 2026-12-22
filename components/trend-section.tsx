import type { Changes } from "@/lib/pipeline/diff";
import { ScoreChart } from "./score-chart";

const short = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const eng = (e: string) => (e === "chatgpt" ? "ChatGPT" : "Gemini");

/** Overview: weekly score chart beside "what changed since last week". */
export function TrendSection({ points, markers, changes }: { points: { score: number; at: string }[]; markers: { at: string; label: string }[]; changes: Changes | null }) {
  const prev = points.length > 1 ? points.at(-2)!.at : null;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="m-0 text-[22px] font-semibold tracking-[-.03em]">Score history</h2>
          <span className="eyebrow text-[11px]">Weekly re-scan</span>
        </div>
        <ScoreChart points={points} markers={markers} />
        <p className="mb-0 mt-3 text-[13px] text-muted">Fixes usually take a few weeks to show up in AI answers. Scores move a few points between scans even when nothing changed.</p>
      </section>
      <section>
        <div className="eyebrow mb-3 text-[11px]">What changed{prev ? ` since ${short(prev)}` : ""}</div>
        <div className="card overflow-hidden">
          {changes?.previous_score != null ? (
            <>
              {changes.gained.slice(0, 3).map((g) => <Item key={"g" + g.question + g.engine}><span className="font-semibold text-blue">✓ Gained</span> a mention: “{g.question}” on {eng(g.engine)}</Item>)}
              {changes.lost.slice(0, 2).map((g) => <Item key={"l" + g.question + g.engine}><strong>Lost</strong> a mention: “{g.question}” on {eng(g.engine)}</Item>)}
              {changes.new_competitors.map((c) => <Item key={"c" + c}><strong>× New competitor:</strong> {c} is now in the top 5</Item>)}
              {!changes.gained.length && !changes.lost.length && !changes.new_competitors.length && <Item>No change in which questions name you.</Item>}
            </>
          ) : (
            <Item>Changes appear after the second weekly scan.</Item>
          )}
        </div>
      </section>
    </div>
  );
}

function Item({ children }: { children: React.ReactNode }) {
  return <div className="border-b border-rule px-4 py-3.5 text-[14px] leading-snug last:border-0">{children}</div>;
}

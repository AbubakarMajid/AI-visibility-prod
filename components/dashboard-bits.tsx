import type { ReactNode } from "react";

/** Small, quiet visuals for the My businesses page. No client code. */

/** Score inside a ring that fills to the score. */
export function ScoreRing({ score, size = 76 }: { score: number | null; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, score ?? 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF1FF" strokeWidth="6" />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#3452FF" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} />}
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[24px] font-semibold tracking-[-.04em]">{score ?? "–"}</span>
    </div>
  );
}

/** Score trend with a soft fill and the first/last week under it. */
export function TrendArea({ points }: { points: { score: number; at: string }[] }) {
  const W = 160, H = 52;
  if (points.length < 2) {
    return <div className="flex h-[68px] w-[160px] items-center justify-end text-[12px] text-muted">Trend after next scan</div>;
  }
  const max = Math.max(...points.map((p) => p.score), 10);
  const min = Math.min(...points.map((p) => p.score), 0);
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (W - 6) + 3, H - 4 - ((p.score - min) / Math.max(max - min, 1)) * (H - 10)] as const);
  const line = xy.map(([x, y]) => `${x},${y}`).join(" ");
  const area = `M${xy[0][0]},${H} L${xy.map(([x, y]) => `${x},${y}`).join(" L")} L${xy.at(-1)![0]},${H} Z`;
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="w-[160px]">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <defs>
          <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3452FF" stopOpacity=".18" />
            <stop offset="100%" stopColor="#3452FF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#trend-fill)" />
        <polyline points={line} fill="none" stroke="#3452FF" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={xy.at(-1)![0]} cy={xy.at(-1)![1]} r="3" fill="#3452FF" />
      </svg>
      <div className="mono mt-1 flex justify-between text-[11px] text-muted">
        <span>{fmt(points[0].at)}</span>
        <span>{fmt(points.at(-1)!.at)}</span>
      </div>
    </div>
  );
}

/** One number tile in the summary strip. */
export function StatTile({ icon, label, value, note }: { icon: ReactNode; label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="card flex items-center gap-3 px-4 py-3.5">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint text-blue" aria-hidden>{icon}</span>
      <div className="min-w-0">
        <span className="block text-[12px] text-muted">{label}</span>
        <span className="block truncate text-[18px] font-semibold tracking-[-.02em]">
          {value}
          {note && <span className="ml-1.5 text-[12px] font-medium text-muted">{note}</span>}
        </span>
      </div>
    </div>
  );
}

export type FeedItem = { tone: "up" | "down" | "info"; text: ReactNode; who: string; href: string };

/** "This week" list built from each business's latest changes. */
export function ThisWeek({ items }: { items: FeedItem[] }) {
  const dot = { up: "bg-blue", down: "bg-ink", info: "bg-[#C7CCD6]" };
  return (
    <section className="card p-5">
      <h2 className="m-0 text-[15px] font-semibold">This week</h2>
      {items.length === 0 ? (
        <p className="mb-0 mt-2 text-[13px] text-muted">Nothing new yet. Changes show here after each weekly scan.</p>
      ) : (
        <ol className="m-0 mt-3 flex list-none flex-col gap-3.5 p-0">
          {items.map((it, i) => (
            <li key={i} className="flex gap-3 text-[13px] leading-snug">
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${dot[it.tone]}`} aria-hidden />
              <span className="min-w-0">
                {it.text}
                <a href={it.href} className="mt-0.5 block truncate text-[12px] text-muted no-underline hover:text-ink">{it.who}</a>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export const icons = {
  score: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M2 12l4-4 3 3 5-6" /></svg>,
  fixes: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8.5l3 3 7-7" /></svg>,
  eye: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8z" /><circle cx="8" cy="8" r="2" /></svg>,
  clock: <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="8" cy="8" r="6" /><path d="M8 4.8V8l2.2 1.4" /></svg>,
};

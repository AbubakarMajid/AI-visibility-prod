/** Weekly score history, server-rendered SVG. Markers are tasks ticked between scans. */
export function ScoreChart({ points, markers }: { points: { score: number; at: string }[]; markers: { at: string; label: string }[] }) {
  const W = 640, H = 220, L = 36, R = 24, T = 28, B = 30;
  if (points.length === 0) return <p className="m-0 text-sm text-muted">The first point appears when the first full check finishes.</p>;
  // Always leave a band above the highest score so its label fits.
  const max = Math.min(100, Math.max(40, Math.floor(Math.max(...points.map((p) => p.score)) / 10) * 10 + 10));
  const t0 = new Date(points[0].at).getTime();
  const t1 = new Date(points[points.length - 1].at).getTime();
  const span = Math.max(t1 - t0, 1);
  const x = (at: string) => (points.length === 1 ? (L + W - R) / 2 : L + ((new Date(at).getTime() - t0) / span) * (W - L - R));
  const y = (s: number) => T + (1 - s / max) * (H - T - B);
  // Round steps: 10s up to 60, then 20s where they divide evenly.
  const step = max <= 60 ? 10 : max % 20 === 0 ? 20 : 10;
  const ticks = Array.from({ length: max / step + 1 }, (_, i) => i * step);
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const last = points[points.length - 1];
  const label = `Score history: ${points.map((p) => `${fmt(p.at)} ${p.score}`).join(", ")}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#EDEFF3" />
          <text x={L - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#5C6370" fontFamily="var(--font-mono)">{t}</text>
        </g>
      ))}
      {markers.filter((m) => new Date(m.at).getTime() >= t0 && new Date(m.at).getTime() <= t1).map((m) => (
        <g key={m.at + m.label}>
          <line x1={x(m.at)} x2={x(m.at)} y1={T} y2={H - B} stroke="#3452FF" strokeDasharray="3 3" />
          <text x={x(m.at) + 6} y={T + 12} fontSize="12" fill="#3452FF">{m.label}</text>
        </g>
      ))}
      <polyline points={points.map((p) => `${x(p.at)},${y(p.score)}`).join(" ")} fill="none" stroke="#0B0D12" strokeWidth="2" />
      {points.map((p, i) => (
        <circle key={p.at} cx={x(p.at)} cy={y(p.score)} r={i === points.length - 1 ? 5 : 4} fill={i === points.length - 1 ? "#0B0D12" : "#fff"} stroke="#0B0D12" strokeWidth="2" />
      ))}
      <text x={x(last.at)} y={y(last.score) - 12} textAnchor="end" fontSize="16" fontWeight="700" fill="#0B0D12">{last.score}</text>
      {points.map((p, i) => (i === 0 || i === points.length - 1 || points.length <= 5 ? <text key={"d" + p.at} x={x(p.at)} y={H - 8} textAnchor="middle" fontSize="11" fill="#5C6370" fontFamily="var(--font-mono)">{fmt(p.at)}</text> : null))}
    </svg>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <svg width="80" height="20" aria-hidden><circle cx="76" cy="10" r="2.5" fill="#0B0D12" /></svg>;
  const max = Math.max(...values, 10), min = Math.min(...values, 0);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 76 + 2},${18 - ((v - min) / Math.max(max - min, 1)) * 16}`);
  return (
    <svg width="80" height="20" aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke="#0B0D12" strokeWidth="1.5" />
      <circle cx={pts[pts.length - 1].split(",")[0]} cy={pts[pts.length - 1].split(",")[1]} r="2.5" fill="#0B0D12" />
    </svg>
  );
}

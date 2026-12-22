import type { ReactNode } from "react";

/** Card section used across the Profile pages. */
export function Panel({ title, desc, aside, children, danger = false }: { title: string; desc?: ReactNode; aside?: ReactNode; children: ReactNode; danger?: boolean }) {
  return (
    <section className={`card flex flex-col gap-5 p-6 sm:p-7 ${danger ? "border-2 border-ink" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="m-0 text-[20px] font-semibold tracking-[-.02em]">{title}</h2>
          {desc && <p className="m-0 mt-1 text-[14px] text-muted">{desc}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A usage meter: label, "used of limit", and a bar. */
export function Meter({ label, used, limit, note }: { label: string; used: number; limit: number | null; note?: string }) {
  const pct = limit ? Math.min(100, Math.round((100 * used) / limit)) : 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-[14px]">
        <span className="font-medium">{label}</span>
        <span className="mono text-[13px]">{used}{limit !== null ? ` / ${limit}` : ""}</span>
      </div>
      {limit !== null ? (
        <div className="h-2 rounded-full bg-[#E3E6EC]"><div className={`h-2 rounded-full ${pct >= 100 ? "bg-ink" : "bg-blue"}`} style={{ width: `${Math.max(pct, used > 0 ? 3 : 0)}%` }} /></div>
      ) : (
        <div className="h-2 rounded-full bg-tint" />
      )}
      {note && <span className="text-[12px] text-muted">{note}</span>}
    </div>
  );
}

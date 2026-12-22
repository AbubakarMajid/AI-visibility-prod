import Link from "next/link";
import { ScoreChart } from "@/components/score-chart";
import { sampleBusiness, sampleExtras, sampleScan } from "@/lib/sample";

/**
 * What My businesses looks like once a business is tracked, filled with the
 * sample business. Shown on the empty state so a new account sees the payoff.
 */
const WEEK = 7 * 864e5;
const now = Date.UTC(2026, 11, 21);
const TREND = [4, 6, 6, 9, 12, 15].map((score, i, a) => ({ score, at: new Date(now - (a.length - 1 - i) * WEEK).toISOString() }));
const MARKERS = [{ at: TREND[3].at, label: "Listed on Zocdoc" }];

export function DashboardPreview() {
  const top = sampleScan.competitors.slice(0, 3);
  const max = Math.max(...top.map((c) => c.count), 1);
  const tasks = sampleExtras.tasks.slice(0, 3);
  return (
    <section aria-label="Example dashboard" className="relative">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="m-0 text-[20px] font-semibold tracking-[-.02em]">What you’ll see for your business</h2>
        <Link href="/sample" className="text-[14px] font-medium no-underline">See a full sample report →</Link>
      </div>

      <div className="pointer-events-none select-none rounded-[24px] border border-dashed border-[#C9CFDB] bg-white/60 p-4 sm:p-5" aria-hidden>
        <div className="mb-4 flex items-center gap-2">
          <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-white">Example</span>
          <span className="text-[13px] text-muted">{sampleBusiness.name} · Dentist · {sampleBusiness.place}</span>
        </div>

        <div className="grid gap-4 opacity-90 lg:grid-cols-[1.5fr_1fr]">
          <div className="card flex flex-col gap-3 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="eyebrow text-[11px]">Score, last 6 weeks</span>
              <span className="text-[13px] font-medium text-blue">↑ 3 since last week · gained 1 mention</span>
            </div>
            <ScoreChart points={TREND} markers={MARKERS} />
            <div className="mt-auto grid grid-cols-3 gap-3 border-t border-rule pt-3 text-[13px]">
              <span><span className="block text-muted">Score</span><strong className="text-[18px]">{sampleScan.score}</strong><span className="text-muted">/100</span></span>
              <span><span className="block text-muted">Named in</span><strong className="text-[18px]">{sampleScan.hits}</strong><span className="text-muted"> of {sampleScan.total}</span></span>
              <span><span className="block text-muted">Next scan</span><strong className="text-[15px]">Mon 28 Dec</strong></span>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="card p-5">
              <div className="eyebrow mb-3 text-[11px]">Who AI recommends instead</div>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-[13px]">
                {top.map((c) => (
                  <li key={c.name} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-2"><span className="truncate">{c.name}</span><span className="mono text-muted">{c.count}/{sampleScan.total}</span></span>
                    <span className="h-1.5 rounded-full bg-[#E3E6EC]"><span className="block h-1.5 rounded-full bg-ink" style={{ width: `${(100 * c.count) / max}%` }} /></span>
                  </li>
                ))}
                <li className="flex flex-col gap-1">
                  <span className="flex justify-between gap-2 font-semibold text-blue"><span>You</span><span className="mono">{sampleScan.hits}/{sampleScan.total}</span></span>
                  <span className="h-1.5 rounded-full bg-[#E3E6EC]"><span className="block h-1.5 rounded-full bg-blue" style={{ width: `${(100 * sampleScan.hits) / max}%` }} /></span>
                </li>
              </ul>
            </div>
            <div className="card p-5">
              <div className="eyebrow mb-3 text-[11px]">This week · 0 of 5 done</div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-[13px]">
                {tasks.map((t) => (
                  <li key={t.key} className="flex items-start gap-2"><span className="mt-0.5 h-3.5 w-3.5 flex-none rounded-full border-[1.5px] border-[#C9CFDB]" />{t.title}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

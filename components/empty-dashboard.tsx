import Link from "next/link";
import { AddBusinessForm, TrackButton } from "@/components/businesses-client";
import { DashboardPreview } from "@/components/dashboard-preview";
import { ScanForm } from "@/components/scan-form";

/** My businesses before anything is tracked: next step, free checks, and an example of the payoff. */
export type FreeCheck = { id: string; name: string; meta: string; score: number | null; scanId: string | null; done: boolean };

export function EmptyState({ plan, limit, freeChecks, name }: { plan: string; limit: number; freeChecks: FreeCheck[]; name: string | null }) {
  const paid = plan !== "free";
  const checked = freeChecks.some((c) => c.done);
  const latest = freeChecks.find((c) => c.done) ?? null;
  const steps = [
    { n: 1, title: "Free check", desc: "6 questions, about 30 seconds.", state: paid || checked ? "done" : "now" },
    { n: 2, title: "Full report", desc: "10 questions, competitors, fixes to paste.", state: paid ? "now" : checked ? "next" : "later" },
    { n: 3, title: "Weekly tracking", desc: "Score history and email alerts.", state: paid ? "next" : "later" },
  ] as const;

  return (
    <main className="mx-auto flex max-w-[1120px] flex-col gap-8 px-4 pb-20 pt-10 sm:px-8">
      <div>
        <p className="m-0 text-[15px] text-muted">{name ? `Welcome, ${name.split(" ")[0]}` : "Welcome"}</p>
        <h1 className="m-0 mt-1 text-[34px] font-semibold leading-tight tracking-[-.04em] sm:text-[42px]">
          {paid ? <>Add your business <span className="accent text-blue">to start tracking.</span></> : <>See what AI says <span className="accent text-blue">about your business.</span></>}
        </h1>
      </div>

      <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-3">
        {steps.map((st) => (
          <li key={st.n} className={`flex items-start gap-3 rounded-[18px] border bg-white p-4 ${st.state === "now" ? "border-2 border-blue" : "border-rule"}`}>
            <span className={`flex h-7 w-7 flex-none items-center justify-center rounded-full text-[13px] font-semibold ${st.state === "done" ? "bg-blue text-white" : st.state === "now" ? "border-2 border-blue text-blue" : "border border-[#C9CFDB] text-muted"}`}>
              {st.state === "done" ? "✓" : st.n}
            </span>
            <span>
              <strong className="block text-[15px]">{st.title}{st.state === "now" && <span className="ml-2 rounded-full bg-tint px-2 py-0.5 text-[11px] font-semibold text-blue">Now</span>}</strong>
              <span className="text-[13px] text-muted">
                {st.n === 1 && st.state === "done" && latest ? <>Done · <Link href={`/r/${latest.scanId}`}>{latest.name}: {latest.score ?? "–"}/100</Link></> : st.n === 1 && paid ? "Not needed: your plan includes the full report." : st.n === 2 && paid ? "Included in your plan." : st.desc}
              </span>
            </span>
          </li>
        ))}
      </ol>

      <section className="card flex flex-col gap-4 p-6 sm:p-8">
        {paid ? (
          <>
            <div>
              <h2 className="m-0 text-[22px] font-semibold tracking-[-.02em]">Add the business to track</h2>
              <p className="m-0 mt-1 text-[15px] text-muted">We read your website, you check the questions, then we run the full report and re-check every week.</p>
            </div>
            <AddBusinessForm />
            <p className="m-0 text-sm text-muted">Your plan includes {limit} {limit === 1 ? "business" : "businesses"}{limit === 1 && <> · <Link href="/app/profile/billing">Need more? Agency tracks 5</Link></>}</p>
          </>
        ) : (
          <>
            <div>
              <h2 className="m-0 text-[22px] font-semibold tracking-[-.02em]">{checked ? "Check another business" : "Run your free check"}</h2>
              <p className="m-0 mt-1 text-[15px] text-muted">Enter your website. We ask ChatGPT what your customers ask and show whether you’re recommended. Free, no card.</p>
            </div>
            <ScanForm size="md" />
            {checked && <p className="m-0 text-sm text-muted">Ready for the full picture? Open your free check and unlock the full report, or <Link href="/app/profile/billing">see plans</Link>.</p>}
          </>
        )}
      </section>

      {freeChecks.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="m-0 text-[20px] font-semibold tracking-[-.02em]">Your free checks</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {freeChecks.map((c) => (
              <div key={c.id} className="card flex items-center gap-4 p-4">
                <span className="flex h-14 w-14 flex-none flex-col items-center justify-center rounded-[14px] bg-page">
                  <span className="text-[22px] font-semibold leading-none tracking-[-.03em]">{c.score ?? "–"}</span>
                  <span className="text-[10px] text-muted">/100</span>
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{c.name}</strong>
                  <span className="block truncate text-[13px] text-muted">{c.meta}</span>
                  <span className="mt-1 flex gap-3 text-[13px]">
                    {c.scanId && <Link href={c.done ? `/r/${c.scanId}` : `/scan/${c.scanId}`} className="font-medium no-underline">{c.done ? "Open →" : "Continue →"}</Link>}
                  </span>
                </span>
                {paid && <TrackButton businessId={c.id} label="Track" small />}
              </div>
            ))}
          </div>
        </section>
      )}

      <DashboardPreview />
    </main>
  );
}


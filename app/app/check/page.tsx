import Link from "next/link";
import { AddBusinessForm } from "@/components/businesses-client";
import { accessPlanFor } from "@/lib/request-cache";
import { isAdmin } from "@/lib/env";
import { businessMeta } from "@/lib/pipeline/categories";
import { CHECKS_PER_MONTH, getCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Checker · Shortlisted" };

const short = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** One-off full reports on any website, separate from the weekly tracked businesses. */
export default async function CheckerPage() {
  const user = (await getUser())!;
  const db = supabaseAdmin();
  const [plan, used, { data: checks }] = await Promise.all([
    accessPlanFor(user.id, user.email),
    getCounter(keys.checks(user.id)),
    db
      .from("businesses")
      .select("id, name, category, city, region, domain, created_at, scans(id, status, score, created_at)")
      .eq("owner_id", user.id)
      .eq("is_check", true)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);
  const admin = isAdmin(user.email);
  const limit = CHECKS_PER_MONTH[plan.plan];
  const left = Math.max(0, limit - used);

  return (
    <main className="mx-auto flex max-w-[960px] flex-col gap-6 px-4 pb-20 pt-10 sm:px-8">
      <div>
        <h1 className="m-0 text-[36px] font-semibold tracking-[-.04em] sm:text-[44px]">Checker</h1>
        <p className="mt-2 text-[15px] text-muted">
          A full report on any website: a prospect, a competitor or a client you don’t track yet. It doesn’t use a tracking slot and isn’t re-scanned weekly.
        </p>
      </div>

      {plan.plan === "free" && !admin ? (
        <section className="card p-6">
          <h2 className="m-0 text-xl font-semibold">Extra checks come with Pro and Agency</h2>
          <p className="mt-2 text-[15px] text-muted">Pro includes 15 full reports a month on any website, Agency 25. The free check on the home page stays available to everyone.</p>
          <div className="mt-4 flex gap-3"><Link href="/pricing" className="btn btn-primary">See plans</Link><Link href="/" className="btn">Run a free check</Link></div>
        </section>
      ) : (
        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="m-0 text-xl font-semibold">Check a website</h2>
            <span className="text-sm text-muted">
              {admin ? <>Admin · unlimited ({used} used this month)</> : <><strong className="text-ink">{left} of {limit}</strong> checks left this month · resets on the 1st</>}
            </span>
          </div>
          <AddBusinessForm compact endpoint="/api/checks" cta="Run full check" disabled={!admin && left === 0} />
          <p className="mb-0 mt-3 text-sm text-muted">10 questions on every AI we check, plus sources, website checks and copy-ready fixes. Takes about two minutes.</p>
        </section>
      )}

      {(checks ?? []).length > 0 && (
        <section className="card overflow-hidden">
          <h2 className="m-0 px-5 pt-5 text-lg font-semibold sm:px-6">Your checks</h2>
          <div className="mt-2">
            {(checks ?? []).map((b) => {
              const s = [...((b.scans as { id: string; status: string; score: number | null; created_at: string }[]) ?? [])].sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
              const running = s && ["queued", "running"].includes(s.status);
              return (
                <div key={b.id} className="flex flex-wrap items-center gap-3 border-t border-rule px-5 py-3.5 text-[15px] sm:px-6">
                  <span className="min-w-0 flex-[1_1_260px]">
                    <strong>{b.name}</strong>
                    <span className="block text-[13px] text-muted">{businessMeta(b)}{b.domain && <> · <span className="mono">{b.domain}</span></>} · {short(b.created_at)}</span>
                  </span>
                  <span className="w-20 text-[22px] font-semibold tracking-[-.03em]">{running ? <span className="text-sm font-normal text-muted">Checking…</span> : (s?.score ?? "–")}</span>
                  <Link href={`/app/b/${b.id}`} className="whitespace-nowrap font-medium no-underline">Open report →</Link>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}

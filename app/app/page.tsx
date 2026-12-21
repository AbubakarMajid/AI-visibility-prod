import Link from "next/link";
import { AddBusinessForm, AddBusinessToggle, KeepButton } from "@/components/businesses-client";
import { ScoreChart, Sparkline } from "@/components/score-chart";
import { ConfirmingPayment } from "@/components/unlock-modal";
import { getAccessPlan } from "@/lib/entitlements";
import { businessMeta } from "@/lib/pipeline/categories";
import { FULL_QUESTIONS } from "@/lib/pipeline/questions";
import type { Changes } from "@/lib/pipeline/diff";
import { isAdmin } from "@/lib/env";
import { CHECKS_PER_MONTH, getCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "My businesses · AI Visibility Report" };

type Row = { id: string; name: string; category: string; city: string; region: string | null; tracked: boolean; tracking_paused: boolean; next_scan_at: string | null; created_at: string; custom_questions: unknown };
type ScanRow = { id: string; business_id: string; kind: string; status: string; score: number | null; created_at: string; questions_hash: string | null };

const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "–");
const short = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function MyBusinesses({ searchParams }: PageProps<"/app">) {
  const sp = await searchParams;
  const user = (await getUser())!;
  const db = supabaseAdmin();
  const plan = await getAccessPlan(user);
  // One-off Checker reports live on /app/check, not here.
  const { data: bizRows } = await db.from("businesses").select("id, name, category, city, region, tracked, tracking_paused, next_scan_at, created_at, custom_questions").eq("owner_id", user.id).eq("is_check", false).order("created_at");
  const all = (bizRows ?? []) as Row[];
  const ids = all.map((b) => b.id);

  const { data: scanRows } = ids.length
    ? await db.from("scans").select("id, business_id, kind, status, score, created_at, questions_hash").in("business_id", ids).order("created_at")
    : { data: [] };
  const scans = (scanRows ?? []) as ScanRow[];
  const fullDone = (bid: string) => scans.filter((s) => s.business_id === bid && s.kind === "full" && ["done", "partial"].includes(s.status)).slice(-8);

  // Show the paid/tracked ones in the table; free checks are listed below.
  const tracked = all.filter((b) => b.tracked || fullDone(b.id).length > 0);
  const freeOnly = all.filter((b) => !tracked.includes(b));
  const paused = tracked.filter((b) => b.tracked && b.tracking_paused);
  const activeCount = tracked.filter((b) => b.tracked && !b.tracking_paused).length;
  const canAdd = plan.plan !== "free" && tracked.filter((b) => b.tracked).length < plan.businessLimit;

  const latestIds = tracked.map((b) => fullDone(b.id).at(-1)?.id).filter(Boolean) as string[];
  const { data: reports } = latestIds.length ? await db.from("reports").select("scan_id, changes, tasks").in("scan_id", latestIds) : { data: [] };
  const reportFor = (bid: string) => reports?.find((r) => r.scan_id === fullDone(bid).at(-1)?.id);

  const checksLimit = CHECKS_PER_MONTH[plan.plan];
  const checksUsed = checksLimit > 0 ? await getCounter(keys.checks(user.id)) : 0;
  const admin = isAdmin(user.email);

  // Chart: the first tracked business with history.
  const featured = tracked.find((b) => fullDone(b.id).length > 0) ?? null;
  let markers: { at: string; label: string }[] = [];
  let featuredTasksLeft: { left: number; total: number } | null = null;
  if (featured) {
    const { data: tp } = await db.from("task_progress").select("task_key, done_at").eq("business_id", featured.id);
    markers = (tp ?? [])
      .filter((t) => t.task_key.startsWith("source:"))
      .map((t) => ({ at: t.done_at, label: `Listed on ${t.task_key.slice(7)}` }));
    // Mark the scan where the questions changed, so a jump isn't read as progress.
    const hist = fullDone(featured.id);
    hist.forEach((s, i) => {
      if (i > 0 && s.questions_hash && hist[i - 1].questions_hash && s.questions_hash !== hist[i - 1].questions_hash) markers.push({ at: s.created_at, label: "Questions changed" });
    });
    const tasks = (reportFor(featured.id)?.tasks ?? []) as { key: string }[];
    const doneKeys = new Set((tp ?? []).map((t) => t.task_key));
    featuredTasksLeft = { left: tasks.filter((t) => !doneKeys.has(t.key)).length, total: tasks.length };
  }
  const featuredChanges = featured ? (reportFor(featured.id)?.changes as Changes | null) : null;

  if (sp.paid === "1" && plan.plan === "free") {
    return <main className="mx-auto max-w-[640px] px-4 pt-16"><div className="card p-6"><ConfirmingPayment /></div></main>;
  }

  if (all.length === 0 || (tracked.length === 0 && plan.plan !== "free")) {
    return <EmptyState plan={plan.plan} limit={plan.businessLimit} freeOnly={freeOnly} />;
  }

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-20 pt-10 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[36px] font-semibold tracking-[-.04em] sm:text-[44px]">My businesses</h1>
          <p className="mt-2 text-sm text-muted">
            {plan.plan === "free" ? "Free plan · checks aren’t tracked weekly" : `${activeCount} of ${plan.businessLimit} tracked · re-scanned every week · email alerts for score drops and new competitors`}
            {(checksLimit > 0 || admin) && <> · Extra checks: <strong className="text-ink">{admin ? "unlimited" : `${Math.max(0, checksLimit - checksUsed)} of ${checksLimit}`}</strong> left this month · <Link href="/app/check">Checker →</Link></>}
          </p>
        </div>
        {canAdd && <AddBusinessToggle />}
      </div>

      {plan.status === "past_due" && (
        <div className="rounded-[18px] border-2 border-ink bg-white px-4 py-3 text-[15px]"><strong>× Your last payment didn’t go through.</strong> Your reports stay open while Paddle retries. <Link href="/app/billing">Update your card →</Link></div>
      )}

      {paused.length > 0 && activeCount < plan.businessLimit && (
        <section className="card p-5 sm:p-6">
          <h2 className="m-0 text-xl font-semibold">Choose which business to keep tracking</h2>
          <p className="mt-1 text-[15px] text-muted">
            Your plan now tracks {plan.businessLimit} {plan.businessLimit === 1 ? "business" : "businesses"}, so weekly scans are paused. The others keep their reports and history, and resume if you upgrade again.
          </p>
          {paused.map((b) => (
            <div key={b.id} className="flex items-center justify-between gap-3 border-t border-rule py-3">
              <span><strong>{b.name}</strong> <span className="text-sm text-muted">· {businessMeta(b)}</span></span>
              <KeepButton businessId={b.id} />
            </div>
          ))}
        </section>
      )}

      {tracked.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="eyebrow text-[11px]">
                {["Business", "Score", "Last 8 weeks", "Since last week", "Next scan", ""].map((h) => <th key={h} className="px-5 py-3.5 font-normal">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {tracked.map((b) => {
                const hist = fullDone(b.id);
                const ch = reportFor(b.id)?.changes as Changes | null;
                const running = scans.some((s) => s.business_id === b.id && s.kind === "full" && ["queued", "running"].includes(s.status));
                return (
                  <tr key={b.id} className="border-t border-rule">
                    <td className="px-5 py-4"><strong className="block">{b.name}</strong><span className="text-[13px] text-muted">{businessMeta(b)}</span></td>
                    <td className="px-5 py-4 text-[26px] font-semibold tracking-[-.03em]">{hist.at(-1)?.score ?? "–"}</td>
                    <td className="px-5 py-4"><Sparkline values={hist.map((s) => s.score ?? 0)} />{hist.length < 3 && hist[0] && <span className="block text-[11px] text-muted">Tracking since {short(hist[0].created_at)}</span>}</td>
                    <td className="px-5 py-4"><ChangeCell ch={ch} running={running} /></td>
                    <td className="mono px-5 py-4 text-[13px]">{!b.tracked ? "Stopped" : b.tracking_paused ? "Paused" : day(b.next_scan_at)}</td>
                    <td className="px-5 py-4 text-right">
                      <span className="flex flex-col items-end gap-1">
                        <Link href={`/app/b/${b.id}`} className="whitespace-nowrap font-medium no-underline">Open report →</Link>
                        <Link href={`/app/b/${b.id}/questions`} className="whitespace-nowrap text-[13px] text-muted no-underline hover:text-ink">Questions ({Array.isArray(b.custom_questions) ? b.custom_questions.length : FULL_QUESTIONS})</Link>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {featured && (
        <div className="grid gap-6 lg:grid-cols-[1.7fr_1fr]">
          <section className="card p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 text-[22px] font-semibold tracking-[-.03em]">{featured.name} · score history</h2>
              <span className="eyebrow text-[11px]">Weekly · 20 answers per scan</span>
            </div>
            <ScoreChart points={fullDone(featured.id).map((s) => ({ score: s.score ?? 0, at: s.created_at }))} markers={markers} />
            <p className="mb-0 mt-3 text-[13px] text-muted">Fixes usually take a few weeks to show up in AI answers. Scores move a few points between scans even when nothing changed.</p>
          </section>
          <section>
            <div className="eyebrow mb-3 text-[11px]">What changed{fullDone(featured.id).length > 1 ? ` since ${short(fullDone(featured.id).at(-2)!.created_at)}` : ""}</div>
            <div className="card overflow-hidden">
              {featuredChanges?.previous_score != null ? (
                <>
                  {featuredChanges.gained.slice(0, 3).map((g) => <Item key={"g" + g.question + g.engine}><span className="font-semibold text-blue">✓ Gained</span> a mention: “{g.question}” on {eng(g.engine)}</Item>)}
                  {featuredChanges.lost.slice(0, 2).map((g) => <Item key={"l" + g.question + g.engine}><strong>Lost</strong> a mention: “{g.question}” on {eng(g.engine)}</Item>)}
                  {featuredChanges.new_competitors.map((c) => <Item key={"c" + c}><strong>× New competitor:</strong> {c} is now in the top 5</Item>)}
                  {!featuredChanges.gained.length && !featuredChanges.lost.length && !featuredChanges.new_competitors.length && <Item>No change in which questions name you.</Item>}
                </>
              ) : (
                <Item>Changes appear after the second weekly check.</Item>
              )}
              {featuredTasksLeft && featuredTasksLeft.left > 0 && (
                <Item><strong>! {featuredTasksLeft.left} of {featuredTasksLeft.total}</strong> tasks this week still to do · <Link href={`/app/b/${featured.id}`}>Open plan</Link></Item>
              )}
            </div>
          </section>
        </div>
      )}

      {freeOnly.length > 0 && (
        <section className="card p-5 sm:p-6">
          <h2 className="m-0 text-lg font-semibold">Free checks</h2>
          {freeOnly.map((b) => {
            const s = scans.filter((x) => x.business_id === b.id && x.kind === "free").at(-1);
            return (
              <div key={b.id} className="flex items-center justify-between gap-3 border-t border-rule py-3 text-[15px]">
                <span><strong>{b.name}</strong> <span className="text-sm text-muted">· {businessMeta(b)} · score {s?.score ?? "–"}</span></span>
                {s && <Link href={`/r/${s.id}`} className="no-underline">Open →</Link>}
              </div>
            );
          })}
        </section>
      )}
    </main>
  );
}

function EmptyState({ plan, limit, freeOnly }: { plan: string; limit: number; freeOnly: Row[] }) {
  return (
    <main className="mx-auto grid max-w-[1040px] gap-8 px-4 pb-20 pt-12 sm:px-8 md:grid-cols-[1.3fr_1fr]">
      <section className="card p-6 sm:p-8">
        <h1 className="m-0 text-[34px] font-semibold leading-tight tracking-[-.04em] sm:text-[40px]">Add your business <span className="accent text-blue">to start tracking.</span></h1>
        {plan === "free" ? (
          <>
            <p className="mt-3 text-[15px] text-muted">Tracking comes with Pro. Run a free check first, then unlock the full report from your results.</p>
            <div className="mt-5 flex gap-3"><Link href="/" className="btn btn-primary">Run a free check</Link><Link href="/pricing" className="btn">See plans</Link></div>
            {freeOnly.length > 0 && <p className="mt-5 text-sm text-muted">Your free checks: {freeOnly.map((b) => b.name).join(", ")}.</p>}
          </>
        ) : (
          <>
            <p className="mb-5 mt-3 text-[15px] text-muted">We’ll run your first full check now, then re-check every week and email you when something changes.</p>
            <AddBusinessForm />
            <p className="mt-4 text-sm text-muted">Your plan includes {limit} {limit === 1 ? "business" : "businesses"}{limit === 1 && <> · <Link href="/pricing">Need more? Agency tracks 5</Link></>}</p>
          </>
        )}
      </section>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {[["Full check now", "10 questions your customers ask, on every AI we check."], ["Your first 5 fixes", "Written for you, ready to paste."], ["A re-check every week", "Your score and changes, emailed."]].map(([t, d]) => (
          <li key={t} className="rounded-[20px] border border-rule bg-white p-5"><strong className="block">{t}</strong><span className="text-sm text-muted">{d}</span></li>
        ))}
      </ul>
    </main>
  );
}

function ChangeCell({ ch, running }: { ch: Changes | null; running: boolean }) {
  if (running) return <span className="text-muted">Checking now…</span>;
  if (!ch || ch.previous_score == null) return <span className="text-muted">First week</span>;
  const d = ch.score_delta ?? 0;
  const bits: string[] = [];
  if (ch.gained.length) bits.push(`gained ${ch.gained.length} mention${ch.gained.length > 1 ? "s" : ""}`);
  if (ch.new_competitors.length) bits.push("new competitor");
  if (!d && !bits.length) return <span className="text-muted">No change</span>;
  return <span className={d > 0 ? "font-medium text-blue" : "font-medium"}>{d > 0 ? "↑" : d < 0 ? "↓" : "→"} {Math.abs(d)}{bits.length ? ` · ${bits.join(" · ")}` : ""}</span>;
}

function Item({ children }: { children: React.ReactNode }) {
  return <div className="border-b border-rule px-4 py-3.5 text-[14px] leading-snug last:border-0">{children}</div>;
}
const eng = (e: string) => (e === "chatgpt" ? "ChatGPT" : "Gemini");

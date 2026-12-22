import Link from "next/link";
import { AddBusinessCard, KeepButton } from "@/components/businesses-client";
import { EmptyState, type FreeCheck } from "@/components/empty-dashboard";
import { ScoreRing, StatTile, ThisWeek, TrendArea, icons, type FeedItem } from "@/components/dashboard-bits";
import { ConfirmingPayment } from "@/components/confirming-payment";
import { accessPlanFor, profileNameFor } from "@/lib/request-cache";
import { businessMeta } from "@/lib/pipeline/categories";
import type { Changes } from "@/lib/pipeline/diff";
import { isAdmin } from "@/lib/env";
import { CHECKS_PER_MONTH, getCounter, keys } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "My businesses · Shortlisted" };

type Row = { id: string; name: string; category: string; city: string; region: string | null; tracked: boolean; tracking_paused: boolean; next_scan_at: string | null; created_at: string; custom_questions: unknown };
type ScanRow = { id: string; business_id: string; kind: string; status: string; score: number | null; created_at: string; questions_hash: string | null };

const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "–");
const short = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function MyBusinesses({ searchParams }: PageProps<"/app">) {
  const sp = await searchParams;
  const user = (await getUser())!;
  const db = supabaseAdmin();
  // Round 1, all at once: plan, businesses with their scans (one query), checks used, name.
  const [plan, bizRes, checksUsedRaw, profileName] = await Promise.all([
    accessPlanFor(user.id, user.email),
    db
      .from("businesses")
      .select("id, name, category, city, region, tracked, tracking_paused, next_scan_at, created_at, custom_questions, scans(id, business_id, kind, status, score, created_at, questions_hash)")
      .eq("owner_id", user.id)
      .eq("is_check", false) // one-off Checker reports live on /app/check
      .order("created_at")
      .order("created_at", { referencedTable: "scans" }),
    getCounter(keys.checks(user.id)),
    profileNameFor(user.id),
  ]);
  const withScans = (bizRes.data ?? []) as (Row & { scans: ScanRow[] })[];
  const all: Row[] = withScans.map(({ scans: _s, ...b }) => b);
  const scanRows = withScans.flatMap((b) => b.scans ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const scans = (scanRows ?? []) as ScanRow[];
  const fullDone = (bid: string) => scans.filter((s) => s.business_id === bid && s.kind === "full" && ["done", "partial"].includes(s.status)).slice(-8);

  // Show the paid/tracked ones in the table; free checks are listed below.
  // Cards show businesses on weekly tracking (paused ones too). Stopped or
  // replaced ones keep their history in Profile → Businesses.
  const tracked = all.filter((b) => b.tracked);
  const stopped = all.filter((b) => !b.tracked && fullDone(b.id).length > 0);
  const freeOnly = all.filter((b) => !b.tracked && fullDone(b.id).length === 0);
  const paused = tracked.filter((b) => b.tracked && b.tracking_paused);
  const activeCount = tracked.filter((b) => b.tracked && !b.tracking_paused).length;
  const canAdd = plan.plan !== "free" && tracked.filter((b) => b.tracked).length < plan.businessLimit;

  const latestIds = tracked.map((b) => fullDone(b.id).at(-1)?.id).filter(Boolean) as string[];
  const checksLimit = CHECKS_PER_MONTH[plan.plan];
  const checksUsed = checksLimit > 0 ? checksUsedRaw : 0;
  const admin = isAdmin(user.email);

  // Round 2, both at once: latest reports and fix progress for the cards.
  const trackedIds = tracked.map((b) => b.id);
  const [{ data: reports }, { data: tp }, { count: watching }] = await Promise.all([
    latestIds.length ? db.from("reports").select("scan_id, changes, tasks").in("scan_id", latestIds) : Promise.resolve({ data: [] as { scan_id: string; changes: unknown; tasks: unknown }[] }),
    trackedIds.length ? db.from("task_progress").select("business_id, task_key").in("business_id", trackedIds).in("status", ["done", "skipped"]) : Promise.resolve({ data: [] as { business_id: string; task_key: string }[] }),
    trackedIds.length ? db.from("watched_competitors").select("id", { count: "exact", head: true }).in("business_id", trackedIds) : Promise.resolve({ count: 0 }),
  ]);
  const reportFor = (bid: string) => reports?.find((r) => r.scan_id === fullDone(bid).at(-1)?.id);
  const fixesLeft = (bid: string) => {
    const handled = new Set((tp ?? []).filter((t) => t.business_id === bid).map((t) => t.task_key));
    return ((reportFor(bid)?.tasks ?? []) as { key: string }[]).filter((t) => !handled.has(t.key)).length;
  };

  // Summary strip and "This week" feed, from data already loaded.
  const scored = tracked.map((b) => fullDone(b.id).at(-1)?.score).filter((v): v is number => v != null);
  const avg = scored.length ? Math.round(scored.reduce((a, v) => a + v, 0) / scored.length) : null;
  const deltas = tracked.map((b) => (reportFor(b.id)?.changes as Changes | null)?.score_delta).filter((v): v is number => v != null);
  const avgDelta = deltas.length ? Math.round(deltas.reduce((a, v) => a + v, 0) / deltas.length) : null;
  const totalFixes = tracked.reduce((a, b) => a + fixesLeft(b.id), 0);
  const soonest = tracked.filter((b) => b.tracked && !b.tracking_paused && b.next_scan_at).map((b) => b.next_scan_at!).sort()[0] ?? null;
  const feed: FeedItem[] = tracked.flatMap((b) => {
    const ch = reportFor(b.id)?.changes as Changes | null;
    if (!ch || ch.previous_score == null) return [];
    const href = `/app/b/${b.id}`, who = b.name, out: FeedItem[] = [];
    const d = ch.score_delta ?? 0;
    if (d) out.push({ tone: d > 0 ? "up" : "down", text: <>Score {d > 0 ? "up" : "down"} {Math.abs(d)} points to <strong>{ch.previous_score + d}</strong></>, who, href });
    for (const g of ch.gained.slice(0, 2)) out.push({ tone: "up", text: <>Newly named for “{g.question}”</>, who, href: `${href}?tab=questions` });
    for (const l of ch.lost.slice(0, 1)) out.push({ tone: "down", text: <>No longer named for “{l.question}”</>, who, href: `${href}?tab=questions` });
    if (ch.new_competitors.length) out.push({ tone: "info", text: <>New competitor: {ch.new_competitors[0]}{ch.new_competitors.length > 1 && ` +${ch.new_competitors.length - 1} more`}</>, who, href: `${href}?tab=competitors` });
    return out;
  }).slice(0, 6);

  if (sp.paid === "1" && plan.plan === "free") {
    return <main className="mx-auto max-w-[640px] px-4 pt-16"><div className="card p-6"><ConfirmingPayment /></div></main>;
  }

  if (all.length === 0 || (tracked.length === 0 && plan.plan !== "free")) {
    const freeChecks: FreeCheck[] = freeOnly
      .map((b) => {
        const f = scans.filter((x) => x.business_id === b.id && x.kind === "free").at(-1);
        return { id: b.id, name: b.name, meta: businessMeta(b), score: f?.score ?? null, scanId: f?.id ?? null, done: !!f && ["done", "partial"].includes(f.status), at: f?.created_at ?? b.created_at };
      })
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ at: _at, ...c }) => c);
    return <EmptyState plan={plan.plan} limit={plan.businessLimit} freeChecks={freeChecks} name={profileName} />;
  }

  return (
    <main className="relative isolate mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-20 pt-10 sm:px-8">
      <div className="grid-bg pointer-events-none absolute inset-x-0 top-0 -z-10 h-[340px] opacity-70" aria-hidden />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 text-[36px] font-semibold tracking-[-.04em] sm:text-[44px]">My businesses</h1>
          <p className="mt-2 text-sm text-muted">
            {plan.plan === "free" ? "Free plan · checks aren’t tracked weekly" : `${activeCount} of ${plan.businessLimit} tracked · re-scanned every week · email alerts for score drops and new competitors`}
            {(checksLimit > 0 || admin) && <> · Extra checks: <strong className="text-ink">{admin ? "unlimited" : `${Math.max(0, checksLimit - checksUsed)} of ${checksLimit}`}</strong> left this month · <Link href="/app/check">Checker →</Link></>}
          </p>
        </div>
      </div>

      {tracked.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile icon={icons.score} label={tracked.length > 1 ? "Average score" : "Visibility score"} value={avg ?? "–"} note={avgDelta ? `${avgDelta > 0 ? "↑" : "↓"} ${Math.abs(avgDelta)}` : undefined} />
          <StatTile icon={icons.fixes} label="Fixes to do" value={totalFixes} />
          <StatTile icon={icons.eye} label="Competitors watched" value={watching ?? 0} />
          <StatTile icon={icons.clock} label="Next scan" value={soonest ? day(soonest) : "–"} />
        </div>
      )}

      {plan.status === "past_due" && (
        <div className="rounded-[18px] border-2 border-ink bg-white px-4 py-3 text-[15px]"><strong>× Your last payment didn’t go through.</strong> Your reports stay open while Paddle retries. <Link href="/app/profile/billing">Update your card →</Link></div>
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

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]">
      <div className="grid gap-5 sm:grid-cols-2">
        {tracked.map((b) => {
          const hist = fullDone(b.id);
          const ch = reportFor(b.id)?.changes as Changes | null;
          const running = scans.some((s) => s.business_id === b.id && s.kind === "full" && ["queued", "running"].includes(s.status));
          const left = fixesLeft(b.id);
          return (
            <Link key={b.id} href={`/app/b/${b.id}`} className="card group flex flex-col gap-4 p-5 text-ink no-underline transition-shadow hover:shadow-[0_6px_24px_rgba(11,13,18,.08)] sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <strong className="block truncate text-[18px] tracking-[-.02em]">{b.name}</strong>
                  <span className="block truncate text-[13px] text-muted">{businessMeta(b)}</span>
                </div>
                <span className="text-muted transition-transform group-hover:translate-x-0.5" aria-hidden>→</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <ScoreRing score={hist.at(-1)?.score ?? null} />
                <TrendArea points={hist.map((s) => ({ score: s.score ?? 0, at: s.created_at }))} />
              </div>
              <div className="flex flex-wrap gap-1.5 text-[12px]">
                <ChangePill ch={ch} running={running} />
                {left > 0 && <span className="rounded-full bg-[#F2F4F7] px-2.5 py-1 font-semibold">{left} fix{left === 1 ? "" : "es"} to do</span>}
                {ch?.new_competitors.length ? <span className="pill-no">New competitor</span> : null}
              </div>
              <div className="mono mt-auto border-t border-rule pt-3 text-[12px] text-muted">
                {b.tracking_paused ? "Weekly scans paused" : `Next scan ${day(b.next_scan_at)}`}
                {hist[0] && hist.length < 3 && <> · since {short(hist[0].created_at)}</>}
              </div>
            </Link>
          );
        })}
        {plan.plan !== "free" && <AddBusinessCard canAdd={canAdd} used={activeCount} limit={plan.businessLimit} />}
      </div>
      <ThisWeek items={feed} />
      </div>

      {stopped.length > 0 && (
        <p className="m-0 text-[13px] text-muted">
          {stopped.length} {stopped.length === 1 ? "business is" : "businesses are"} no longer tracked: {stopped.map((b) => b.name).join(", ")}. Their reports are in <Link href="/app/profile/businesses">Profile → Businesses</Link>.
        </p>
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

function ChangePill({ ch, running }: { ch: Changes | null; running: boolean }) {
  if (running) return <span className="rounded-full bg-tint px-2.5 py-1 font-semibold text-blue">Checking now…</span>;
  if (!ch || ch.previous_score == null) return <span className="rounded-full bg-[#F2F4F7] px-2.5 py-1 text-muted">First week</span>;
  const d = ch.score_delta ?? 0;
  if (!d) return <span className="rounded-full bg-[#F2F4F7] px-2.5 py-1 text-muted">No change this week</span>;
  return <span className={`rounded-full px-2.5 py-1 font-semibold ${d > 0 ? "bg-tint text-blue" : "bg-ink text-white"}`}>{d > 0 ? "↑" : "↓"} {Math.abs(d)} this week</span>;
}

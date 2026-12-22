import Link from "next/link";
import { Meter, Panel } from "@/components/profile-ui";
import { accessPlanFor } from "@/lib/request-cache";
import { firstFullIds, loadUserScans, scanType } from "@/lib/profile-data";
import { CHECKS_PER_MONTH, getCounter, keys, trackingAllowance } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default async function Usage() {
  const user = (await getUser())!;
  const plan = await accessPlanFor(user.id, user.email);
  const paid = plan.plan !== "free";
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const sixAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const [checksUsed, allowance, tracked, { biz, scans }] = await Promise.all([
    getCounter(keys.checks(user.id)),
    paid ? trackingAllowance(user.id, plan) : null,
    supabaseAdmin().from("businesses").select("id", { count: "exact", head: true }).eq("owner_id", user.id).eq("tracked", true).eq("tracking_paused", false).eq("is_check", false),
    loadUserScans(user.id, sixAgo.toISOString()),
  ]);
  const unlimited = plan.admin;
  const resets = nextMonth.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  const firsts = firstFullIds(scans);

  // Per-month activity for the last six months.
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const byMonth = new Map(months.map((m) => [m, { reports: 0, free: 0, answers: 0 }]));
  for (const s of scans) {
    const row = byMonth.get(s.created_at.slice(0, 7));
    if (!row) continue;
    if (s.kind === "free") row.free++;
    else row.reports++;
    row.answers += s.completed;
  }
  const thisMonth = byMonth.get(months[0])!;
  const typeCounts = new Map<string, number>();
  for (const s of scans) if (s.created_at >= monthStart.toISOString()) typeCounts.set(scanType(s, biz.get(s.business_id), firsts), (typeCounts.get(scanType(s, biz.get(s.business_id), firsts)) ?? 0) + 1);

  return (
    <>
      <Panel title="This month" desc={`Limits reset on ${resets}.`} aside={unlimited ? <span className="rounded-full bg-tint px-2.5 py-1 text-[12px] font-semibold text-blue">Admin · no limits</span> : null}>
        {!paid ? (
          <p className="m-0 text-[14px] text-muted">You’re on the free plan: free checks only, up to 3 a day. <Link href="/app/profile/billing">See plans →</Link></p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2">
            <Meter label="Tracked businesses" used={tracked.count ?? 0} limit={plan.businessLimit} note="Weekly re-scans included." />
            <Meter label="Checker reports" used={checksUsed} limit={unlimited ? null : CHECKS_PER_MONTH[plan.plan]} note={unlimited ? "Unlimited for admins." : "One-off full reports for any website."} />
            <Meter label="Business changes" used={allowance?.used ?? 0} limit={unlimited ? null : allowance?.allowed ?? 0} note={`Starting to track a business: your slots plus ${allowance?.swaps ?? 0} swaps.`} />
          </div>
        )}
        <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 border-t border-rule pt-5 text-[14px]">
          <span className="eyebrow text-[11px]">Scans run this month</span>
          {([["Full report", "First full reports"], ["Re-scan", "Re-scans"], ["Checker report", "Checker scans"], ["Free check", "Free checks"]] as const).map(([t, l]) => (
            <span key={t}><span className="text-muted">{l}</span> <strong className="ml-1">{typeCounts.get(t) ?? 0}</strong></span>
          ))}
          <span title="Every question asked to every AI assistant, across all your scans."><span className="text-muted">AI answers read</span> <strong className="ml-1">{thisMonth.answers}</strong></span>
        </div>
      </Panel>

      <Panel title="Last 6 months" desc={<>Every scan is listed in <Link href="/app/profile/history">History</Link>.</>}>
        <div className="-mx-6 overflow-x-auto sm:-mx-7">
          <table className="w-full min-w-[480px] border-collapse text-left text-[14px]">
            <thead><tr className="eyebrow text-[11px]">{["Month", "Reports", "Free checks", "AI answers"].map((h) => <th key={h} className="px-6 py-3 font-normal sm:px-7">{h}</th>)}</tr></thead>
            <tbody>
              {months.map((m) => {
                const r = byMonth.get(m)!;
                return (
                  <tr key={m} className="border-t border-rule">
                    <td className="px-6 py-3 sm:px-7">{monthLabel(m)}</td>
                    <td className="mono px-6 py-3 text-[13px] sm:px-7">{r.reports}</td>
                    <td className="mono px-6 py-3 text-[13px] sm:px-7">{r.free}</td>
                    <td className="mono px-6 py-3 text-[13px] sm:px-7">{r.answers}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

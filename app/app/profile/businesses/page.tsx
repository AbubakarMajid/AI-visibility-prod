import Link from "next/link";
import { AddBusinessToggle, TrackButton } from "@/components/businesses-client";
import { Panel } from "@/components/profile-ui";
import { TrackedActions } from "@/components/settings-client";
import { accessPlanFor } from "@/lib/request-cache";
import { businessMeta } from "@/lib/pipeline/categories";
import { trackingAllowance } from "@/lib/rate-limit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const day = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : "–");

type Row = {
  id: string; name: string; domain: string; category: string; city: string | null; region: string | null;
  tracked: boolean; tracking_paused: boolean; next_scan_at: string | null;
};

export default async function Businesses() {
  const user = (await getUser())!;
  const db = supabaseAdmin();
  const [plan, bizRes] = await Promise.all([
    accessPlanFor(user.id, user.email),
    db.from("businesses").select("id, name, domain, category, city, region, tracked, tracking_paused, next_scan_at").eq("owner_id", user.id).eq("is_check", false).order("created_at"),
  ]);
  const all = (bizRes.data ?? []) as Row[];
  const tracked = all.filter((b) => b.tracked);
  const untrackedIds = all.filter((b) => !b.tracked).map((b) => b.id);
  // "Stopped" = was tracked once (has a full report); plain free checks aren't listed here.
  const paid = plan.plan !== "free";
  const [{ data: fullRows }, allowance] = await Promise.all([
    untrackedIds.length
      ? db.from("scans").select("business_id").eq("kind", "full").in("business_id", untrackedIds)
      : Promise.resolve({ data: [] as { business_id: string }[] }),
    paid ? trackingAllowance(user.id, plan) : Promise.resolve(null),
  ]);
  const hadFull = new Set((fullRows ?? []).map((r) => r.business_id));
  const stopped = all.filter((b) => !b.tracked && hadFull.has(b.id));
  const slotsFree = Math.max(0, plan.businessLimit - tracked.length);
  const canStart = !!allowance && allowance.left > 0;
  const swapsText = plan.admin
    ? "Admin: no swap limit."
    : allowance
      ? `${Number.isFinite(allowance.left) ? allowance.left : "∞"} business change${allowance.left === 1 ? "" : "s"} left this month (your ${plan.businessLimit} slot${plan.businessLimit === 1 ? "" : "s"} + ${allowance.swaps} swaps).`
      : "";

  return (
    <>
      <Panel
        title="Tracked businesses"
        desc="Each one gets a full report now and a fresh scan every week."
        aside={paid ? <span className="text-sm text-muted">{tracked.length} of {plan.businessLimit} slots used</span> : null}
      >
        {!paid ? (
          <p className="m-0 text-[15px] text-muted">Tracking comes with Pro: a weekly re-scan, score history and alerts. <Link href="/app/profile/billing">See plans →</Link></p>
        ) : (
          <>
            <p className="m-0 text-[14px] text-muted">
              {swapsText} Need a one-off look at another site? Use the <Link href="/app/check">Checker</Link>.
            </p>
            {tracked.length === 0 && <p className="m-0 text-[15px]">You’re not tracking any business yet.</p>}
            <ul className="m-0 flex list-none flex-col p-0">
              {tracked.map((b) => (
                <li key={b.id} className="flex flex-col gap-3 border-t border-rule py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link href={`/app/b/${b.id}`} className="text-[17px] font-semibold text-ink no-underline hover:underline">{b.name}</Link>
                      <div className="text-[13px] text-muted">{[b.domain, businessMeta(b)].filter(Boolean).join(" · ")}</div>
                    </div>
                    <span className="mono text-[13px] text-muted">{b.tracking_paused ? "Paused (over plan limit)" : `Next scan ${day(b.next_scan_at)}`}</span>
                  </div>
                  <TrackedActions
                    biz={{ id: b.id, name: b.name, category: b.category, cityText: [b.city, b.region].filter((x) => x && x.trim()).join(", "), local: !!b.city?.trim() }}
                    canReplace={canStart}
                    replaceNote={plan.admin ? "" : "This uses one of this month’s swaps."}
                  />
                </li>
              ))}
            </ul>
            {slotsFree > 0 && (canStart ? <div className="flex flex-col items-start"><AddBusinessToggle /></div> : <p className="m-0 text-sm font-semibold">No business changes left this month. You can add another on the 1st.</p>)}

            {stopped.length > 0 && (
              <div className="flex flex-col gap-1 border-t border-rule pt-4">
                <div className="eyebrow text-[11px]">No longer tracked</div>
                <p className="m-0 text-[13px] text-muted">Reports and history are kept. Tracking one again runs a fresh full report and uses a slot.</p>
                {stopped.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                    <span><Link href={`/app/b/${b.id}`} className="font-semibold text-ink no-underline hover:underline">{b.name}</Link> <span className="text-[13px] text-muted">· {b.domain}</span></span>
                    {slotsFree > 0 && canStart && <TrackButton businessId={b.id} label="Track again" small />}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Panel>

    </>
  );
}

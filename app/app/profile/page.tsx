import { AlertToggles } from "@/components/billing-client";
import { DeleteAccount } from "@/components/profile-client";
import { Panel } from "@/components/profile-ui";
import { NameForm } from "@/components/settings-client";
import { getUserPlan } from "@/lib/entitlements";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getUser } from "@/lib/supabase/server";

const long = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export default async function Account() {
  const user = (await getUser())!;
  const [profile, plan] = await Promise.all([
    supabaseAdmin().from("profiles").select("full_name, alert_score_drop, alert_new_competitor, alert_weekly_summary, created_at").eq("id", user.id).maybeSingle(),
    getUserPlan(user.id),
  ]);
  const p = profile.data;
  return (
    <>
      <Panel title="Account" desc={p?.created_at ? `Member since ${long(p.created_at)}` : undefined}>
        <NameForm initial={p?.full_name ?? ""} />
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-rule pt-5">
          <div className="text-[14px]">
            <div className="text-sm font-semibold">Email</div>
            <div className="mt-1">{user.email}</div>
            <div className="mt-1 text-[13px] text-muted">Sign-in links, alerts and receipts go here.</div>
          </div>
          <form action="/auth/signout" method="post"><button className="btn btn-sm">Sign out</button></form>
        </div>
      </Panel>

      <Panel title="Email alerts" desc="Sent after each weekly scan of a tracked business.">
        <AlertToggles initial={{ alert_score_drop: p?.alert_score_drop ?? true, alert_new_competitor: p?.alert_new_competitor ?? true, alert_weekly_summary: p?.alert_weekly_summary ?? false }} />
      </Panel>

      <Panel title="Delete account" desc="Permanently remove your account and everything in it." danger>
        <DeleteAccount email={user.email ?? ""} hasPlan={plan.plan !== "free"} />
      </Panel>
    </>
  );
}

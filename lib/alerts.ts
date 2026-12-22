import "server-only";
import { Resend } from "resend";
import { env } from "@/lib/env";
import { alertReasons, type Changes } from "@/lib/pipeline/diff";
import { competitorMoves } from "@/lib/competitor-watch";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { confirmedFixes } from "@/lib/fix-tracker";
import { loadCompetitorWatch, loadFixes } from "@/lib/views";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * After a weekly full scan: email the owner only when their alerts allow it —
 * score fell 5+ points, a new competitor reached the top 5, or the opt-in
 * weekly summary. Sent at most once per scan.
 */
export async function sendScanAlert(scanId: string): Promise<"sent" | "skipped"> {
  const db = supabaseAdmin();
  const { data: report } = await db.from("reports").select("changes, alerted_at").eq("scan_id", scanId).maybeSingle();
  if (!report || report.alerted_at || !report.changes) return "skipped";
  const changes = report.changes as Changes;
  if (changes.previous_score == null) return "skipped"; // first full scan, nothing to compare

  const { data: scan } = await db.from("scans").select("score, business_id").eq("id", scanId).single();
  const { data: biz } = await db.from("businesses").select("id, name, aliases, owner_id").eq("id", scan!.business_id).single();
  if (!biz?.owner_id) return "skipped";
  const { data: profile } = await db.from("profiles").select("email, alert_score_drop, alert_new_competitor, alert_weekly_summary").eq("id", biz.owner_id).single();
  if (!profile) return "skipped";

  const why = alertReasons(changes);
  const moves = await loadCompetitorWatch({ id: biz.id, name: biz.name, aliases: (biz.aliases ?? []) as string[] }, 2)
    .then((w) => competitorMoves(w.result))
    .catch(() => [] as string[]);
  // Fixes marked done before the previous weekly scan were already reported, so only newer ones count.
  const { data: prevScan } = await db.from("scans").select("created_at").eq("business_id", biz.id).eq("kind", "full").in("status", ["done", "partial"]).neq("id", scanId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const confirmed = await loadFixes(biz.id)
    .then((r) => confirmedFixes(r.fixes).filter((f) => !prevScan || (f.doneAt ?? "") > (prevScan.created_at as string)))
    .catch(() => []);
  const send =
    (why.scoreDrop && profile.alert_score_drop) ||
    ((why.newCompetitor || moves.length > 0) && profile.alert_new_competitor) ||
    profile.alert_weekly_summary;
  // Claim first so a retry never double-sends.
  const claim = await db.from("reports").update({ alerted_at: new Date().toISOString() }).eq("scan_id", scanId).is("alerted_at", null).select("scan_id");
  if (!send || !claim.data?.length) return "skipped";

  const url = `${env("NEXT_PUBLIC_SITE_URL")}/app/b/${biz.id}`;
  const lines: string[] = [];
  if (changes.score_delta != null) lines.push(`Score: ${changes.previous_score} → ${scan!.score} (${changes.score_delta >= 0 ? "+" : ""}${changes.score_delta})`);
  if (changes.new_competitors.length) lines.push(`New in the top 5: ${changes.new_competitors.join(", ")}`);
  for (const m of moves) lines.push(`Competitor watch: ${m}`);
  if (confirmed.length) lines.push(`Fixes confirmed this week: ${confirmed.map((f) => f.title).slice(0, 3).join("; ")}`);
  if (changes.gained.length) lines.push(`Now named for: ${changes.gained.map((g) => `“${g.question}”`).slice(0, 3).join(", ")}`);
  if (changes.lost.length) lines.push(`No longer named for: ${changes.lost.map((g) => `“${g.question}”`).slice(0, 3).join(", ")}`);

  const subject = why.scoreDrop
    ? `${biz.name}: AI visibility fell ${Math.abs(changes.score_delta!)} points`
    : moves.length
      ? `${biz.name}: ${moves[0]}`
      : why.newCompetitor
        ? `${biz.name}: a new competitor is being recommended`
      : `${biz.name}: your weekly AI visibility check`;

  await new Resend(env("RESEND_API_KEY")).emails.send({
    from: env("ALERTS_FROM_EMAIL").includes("<") ? env("ALERTS_FROM_EMAIL") : `Shortlisted <${env("ALERTS_FROM_EMAIL")}>`,
    to: profile.email,
    subject,
    text: `${lines.join("\n")}\n\nSee what changed: ${url}\nEvery question, week by week: ${url}?tab=questions\n\nEstimated from live AI answers. Change alerts in your Profile.`,
    html: `<div style="font-family:Arial,sans-serif;color:#0B0D12;font-size:15px;line-height:1.6">${lines.map((l) => `<p style="margin:0 0 8px">${esc(l)}</p>`).join("")}<p><a href="${url}" style="color:#3452FF">See what changed →</a> &nbsp;·&nbsp; <a href="${url}?tab=questions" style="color:#3452FF">Every question, week by week</a></p><p style="color:#5C6370;font-size:13px">Estimated from live AI answers. Change alerts in your Profile.</p></div>`,
  });
  return "sent";
}

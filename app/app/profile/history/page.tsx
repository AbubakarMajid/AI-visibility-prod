import Link from "next/link";
import { Panel } from "@/components/profile-ui";
import { firstFullIds, loadUserScans, scanType } from "@/lib/profile-data";
import { getUser } from "@/lib/supabase/server";

const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
const STATUS: Record<string, string> = { done: "Done", partial: "Partial", failed: "Failed", running: "Running", queued: "Waiting" };

export default async function History({ searchParams }: PageProps<"/app/profile/history">) {
  const sp = await searchParams;
  const filter = typeof sp.type === "string" ? sp.type : "all";
  const user = (await getUser())!;
  const { biz, scans } = await loadUserScans(user.id, undefined, 300);
  const firsts = firstFullIds(scans);
  const rows = scans
    .map((s) => ({ s, b: biz.get(s.business_id), type: scanType(s, biz.get(s.business_id), firsts) }))
    .filter((r) => filter === "all" || (filter === "reports" ? r.s.kind === "full" : r.s.kind === "free"));
  const tabs = [["all", "All"], ["reports", "Reports"], ["free", "Free checks"]] as const;

  return (
    <Panel
      title="History"
      desc="Every scan you’ve run, newest first. Times are UTC."
      aside={
        <span className="flex gap-1 rounded-full bg-page p-1 text-[13px]">
          {tabs.map(([k, l]) => (
            <Link key={k} href={k === "all" ? "/app/profile/history" : `/app/profile/history?type=${k}`} className={`rounded-full px-3 py-1 no-underline ${filter === k ? "bg-white font-semibold text-ink shadow-[0_0_0_1px_#E3E6EC]" : "text-muted hover:text-ink"}`}>{l}</Link>
          ))}
        </span>
      }
    >
      <div className="-mx-6 overflow-x-auto sm:-mx-7">
        <table className="w-full min-w-[680px] border-collapse text-left text-[14px]">
          <thead><tr className="eyebrow text-[11px]">{["Date", "Business", "Type", "Score", "Answers", "Status", ""].map((h) => <th key={h} className="px-3 py-3 font-normal first:pl-6 last:pr-6 sm:first:pl-7 sm:last:pr-7">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ s, b, type }) => {
              const href = s.kind === "free" ? (["done", "partial"].includes(s.status) ? `/r/${s.id}` : `/scan/${s.id}`) : b ? `/app/b/${b.id}` : null;
              return (
                <tr key={s.id} className="border-t border-rule">
                  <td className="mono whitespace-nowrap py-3 pl-6 pr-3 text-[13px] sm:pl-7">{when(s.created_at)}</td>
                  <td className="px-3 py-3 first:pl-6 last:pr-6 sm:first:pl-7 sm:last:pr-7"><strong className="block font-semibold">{b?.name ?? "Deleted"}</strong><span className="text-[12px] text-muted">{b?.domain}</span></td>
                  <td className="whitespace-nowrap px-3 py-3">{type}</td>
                  <td className="px-3 py-3 text-[18px] font-semibold">{s.score ?? "–"}</td>
                  <td className="mono whitespace-nowrap px-3 py-3 text-[13px]">{s.completed} / {s.total}</td>
                  <td className="px-3 py-3 first:pl-6 last:pr-6 sm:first:pl-7 sm:last:pr-7"><span className={`inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${s.status === "failed" ? "border border-ink text-ink" : "bg-tint text-blue"}`}>{STATUS[s.status] ?? s.status}</span></td>
                  <td className="px-6 py-3 text-right sm:px-7">{href && <Link href={href} className="whitespace-nowrap font-medium no-underline">Open →</Link>}</td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr className="border-t border-rule"><td colSpan={7} className="px-6 py-6 text-muted sm:px-7">No scans yet. <Link href="/">Run a free check →</Link></td></tr>}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

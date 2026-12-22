import type { FixPack } from "@/lib/pipeline/fix-pack";
import type { ListingRow, Listings } from "@/lib/pipeline/listings";
import { listingTask } from "@/lib/pipeline/tasks";
import { CopyButton } from "./copy-button";
import { ListingsLoader } from "./listings-loader";
import { Section } from "./report-parts";

const ORDER: Record<ListingRow["state"], number> = { not_found: 0, unknown: 1, listed: 2 };
const ACTION_LABEL: Record<ListingRow["action"], string> = { listed: "Listing site", covered: "Article", join: "Discussion" };

function sorted(rows: ListingRow[]) {
  return [...rows].sort((a, b) => ORDER[a.state] - ORDER[b.state] || b.weight - a.weight);
}

function counts(rows: ListingRow[]) {
  const n = (s: ListingRow["state"]) => rows.filter((r) => r.state === s).length;
  return { listed: n("listed"), missing: n("not_found"), unknown: n("unknown") };
}

function Pill({ row }: { row: ListingRow }) {
  if (row.state === "listed") return <span className="pill-yes">{row.group === "foundation" ? "Listed" : "Includes you"}</span>;
  if (row.state === "not_found") return <span className="pill-no">{row.group === "foundation" ? "Not found" : "Not on it"}</span>;
  return <span className="pill-check" title="This site blocks automated checks, so we couldn't tell.">Check yourself</span>;
}

const EVIDENCE: Record<string, string> = { your_site: "linked from your website", lookup: "checked directly", search: "found by search", page: "page checked" };

function Row({ row, texts }: { row: ListingRow; texts: FixPack | null }) {
  const task = texts ? listingTask(row, texts) : null;
  const href = row.state === "listed" ? row.url : row.url ?? row.signup;
  const openHref = row.signup ?? row.url;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-[#EDEFF3] py-3.5 sm:flex-nowrap">
      <div className="min-w-0 flex-[1_1_260px]">
        <div className="truncate text-[15px] font-medium">
          {href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-ink no-underline hover:underline">{row.group === "niche" ? `“${row.name}”` : row.name}</a> : row.name}
          <span className="mono ml-2 text-[12px] font-normal text-muted">{row.domain}</span>
        </div>
        <div className="text-sm text-muted">
          {row.group === "niche" && <>{ACTION_LABEL[row.action]} · </>}
          {row.why}
          {row.state === "listed" && row.evidence && <> · {EVIDENCE[row.evidence]}</>}
        </div>
        {row.state !== "listed" && <div className="mt-0.5 text-sm text-[#3A3F4B]">{row.state === "unknown" ? `See if you’re there. If not: ${row.how.charAt(0).toLowerCase()}${row.how.slice(1)}` : row.how}</div>}
      </div>
      <Pill row={row} />
      {row.state === "not_found" && task?.copy && <CopyButton text={task.copy} label={task.action_label} openUrl={task.action === "copy_open" ? task.href : null} />}
      {row.state === "unknown" && openHref && (
        <a href={openHref} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-sm">Open ↗</a>
      )}
    </div>
  );
}

/**
 * "Where you should be listed": foundation listings for the business type,
 * then the sites AI leans on for the niche. Each one was checked first.
 */
export function ListingsSection({ scanId, listings, running, texts, readOnly }: { scanId: string; listings: Listings | null; running: boolean; texts: FixPack | null; readOnly?: boolean }) {
  if (!listings) {
    if (readOnly) return null;
    return (
      <Section title="Where you should be listed" sub="The standard sites for your type of business, and the ones AI leans on for your niche.">
        <ListingsLoader scanId={scanId} running={running} />
      </Section>
    );
  }
  const f = counts(listings.foundation);
  const n = counts(listings.nicheSites);
  return (
    <Section
      title="Where you should be listed"
      sub={`We checked each site for you first. Foundation: ${f.listed} listed, ${f.missing} not found${f.unknown ? `, ${f.unknown} to check yourself` : ""}.`}
    >
      <h3 className="m-0 mt-1 text-[13px] font-semibold uppercase tracking-[.04em] text-muted">Foundation listings</h3>
      <p className="m-0 mb-2 mt-1 text-sm text-muted">Sites AI assistants and Google commonly draw on for businesses like yours.</p>
      {sorted(listings.foundation).map((r) => <Row key={r.key} row={r} texts={texts} />)}

      {listings.nicheSites.length > 0 && (
        <>
          <h3 className="m-0 mt-6 text-[13px] font-semibold uppercase tracking-[.04em] text-muted">Top sites for {listings.niche ?? "your niche"}</h3>
          <p className="m-0 mb-2 mt-1 text-sm text-muted">
            Ranked by how often AI cites them for this niche across every check we’ve run, plus the top pages in search.
            {n.missing > 0 && ` ${n.missing} of ${listings.nicheSites.length} don’t include you yet.`}
          </p>
          {sorted(listings.nicheSites).map((r) => <Row key={r.key} row={r} texts={texts} />)}
        </>
      )}
    </Section>
  );
}

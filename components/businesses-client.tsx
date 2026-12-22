"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ReadingSite } from "./reading-site";
import { PlaceInput } from "@/components/place-input";

export function AddBusinessForm({ compact = false, endpoint = "/api/businesses", cta = "Start tracking", disabled = false, replaces }: { compact?: boolean; endpoint?: string; cta?: string; disabled?: boolean; replaces?: string }) {
  const router = useRouter();
  const [website, setWebsite] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ website, city: city.trim() || null, ...(replaces ? { replaces } : {}) }) });
        const json = await res.json().catch(() => ({}));
        setBusy(false);
        if (!res.ok) return setErr(json.error?.message ?? "Couldn't add it.");
        router.push(`/app/b/${json.businessId}`);
      }}
    >
      <div className={`flex flex-col gap-3 ${compact ? "sm:flex-row" : ""}`}>
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-semibold">Website URL<input className="input font-normal" placeholder="yourwebsite.com" value={website} onChange={(e) => setWebsite(e.target.value)} required /></label>
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-semibold"><span>City / Country <span className="font-normal text-muted">(optional)</span></span><PlaceInput className="input w-full font-normal" placeholder="Austin, Texas · blank for online" value={city} onChange={setCity} /></label>
      </div>
      <button className="btn btn-primary self-start" disabled={busy || disabled}>{busy ? "Reading the website…" : cta}</button>
      {busy && <ReadingSite site={website} />}
      {err && <p role="alert" className="m-0 text-sm">{err}</p>}
    </form>
  );
}

export function AddBusinessToggle() {
  const [open, setOpen] = useState(false);
  return open ? (
    <div className="card w-full p-5"><AddBusinessForm compact /></div>
  ) : (
    <button className="btn btn-primary" onClick={() => setOpen(true)}>Add a business</button>
  );
}

/** Last card on My businesses: add a business in place, or explain why you can't. */
export function AddBusinessCard({ canAdd, used, limit }: { canAdd: boolean; used: number; limit: number }) {
  const [open, setOpen] = useState(false);
  if (open) return <div className="card flex flex-col gap-3 p-5 sm:col-span-2 sm:p-6"><AddBusinessForm compact /><button type="button" className="self-start text-[13px] text-muted hover:text-ink" onClick={() => setOpen(false)}>Cancel</button></div>;
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-[#D5D9E2] p-6 text-center">
      {canAdd ? (
        <>
          <button type="button" onClick={() => setOpen(true)} className="flex h-12 w-12 items-center justify-center rounded-full bg-ink text-[24px] text-white" aria-label="Add a business">+</button>
          <strong className="text-[16px]">Add a business</strong>
          <span className="text-[13px] text-muted">{used} of {limit} tracked · weekly scans and alerts</span>
        </>
      ) : (
        <>
          <strong className="text-[16px]">All {limit} slot{limit === 1 ? "" : "s"} in use</strong>
          <span className="max-w-[260px] text-[13px] text-muted">Swap a business in <a href="/app/profile/businesses">Profile → Businesses</a>, or <a href="/app/profile/billing">upgrade</a> to track more.</span>
        </>
      )}
    </div>
  );
}

export function KeepButton({ businessId }: { businessId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className="btn btn-sm btn-primary"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const res = await fetch(`/api/businesses/${businessId}/keep`, { method: "POST" });
        setBusy(false);
        if (res.ok) router.refresh();
      }}
    >
      Keep tracking this one
    </button>
  );
}

/** Track a business the user already owns (free check run while on a paid plan). */
export function TrackButton({ businessId, label = "Start tracking and run the full report", small = false, blocked }: { businessId: string; label?: string; small?: boolean; blocked?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-2">
      <button
        className={`btn btn-primary ${small ? "btn-sm" : ""}`}
        disabled={busy || !!blocked}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch(`/api/businesses/${businessId}/track`, { method: "POST" });
          const json = await res.json().catch(() => ({}));
          setBusy(false);
          if (res.ok) {
            router.push(`/app/b/${businessId}`);
            router.refresh();
          } else setError(json?.error?.message ?? "Couldn't start tracking. Please try again.");
        }}
      >
        {busy ? "Starting…" : label}
      </button>
      {(blocked || error) && <span className="max-w-[300px] text-sm opacity-80" role="alert">{blocked ?? error}</span>}
    </span>
  );
}

/** One-off full report from a free check (uses a Checker credit; never re-scanned). */
export function OneOffButton({ businessId, note }: { businessId: string; note?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-1">
      <button
        className="btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          const res = await fetch(`/api/businesses/${businessId}/one-off`, { method: "POST" });
          const json = await res.json().catch(() => ({}));
          setBusy(false);
          if (res.ok) router.push(`/app/b/${businessId}`);
          else setError(json?.error?.message ?? "Couldn't start the report. Please try again.");
        }}
      >
        {busy ? "Starting…" : "Full report once, no tracking"}
      </button>
      {note && <span className="text-[13px] opacity-70">{note}</span>}
      {error && <span className="max-w-[300px] text-sm opacity-80" role="alert">{error}</span>}
    </span>
  );
}

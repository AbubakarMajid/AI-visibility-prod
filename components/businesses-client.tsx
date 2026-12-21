"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function AddBusinessForm({ compact = false }: { compact?: boolean }) {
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
        const res = await fetch("/api/businesses", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ website, city }) });
        const json = await res.json().catch(() => ({}));
        setBusy(false);
        if (!res.ok) return setErr(json.error?.message ?? "Couldn't add it.");
        router.push(`/app/b/${json.businessId}`);
      }}
    >
      <div className={`flex flex-col gap-3 ${compact ? "sm:flex-row" : ""}`}>
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-semibold">Website URL<input className="input font-normal" placeholder="yourwebsite.com" value={website} onChange={(e) => setWebsite(e.target.value)} required /></label>
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-semibold">City / Country<input className="input font-normal" placeholder="Austin, TX" value={city} onChange={(e) => setCity(e.target.value)} required minLength={2} /></label>
      </div>
      <button className="btn btn-primary self-start" disabled={busy}>{busy ? "Reading your website…" : "Start tracking"}</button>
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

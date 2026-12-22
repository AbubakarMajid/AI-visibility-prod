"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, type Category } from "@/lib/pipeline/categories";
import { AddBusinessForm } from "./businesses-client";
import { PlaceInput } from "@/components/place-input";

export function NameForm({ initial }: { initial: string }) {
  const router = useRouter();
  const [name, setName] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = name.trim() !== initial;
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setState("saving");
        const res = await fetch("/api/me/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ full_name: name.trim() || null }) });
        setState(res.ok ? "saved" : "error");
        if (res.ok) router.refresh();
      }}
    >
      <label className="flex min-w-[240px] flex-1 flex-col gap-1.5 text-sm font-semibold">
        Name
        <input className="input font-normal" placeholder="Your name" maxLength={80} value={name} onChange={(e) => { setName(e.target.value); setState("idle"); }} />
      </label>
      <button className="btn" disabled={!dirty || state === "saving"}>{state === "saving" ? "Saving…" : "Save"}</button>
      <span className="h-5 basis-full text-xs text-muted" aria-live="polite">{state === "saved" ? "Saved" : state === "error" ? "Couldn't save. Try again." : ""}</span>
    </form>
  );
}

type Biz = { id: string; name: string; category: string; cityText: string; local: boolean };

/** Edit · Replace website · Stop tracking, for one tracked business. */
export function TrackedActions({ biz, canReplace, replaceNote }: { biz: Biz; canReplace: boolean; replaceNote: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "edit" | "replace" | "stop">("idle");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState(biz.name);
  const [city, setCity] = useState(biz.cityText);
  const [category, setCategory] = useState<Category>(biz.category as Category);

  const links = (
    <span className="flex flex-wrap gap-4 text-[14px]">
      <button className="linkish" onClick={() => setMode("edit")}>Edit details</button>
      <button className="linkish" onClick={() => setMode("replace")}>Replace website</button>
      <button className="linkish" onClick={() => setMode("stop")}>Stop tracking</button>
    </span>
  );
  if (mode === "idle") return links;

  if (mode === "stop") {
    return (
      <div className="flex flex-col gap-3 rounded-[14px] border border-rule bg-page p-4 text-[14px]">
        <p className="m-0"><strong>Stop tracking {biz.name}?</strong> Weekly scans stop and the slot frees up. Its reports and history stay, and you can track it again later (that uses one of this month’s swaps).</p>
        <span className="flex gap-2">
          <button
            className="btn btn-sm btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const res = await fetch(`/api/businesses/${biz.id}/untrack`, { method: "POST" });
              setBusy(false);
              if (res.ok) { setMode("idle"); router.refresh(); } else setErr("Couldn't stop tracking. Try again.");
            }}
          >
            {busy ? "Stopping…" : "Stop tracking"}
          </button>
          <button className="btn btn-sm" onClick={() => setMode("idle")}>Cancel</button>
        </span>
        {err && <span role="alert" className="text-sm">{err}</span>}
      </div>
    );
  }

  if (mode === "replace") {
    return (
      <div className="flex flex-col gap-3 rounded-[14px] border border-rule bg-page p-4 text-[14px]">
        <p className="m-0">
          <strong>Replace {biz.name} with another website.</strong> The new site takes this slot and gets its own full report; {biz.name} stops being tracked but keeps its history. {replaceNote}
        </p>
        {canReplace ? <AddBusinessForm compact cta="Replace and start tracking" replaces={biz.id} /> : <p className="m-0 font-semibold">No swaps left this month.</p>}
        <button className="btn btn-sm self-start" onClick={() => setMode("idle")}>Cancel</button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-[14px] border border-rule bg-page p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const res = await fetch(`/api/businesses/${biz.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: name.trim(), city: city.trim() || null, category }),
        });
        const json = await res.json().catch(() => ({}));
        setBusy(false);
        if (!res.ok) return setErr(json.error?.message ?? "Couldn't save.");
        setMode("idle");
        router.refresh();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Business name<input className="input font-normal" value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold"><span>City, country <span className="font-normal text-muted">(optional)</span></span><PlaceInput className="input w-full font-normal" placeholder="Blank for online businesses" value={city} onChange={setCity} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          Category
          <select className="input font-normal" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {(Object.entries(CATEGORIES) as [Category, { label: string }][]).map(([k, v]) => (
              <option key={k} value={k}>{k === "other" ? (biz.local ? "Other local business" : "Online business / other") : v.label.charAt(0).toUpperCase() + v.label.slice(1)}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="m-0 text-[13px] text-muted">Changes apply from the next scan. If you edited this business’s questions, they stay as they are.</p>
      <span className="flex gap-2">
        <button className="btn btn-sm btn-primary" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
        <button type="button" className="btn btn-sm" onClick={() => setMode("idle")}>Cancel</button>
      </span>
      {err && <span role="alert" className="text-sm">{err}</span>}
    </form>
  );
}

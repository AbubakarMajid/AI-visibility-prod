"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, type Category } from "@/lib/pipeline/categories";

type ErrorState = { code: string; message: string } | null;

export function ScanForm({ size = "lg", defaultCity = "" }: { size?: "lg" | "md"; defaultCity?: string }) {
  const router = useRouter();
  const [website, setWebsite] = useState("");
  const [city, setCity] = useState(defaultCity);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorState>(null);
  const [manual, setManual] = useState<{ name: string; category: Category } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/scans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ website: website.trim() || null, city: city.trim(), manual: manual && manual.name.trim().length >= 2 ? manual : null }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.error?.code === "no_website") setManual((m) => m ?? { name: "", category: "other" });
        setError(json.error ?? { code: "error", message: "Something went wrong." });
        return;
      }
      router.push(json.cached ? `/r/${json.scanId}?cached=1` : `/scan/${json.scanId}`);
    } catch {
      setError({ code: "network", message: "Couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  const lg = size === "lg";
  return (
    <form onSubmit={submit} className="w-full">
      <div className={`flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-0 sm:rounded-full sm:border sm:border-line sm:bg-white sm:p-1.5 sm:shadow-[0_12px_32px_rgba(11,13,18,.08)] ${lg ? "" : ""}`}>
        <label className="flex h-14 flex-1 items-center gap-2 rounded-full border border-line bg-white px-4 sm:h-12 sm:border-0 sm:bg-transparent">
          <GlobeIcon />
          <span className="text-faint">https://</span>
          <span className="sr-only">Website URL</span>
          <input
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
            placeholder="yourwebsite.com"
            value={website}
            onChange={(e) => setWebsite(e.target.value.replace(/^https?:\/\//i, ""))}
            inputMode="url"
            autoComplete="url"
            required={!manual}
          />
        </label>
        <span aria-hidden className="hidden h-6 w-px bg-rule sm:block" />
        <label className="flex h-14 flex-1 items-center gap-2 rounded-full border border-line bg-white px-4 sm:h-12 sm:border-0 sm:bg-transparent">
          <PinIcon />
          <span className="sr-only">City, Country</span>
          <input className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint" placeholder="City, Country" value={city} onChange={(e) => setCity(e.target.value)} required minLength={2} autoComplete="address-level2" />
        </label>
        <button type="submit" disabled={busy} className="btn btn-primary h-14 sm:h-12">
          {busy ? (manual ? "Starting…" : "Reading your website…") : "Run my free check"} {!busy && <span aria-hidden>→</span>}
        </button>
      </div>

      {manual && (
        <div className="mt-4 rounded-[20px] border border-rule bg-white p-4 text-left">
          <p className="m-0 text-[15px] font-semibold">No website we can read. That’s fine.</p>
          <p className="mt-1 text-sm text-muted">Tell us the business name and we’ll still check what AI says about it. Website checks are skipped.</p>
          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <input className="input" placeholder="Business name" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} required minLength={2} />
            <select className="input sm:max-w-[220px]" value={manual.category} onChange={(e) => setManual({ ...manual, category: e.target.value as Category })}>
              {Object.entries(CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {error && error.code !== "no_website" && (
        <div role="alert" className="mt-4 rounded-[20px] border border-rule bg-white p-4 text-left text-[15px]">
          <strong className="block">{error.code === "rate_limited" ? "You’ve run 3 free scans today" : error.code === "busy" ? "We’re busy right now" : error.code === "prospect_limit" ? "Prospect checks used up" : "That didn't work"}</strong>
          <span className="text-muted">{error.message}{error.code === "rate_limited" && " Pro scans aren’t limited this way."}</span>
        </div>
      )}
    </form>
  );
}

function GlobeIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5C6370" strokeWidth="1.6"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z" /></svg>
  );
}
function PinIcon() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5C6370" strokeWidth="1.6"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
  );
}

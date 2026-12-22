"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES, type Category } from "@/lib/pipeline/categories";
import { ReadingSite } from "./reading-site";
import { PlaceInput } from "@/components/place-input";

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
        body: JSON.stringify({ website: website.trim() || null, city: city.trim() || null, manual: manual && manual.name.trim().length >= 2 ? manual : null }),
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
  // min-w-0 on every flex child: inputs have an intrinsic width that otherwise pushes the button out of the pill.
  const field = `flex min-w-0 items-center gap-2.5 pl-[18px] ${lg ? "h-[60px] text-[18px]" : "h-12 text-[15px]"}`;
  const input = "w-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint";
  return (
    <form onSubmit={submit} className="pill-wrap relative z-40 w-full">
      <div className="pill-form">
        <label className={`${field} pr-3 @[780px]:flex-[3_1_0%]`}>
          <GlobeIcon size={lg ? 22 : 18} />
          <span aria-hidden className="flex-none text-faint">https://</span>
          <span className="sr-only">Website URL</span>
          <input
            className={input}
            placeholder="yourwebsite.com"
            value={website}
            onChange={(e) => setWebsite(e.target.value.replace(/^https?:\/\//i, ""))}
            inputMode="url"
            autoComplete="url"
            required={!manual}
          />
        </label>
        <span aria-hidden className="pill-sep h-8 w-px flex-none bg-line" />
        <label className={`${field} pr-3 @[780px]:flex-[2.6_1_0%]`}>
          <PinIcon size={lg ? 20 : 18} />
          <PlaceInput className={input} placeholder="Location (optional)" aria-label="City and country (optional)" title="City and country, e.g. Austin, Texas, United States. Leave blank for an online business." value={city} onChange={setCity} />
        </label>
        <button type="submit" disabled={busy} className={`pill-go ${lg ? "h-[60px] px-7 text-[18px]" : "h-12 px-5 text-[15px]"}`}>
          {busy ? (manual ? "Starting…" : "Reading your website…") : "Run my free check"}
          {!busy && (
            <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          )}
        </button>
      </div>

      {busy && !manual && website.trim() && <ReadingSite site={website.trim()} className="mt-4" />}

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
          <strong className="block">{error.code === "rate_limited" ? "Free check limit reached" : error.code === "busy" ? "We’re busy right now" : "That didn't work"}</strong>
          <span className="text-muted">{error.message}{error.code === "rate_limited" && <> <a href="/pricing">Pro and Agency</a> have unlimited checks.</>}</span>
        </div>
      )}
    </form>
  );
}

function GlobeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#5C6370" strokeWidth="1.6" className="flex-none"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" /></svg>
  );
}
function PinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#5C6370" strokeWidth="1.6" className="flex-none"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
  );
}

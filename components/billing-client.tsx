"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function PortalButton({ label = "Manage or cancel ↗", primary = true }: { label?: string; primary?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        className={`btn btn-sm ${primary ? "btn-primary" : ""}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const res = await fetch("/api/billing/portal", { method: "POST" });
          const json = await res.json().catch(() => ({}));
          setBusy(false);
          if (res.ok && json.url) window.location.href = json.url;
          else setErr(json.error?.message ?? "Couldn't open the portal.");
        }}
      >
        {busy ? "Opening…" : label}
      </button>
      {err && <span role="alert" className="mt-1 text-xs">{err}</span>}
    </span>
  );
}

export function ChangePlanButton({ to, label }: { to: "pro_yearly" | "agency_monthly" | "pro_monthly"; label: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "pending" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        className="btn btn-sm"
        disabled={state === "busy" || state === "pending"}
        onClick={async () => {
          if (!confirmChange(label)) return;
          setState("busy");
          const res = await fetch("/api/billing/change-plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to }) });
          const json = await res.json().catch(() => ({}));
          if (!res.ok) {
            setState("error");
            setMsg(json.error?.message ?? "Couldn't change plan.");
            return;
          }
          setState("pending");
          setMsg("Done. Your plan updates here as soon as Paddle confirms.");
          setTimeout(() => router.refresh(), 4000);
        }}
      >
        {state === "busy" ? "Changing…" : label}
      </button>
      {msg && <span className="mt-1 max-w-[220px] text-xs text-muted">{msg}</span>}
    </span>
  );
}

// Plain inline confirmation without a browser dialog would need more UI; a prorated charge deserves a deliberate click.
function confirmChange(label: string) {
  return typeof window === "undefined" ? false : window.confirm(`${label}? You'll be charged the prorated difference now.`);
}

type Alerts = { alert_score_drop: boolean; alert_new_competitor: boolean; alert_weekly_summary: boolean };

export function AlertToggles({ initial }: { initial: Alerts }) {
  const [a, setA] = useState(initial);
  const [saved, setSaved] = useState(false);
  async function set(key: keyof Alerts, value: boolean) {
    const prev = a;
    setA({ ...a, [key]: value });
    const res = await fetch("/api/me/alerts", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ [key]: value }) });
    if (!res.ok) setA(prev);
    else {
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    }
  }
  const rows: [keyof Alerts, string][] = [
    ["alert_score_drop", "Email me when my score drops"],
    ["alert_new_competitor", "Email me when a new competitor appears"],
    ["alert_weekly_summary", "Weekly summary, even when nothing changed"],
  ];
  return (
    <div className="flex flex-col gap-3">
      {rows.map(([k, l]) => (
        <label key={k} className="flex cursor-pointer items-start gap-3 text-[14px]">
          <input type="checkbox" checked={a[k]} onChange={(e) => set(k, e.target.checked)} className="mt-0.5 h-[18px] w-[18px] flex-none accent-blue" />
          {l}
        </label>
      ))}
      <span className="h-4 text-xs text-muted" aria-live="polite">{saved ? "Saved" : ""}</span>
    </div>
  );
}

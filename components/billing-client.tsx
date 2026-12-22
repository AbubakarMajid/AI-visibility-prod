"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { openCardUpdate } from "@/lib/paddle-client";

export function PortalButton({ label = "Manage in Paddle ↗", primary = true, to }: { label?: string; primary?: boolean; to?: "card" }) {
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
          const res = await fetch(`/api/billing/portal${to ? `?to=${to}` : ""}`, { method: "POST" });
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

/** Small two-step action: first click asks inline, second click calls the API. */
function useAction(url: string, body?: unknown) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "confirm" | "busy" | "pending" | "error">("idle");
  const [msg, setMsg] = useState<string | null>(null);
  async function run(doneMsg: string) {
    setState("busy");
    setMsg(null);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      setState("error");
      setMsg(json?.error?.message ?? "Something went wrong. Try again.");
      return;
    }
    setState("pending");
    setMsg(doneMsg);
    // The webhook updates our records a few seconds later.
    setTimeout(() => router.refresh(), 3000);
    setTimeout(() => router.refresh(), 8000);
  }
  return { state, setState, msg, run };
}

export function ChangePlanButton({ to, label, note, primary = false }: { to: "pro_yearly" | "agency_monthly" | "pro_monthly"; label: string; note: string; primary?: boolean }) {
  const a = useAction("/api/billing/change-plan", { to });
  if (a.state === "pending") return <span className="text-[13px] text-muted">{a.msg}</span>;
  if (a.state === "confirm" || a.state === "busy") {
    return (
      <span className="flex flex-col gap-2">
        <span className="text-[13px] text-[#3A3F4B]">{note}</span>
        <span className="flex gap-2">
          <button className="btn btn-sm btn-primary" disabled={a.state === "busy"} onClick={() => a.run("Done. Your plan updates here as soon as Paddle confirms.")}>{a.state === "busy" ? "Switching…" : "Confirm"}</button>
          <button className="btn btn-sm" onClick={() => a.setState("idle")}>Cancel</button>
        </span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1">
      <button className={`btn btn-sm w-full ${primary ? "btn-primary" : ""}`} onClick={() => a.setState("confirm")}>{label}</button>
      {a.msg && <span role="alert" className="text-xs">{a.msg}</span>}
    </span>
  );
}

export function CancelPlanButton({ until }: { until: string }) {
  const a = useAction("/api/billing/cancel");
  if (a.state === "pending") return <span className="text-[13px] text-muted">{a.msg}</span>;
  if (a.state === "confirm" || a.state === "busy") {
    return (
      <div className="flex flex-col gap-3 rounded-[14px] border border-rule bg-page p-4 text-[14px]">
        <p className="m-0"><strong>Cancel your plan?</strong> Everything keeps working until {until}. After that, weekly scans stop and full reports lock. Your history is kept, and you can resubscribe any time.</p>
        <span className="flex gap-2">
          <button className="btn btn-sm btn-primary" disabled={a.state === "busy"} onClick={() => a.run(`Cancelled. Your plan stays active until ${until}.`)}>{a.state === "busy" ? "Cancelling…" : "Cancel plan"}</button>
          <button className="btn btn-sm" onClick={() => a.setState("idle")}>Keep my plan</button>
        </span>
      </div>
    );
  }
  return (
    <span className="flex flex-col gap-1">
      <button className="btn btn-sm" onClick={() => a.setState("confirm")}>Cancel plan</button>
      {a.msg && <span role="alert" className="text-xs">{a.msg}</span>}
    </span>
  );
}

export function ResumePlanButton({ label }: { label: string }) {
  const a = useAction("/api/billing/resume");
  if (a.state === "pending") return <span className="text-[13px] text-muted">{a.msg}</span>;
  return (
    <span className="flex flex-col gap-1">
      <button className="btn btn-sm btn-primary" disabled={a.state === "busy"} onClick={() => a.run("Done. Your plan will renew as normal.")}>{a.state === "busy" ? "Saving…" : label}</button>
      {a.msg && <span role="alert" className="text-xs">{a.msg}</span>}
    </span>
  );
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
    ["alert_new_competitor", "Email me when a new competitor appears, or a competitor I watch overtakes me or jumps 10+ points"],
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

/** Card update in Paddle's overlay on this page (no trip to the customer portal). */
export function UpdateCardButton({ label = "Update card", primary = false }: { label?: string; primary?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end">
      <button
        className={`btn btn-sm ${primary ? "btn-primary" : ""}`}
        disabled={state === "busy"}
        onClick={async () => {
          setState("busy");
          setErr(null);
          const res = await fetch("/api/billing/card-update", { method: "POST" }).catch(() => null);
          const json = await res?.json().catch(() => ({}));
          if (!res?.ok || !json?.transactionId) {
            setState("idle");
            setErr(json?.error?.message ?? "Couldn't open the card form.");
            return;
          }
          try {
            await openCardUpdate(json.transactionId, (e) => {
              if (e.name === "checkout.completed") setState("done");
              if (e.name === "checkout.closed") {
                setState((s) => (s === "done" ? "done" : "idle"));
                router.refresh(); // shows the new card once Paddle has it
              }
            });
          } catch {
            setState("idle");
            setErr("Couldn't open the card form.");
          }
        }}
      >
        {state === "busy" ? "Opening…" : state === "done" ? "Card updated ✓" : label}
      </button>
      {err && <span role="alert" className="mt-1 text-xs">{err}</span>}
    </span>
  );
}

"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

const TABS = [
  { href: "/app/profile", label: "Account" },
  { href: "/app/profile/businesses", label: "Businesses" },
  { href: "/app/profile/billing", label: "Billing" },
  { href: "/app/profile/usage", label: "Usage" },
  { href: "/app/profile/history", label: "History" },
];

export function ProfileNav() {
  const path = usePathname();
  return (
    <nav aria-label="Profile" className="flex gap-1 overflow-x-auto md:flex-col">
      {TABS.map((t) => {
        const active = path === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-[10px] px-3 py-2 text-[14px] no-underline transition-colors ${active ? "bg-white font-semibold text-ink shadow-[0_0_0_1px_#E3E6EC]" : "text-muted hover:bg-white hover:text-ink"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function DeleteAccount({ email, hasPlan }: { email: string; hasPlan: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const match = typed.trim().toLowerCase() === email.toLowerCase();

  if (!open) return <button className="btn btn-sm self-start border-ink" onClick={() => setOpen(true)}>Delete account…</button>;
  return (
    <form
      className="flex flex-col gap-3 rounded-[14px] border-2 border-ink bg-white p-4 text-[14px]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!match) return;
        setBusy(true);
        setErr(null);
        const res = await fetch("/api/me/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: typed }) }).catch(() => null);
        const json = await res?.json().catch(() => ({}));
        if (res?.ok) {
          router.replace("/");
          router.refresh();
          return;
        }
        setBusy(false);
        setErr(json?.error?.message ?? "Couldn't delete the account. Try again.");
      }}
    >
      <p className="m-0"><strong>This permanently deletes your account.</strong> It can’t be undone.</p>
      <ul className="m-0 flex flex-col gap-1 pl-5 text-[#3A3F4B]">
        <li>All your businesses, reports, score history and answers are erased.</li>
        {hasPlan && <li>Your subscription is cancelled right away, with no refund for the rest of this period.</li>}
        <li>Paddle keeps its own record of past payments and invoices.</li>
      </ul>
      <label className="flex flex-col gap-1.5 font-semibold">
        <span>Type <span className="mono font-normal">{email}</span> to confirm</span>
        <input className="input font-normal" value={typed} autoComplete="off" onChange={(e) => setTyped(e.target.value)} />
      </label>
      <span className="flex gap-2">
        <button className="btn btn-sm btn-primary" disabled={!match || busy}>{busy ? "Deleting…" : "Delete my account"}</button>
        <button type="button" className="btn btn-sm" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</button>
      </span>
      {err && <span role="alert">{err}</span>}
    </form>
  );
}

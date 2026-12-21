"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { openCheckout, type PriceKey } from "@/lib/paddle-client";
import { SignInForm } from "./sign-in-form";

type Props = {
  scanId: string;
  businessId: string;
  businessName: string;
  user: { id: string; email: string } | null;
  autoOpen: boolean;
  plan: string;
  label?: string;
};

/** 1 sign in → 2 pay (Paddle overlay) → 3 report unlocks once the webhook lands. */
export function UnlockButton(props: Props) {
  const [open, setOpen] = useState(props.autoOpen);
  return (
    <>
      <button type="button" className="btn btn-primary min-h-[52px] px-[26px] text-base" onClick={() => setOpen(true)}>
        {props.label ?? "Unlock the full report · $12/mo"}
      </button>
      {open && <UnlockModal {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function UnlockModal({ scanId, businessId, businessName, user, plan, onClose }: Props & { onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [price, setPrice] = useState<PriceKey>("pro_monthly");
  const [phase, setPhase] = useState<"pay" | "confirming" | "failed">("pay");
  const [err, setErr] = useState<string | null>(null);
  const step = !user ? 1 : phase === "pay" ? 2 : 3;

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  // Already paid (e.g. came back after checkout): go straight to the report.
  useEffect(() => {
    if (plan !== "free") router.push(`/app/b/${businessId}`);
  }, [plan, businessId, router]);

  async function pay() {
    if (!user) return;
    setErr(null);
    try {
      await openCheckout({
        price,
        email: user.email,
        userId: user.id,
        businessId,
        scanId,
        onEvent: (e) => {
          if (e.name === "checkout.completed") setPhase("confirming");
          if (e.name === "checkout.payment.failed" || e.name === "checkout.error") setPhase("failed");
        },
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Checkout didn't open");
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="m-auto w-[min(440px,calc(100vw-32px))] rounded-[24px] border border-rule bg-white p-0 text-ink shadow-[0_30px_80px_rgba(11,13,18,.25)] backdrop:bg-[rgba(11,13,18,.45)]"
    >
      <div className="flex items-center justify-between border-b border-rule px-6 py-4">
        <ol className="mono m-0 flex list-none gap-4 p-0 text-[11px] uppercase tracking-wide">
          {["Sign in", "Pay", "Report unlocks"].map((t, i) => (
            <li key={t} className={i + 1 === step ? "text-ink" : "text-faint"}>{i + 1} {t}</li>
          ))}
        </ol>
        <button type="button" aria-label="Close" className="text-xl leading-none text-muted" onClick={() => dialog.current?.close()}>×</button>
      </div>

      <div className="flex flex-col gap-4 px-6 py-6">
        {step === 1 && (
          <>
            <div>
              <h2 className="m-0 text-[24px] font-semibold leading-tight tracking-[-.03em]">Save this report and unlock the fixes</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">We’ll email you a sign-in link. No password. You’ll come straight back to this report.</p>
            </div>
            <SignInForm next={`/r/${scanId}?unlock=1`} />
          </>
        )}

        {step === 2 && (
          <>
            <div>
              <h2 className="m-0 text-[24px] font-semibold leading-tight tracking-[-.03em]">Unlock {businessName}</h2>
              <p className="mt-2 text-sm text-muted">Signed in as {user!.email}. Checkout opens in a secure Paddle window.</p>
            </div>
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Billing">
              {([["pro_monthly", "Monthly", "$12 / month"], ["pro_yearly", "Yearly · 2 months free", "$120 / year"]] as const).map(([k, l, p]) => (
                <label key={k} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 ${price === k ? "border-blue bg-tint" : "border-rule"}`}>
                  <input type="radio" name="price" checked={price === k} onChange={() => setPrice(k)} className="accent-blue" />
                  <span className="flex-1 font-medium">{l}</span>
                  <span className="text-sm">{p}</span>
                </label>
              ))}
            </div>
            <button type="button" className="btn btn-primary w-full" onClick={pay}>Continue to checkout</button>
            {err && <p role="alert" className="m-0 text-sm">{err}</p>}
          </>
        )}

        {step === 3 && phase === "confirming" && <ConfirmingPayment businessId={businessId} />}
        {step === 3 && phase === "failed" && (
          <div className="rounded-2xl border-2 border-ink p-4">
            <strong>× Your card was declined</strong>
            <p className="mb-3 mt-1 text-sm text-[#3A3F4B]">Nothing was charged. Try another card, or check with your bank that international online payments are turned on.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setPhase("pay"); pay(); }}>Try again</button>
          </div>
        )}
      </div>

      <div className="flex justify-between gap-4 border-t border-rule px-6 py-4 text-[13px]">
        <span><strong>Pro · {businessName}</strong><span className="block text-muted">Full report, fix pack, weekly re-scans</span></span>
        <span className="text-right"><strong>{price === "pro_yearly" ? "$120" : "$12"}</strong> / {price === "pro_yearly" ? "year" : "month"}<span className="block text-muted">Checkout by Paddle</span></span>
      </div>
    </dialog>
  );
}

/** Polls our server until the Paddle webhook has unlocked the plan. Never unlocks by itself. */
export function ConfirmingPayment({ businessId }: { businessId?: string }) {
  const target = businessId ? `/app/b/${businessId}` : "/app";
  const router = useRouter();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    let stop = false;
    const t0 = Date.now();
    (async () => {
      while (!stop) {
        const res = await fetch("/api/me/plan").catch(() => null);
        const json = res?.ok ? await res.json() : null;
        if (json && json.plan !== "free") {
          router.push(target);
          router.refresh();
          return;
        }
        if (Date.now() - t0 > 30_000) setSlow(true);
        await new Promise((r) => setTimeout(r, 2000));
      }
    })();
    return () => {
      stop = true;
    };
  }, [target, router]);
  return (
    <div>
      <strong className="flex items-center gap-2"><span className="spin inline-block h-3.5 w-3.5 rounded-full border-2 border-ink border-t-transparent" /> Confirming your payment with Paddle…</strong>
      <p className="mt-1 text-sm text-[#3A3F4B]">
        This usually takes a few seconds. Your report will unlock on this page.{slow && " It's taking longer than usual. You can close this; the report unlocks in My businesses as soon as Paddle confirms."}
      </p>
    </div>
  );
}

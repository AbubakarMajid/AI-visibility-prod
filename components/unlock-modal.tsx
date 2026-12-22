"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { openCheckout, type PriceKey } from "@/lib/paddle-client";
import { ConfirmingPayment } from "./confirming-payment";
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
  // A showModal() dialog sits in the browser's top layer, above Paddle's overlay
  // whatever its z-index. So we hide ours while Paddle's checkout is open.
  const hiding = useRef(false);
  const hide = () => {
    hiding.current = true;
    dialog.current?.close();
  };
  const reshow = () => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  };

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
    hide();
    try {
      await openCheckout({
        price,
        email: user.email,
        userId: user.id,
        businessId,
        scanId,
        onEvent: (e) => {
          if (e.name === "checkout.completed") setPhase("confirming");
          // Paddle shows its own card errors and lets you retry inside the checkout.
          if (e.name === "checkout.error") setPhase("failed");
          // Closed (paid or not): bring ours back, showing the right step.
          if (e.name === "checkout.closed") reshow();
        },
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Checkout didn't open");
      reshow();
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={() => {
        if (hiding.current) {
          hiding.current = false; // hidden for Paddle, not closed by the user
          return;
        }
        onClose();
      }}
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

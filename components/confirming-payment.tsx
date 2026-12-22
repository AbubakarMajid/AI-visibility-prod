"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Polls our server until the Paddle webhook has unlocked the plan, then opens
 * the paid report. Never unlocks by itself. Kept apart from the unlock modal so
 * pages that only need this don't load the sign-in form.
 */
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

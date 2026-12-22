"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { openCheckout, type PriceKey } from "@/lib/paddle-client";
import { ConfirmingPayment } from "./confirming-payment";
import { useSignedIn } from "./viewer";

/** Static page: who is signed in and their plan are loaded in the browser. */
export function PricingCards() {
  const { signedIn } = useSignedIn();
  const [user, setUser] = useState<{ id: string; email: string } | null>(null);
  const [plan, setPlan] = useState("free");
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    fetch("/api/me/plan")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { plan?: string; id?: string; email?: string } | null) => {
        if (!live || !d?.id) return;
        setUser({ id: d.id, email: d.email ?? "" });
        if (d.plan) setPlan(d.plan);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [signedIn]);
  const [yearly, setYearly] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const router = useRouter();

  async function buy(price: PriceKey) {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent("/pricing")}`);
      return;
    }
    await openCheckout({ price, email: user.email, userId: user.id, onEvent: (e) => e.name === "checkout.completed" && setConfirming(true) });
  }

  const cardCls = "flex flex-col gap-4 p-6 sm:p-7";
  return (
    <>
      <div className="flex justify-end">
        <div className="inline-flex rounded-full border border-rule bg-white p-1 text-[13px] font-semibold" role="radiogroup" aria-label="Billing period">
          <button role="radio" aria-checked={!yearly} onClick={() => setYearly(false)} className={`rounded-full px-4 py-2 ${!yearly ? "bg-ink text-white" : "text-ink"}`}>Monthly</button>
          <button role="radio" aria-checked={yearly} onClick={() => setYearly(true)} className={`rounded-full px-4 py-2 ${yearly ? "bg-ink text-white" : "text-ink"}`}>Yearly · 2 months free</button>
        </div>
      </div>
      {confirming && <div className="card p-5"><ConfirmingPayment /></div>}
      <div className="card grid overflow-hidden md:grid-cols-3">
        <div className={cardCls}>
          <div className="eyebrow text-[11px]">Free</div>
          <div className="text-[44px] font-bold tracking-[-.04em]">$0</div>
          <p className="m-0 text-sm text-[#3A3F4B]">See whether AI recommends you, and who it picks instead.</p>
          <Link href="/" className="btn">Run a free scan</Link>
          <Bullets items={["1 scan per business", "6 questions", "Score and competitor leaderboard", "2 raw answers"]} />
        </div>
        <div className={`${cardCls} bg-tint`}>
          <div className="eyebrow text-[11px] !text-blue">Pro · for one business</div>
          <div className="text-[44px] font-bold tracking-[-.04em]">{yearly ? "$120" : "$12"}<span className="text-base font-normal text-muted"> / {yearly ? "year" : "month"}</span></div>
          <p className="m-0 text-sm text-[#3A3F4B]">The full report, the fixes, and a weekly re-scan to track progress.</p>
          {plan === "pro" ? <Link href="/app" className="btn">Your plan · open</Link> : <button className="btn btn-primary" onClick={() => buy(yearly ? "pro_yearly" : "pro_monthly")}>Get Pro</button>}
          <Bullets items={["Everything in Free", "Where AI gets its answers, with actions", "Website AI-readiness check", "Fix pack and weekly plan", "10 questions, every week", "Weekly tracking and email alerts", "Unlimited free checks", "20 extra full reports a month on any website"]} />
        </div>
        <div className={cardCls}>
          <div className="eyebrow text-[11px]">Agency · up to 5 businesses</div>
          <div className="text-[44px] font-bold tracking-[-.04em]">$49<span className="text-base font-normal text-muted"> / month</span></div>
          <p className="m-0 text-sm text-[#3A3F4B]">Pro for every client, in one list, plus 25 full reports a month on prospects.</p>
          {plan === "agency" ? <Link href="/app" className="btn">Your plan · open</Link> : <button className="btn" onClick={() => buy("agency_monthly")}>Get Agency</button>}
          <Bullets items={["Everything in Pro", "Up to 5 businesses", "75 extra full reports a month", "Monthly billing only"]} />
        </div>
      </div>
    </>
  );
}

function Bullets({ items }: { items: string[] }) {
  return <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-[#3A3F4B]">{items.map((i) => <li key={i}>{i}</li>)}</ul>;
}

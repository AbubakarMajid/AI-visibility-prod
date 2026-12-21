import { Footer } from "@/components/brand";
import { MarketingHeader } from "@/components/marketing-header";
import { PricingCards } from "@/components/pricing-client";
import { getUserPlan } from "@/lib/entitlements";
import { getUser } from "@/lib/supabase/server";

export const metadata = { title: "Pricing · AI Visibility Report" };

const ROWS: [string, string, string, string][] = [
  ["Businesses", "1 scan each", "1", "5"],
  ["Questions per scan", "6", "10", "10"],
  ["Engines", "ChatGPT, Gemini", "ChatGPT, Gemini", "ChatGPT, Gemini"],
  ["Competitor leaderboard", "✓", "✓", "✓"],
  ["Cited sources and actions", "—", "✓", "✓"],
  ["Website AI-readiness check", "—", "✓", "✓"],
  ["Fix pack and weekly plan", "—", "✓", "✓"],
  ["Weekly re-scan and alerts", "—", "✓", "✓"],
  ["Prospect checks", "3 a day", "3 a day", "25 a month"],
  ["Perplexity and Claude", "Coming soon", "Coming soon", "Coming soon"],
];

const FAQ = [
  ["Is this exactly what my customers see?", "Close, not exact. We ask through the same engines with web search on and your city as the location, but the apps also personalise for each person. That’s why we show percentages and the raw answers."],
  ["How fast will my score improve?", "Usually over weeks, not days. AI answers update as the sites they cite update. Weekly re-scans show when a fix starts to land."],
  ["Do you post or email anyone for me?", "No. We draft the emails and listings; you send them."],
  ["Can I cancel?", "Anytime, from Billing. Payments are handled by Paddle."],
];

export default async function Pricing() {
  const user = await getUser();
  const plan = user ? await getUserPlan(user.id) : null;
  return (
    <div className="bg-page">
      <MarketingHeader active="pricing" />
      <main className="mx-auto flex max-w-[1040px] flex-col gap-8 px-4 pb-20 pt-12 sm:px-8">
        <div>
          <h1 className="m-0 text-[38px] font-semibold leading-tight tracking-[-.04em] sm:text-[48px]">One new customer pays <span className="accent text-blue">for a year.</span></h1>
          <p className="mt-3 text-[16px] text-muted">Start with a free scan. Upgrade when you want the fixes and a weekly check on whether they’re working.</p>
        </div>
        <PricingCards user={user ? { id: user.id, email: user.email ?? "" } : null} plan={plan?.plan ?? "free"} />

        <section>
          <h2 className="mb-4 mt-4 text-[24px] font-semibold tracking-[-.03em]">Compare plans</h2>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-[14px]">
              <thead><tr className="eyebrow text-[11px]"><th className="px-5 py-3 font-normal" />{["Free", "Pro", "Agency"].map((h) => <th key={h} className="px-5 py-3 font-normal">{h}</th>)}</tr></thead>
              <tbody>{ROWS.map((r) => <tr key={r[0]} className="border-t border-rule">{r.map((c, i) => <td key={i} className={`px-5 py-3 ${i === 0 ? "" : "text-[#3A3F4B]"}`}>{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="grid gap-8 border-t border-rule pt-8 sm:grid-cols-2 lg:grid-cols-3">
          {FAQ.map(([q, a]) => (
            <div key={q}><strong className="block text-[15px]">{q}</strong><p className="mt-1.5 text-sm leading-relaxed text-muted">{a}</p></div>
          ))}
        </section>
      </main>
      <Footer />
    </div>
  );
}

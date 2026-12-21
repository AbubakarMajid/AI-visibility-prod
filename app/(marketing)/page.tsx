import Link from "next/link";
import { EngineLogo, Footer } from "@/components/brand";
import { MarketingHeader } from "@/components/marketing-header";
import { ScanForm } from "@/components/scan-form";

const QUESTIONS = [
  "dentist open on Sunday near Zilker",
  "best bridal makeup salon in London",
  "laser hair removal in Dubai Marina",
  "brunch spot with outdoor seating in Brooklyn",
  "women-only gym in Toronto",
  "same-day AC repair in Phoenix",
];

const GROUPS = [
  ["Dental clinics", "Patients ask for Sunday hours, kids’ dentists and implants."],
  ["Salons and spas", "Bridal, colour, walk-ins, and “near me” searches."],
  ["Skin clinics", "Laser, facials, acne care: high-value, high-trust picks."],
  ["Restaurants and cafés", "“Best tacos in…” is exactly the question AI answers."],
  ["Gyms and studios", "Women-only, 24-hour, personal training, by area."],
  ["Home services", "Plumbers, AC repair, cleaners: “same day, near me”."],
];

const FAQ = [
  ["Is this exactly what my customers see?", "Close, not exact. We ask ChatGPT and Gemini with web search on and your city as the location, and keep the same questions every week because answers vary. The apps also personalise by each person’s history, so your score is an estimate, and we show the raw answers so you can judge for yourself."],
  ["How fast will I start showing up?", "Usually over weeks, not days. AI answers change as the sites they cite change. Weekly re-checks show you when a fix starts to land."],
  ["What do I actually have to do?", "Five things a week, each with the text written for you: a directory listing, a line of website code, a review request. Most take a few minutes."],
  ["Do you post or email anyone for me?", "No. We draft listings, emails and replies; you send them."],
  ["Which AI assistants do you check?", "ChatGPT and Gemini today. Perplexity and Claude are coming soon."],
  ["How much does it cost?", "The check is free. Pro is $12 a month (or $120 a year) for the full report, fixes and weekly tracking. Agencies can track 5 businesses for $49 a month. Cancel anytime."],
];

export default function Landing() {
  return (
    <div className="bg-page">
      <MarketingHeader />

      {/* Hero */}
      <section id="top" className="mx-auto max-w-[1040px] px-5 pb-16 pt-14 text-center sm:px-8 sm:pt-20">
        <span className="inline-flex items-center gap-2 rounded-full border border-rule bg-white px-3 py-1.5 text-[13px] font-medium text-blue">
          <span className="flex -space-x-1">
            <EngineLogo engine="chatgpt" size={20} />
            <EngineLogo engine="gemini" size={20} />
            <EngineLogo engine="perplexity" size={20} />
            <EngineLogo engine="claude" size={20} />
          </span>
          Free AI visibility check
        </span>
        <h1 className="mx-auto mt-6 max-w-[760px] text-[44px] font-semibold leading-[1.02] tracking-[-.045em] sm:text-[68px]">
          Is ChatGPT sending customers to you,<br /> <span className="accent whitespace-nowrap text-blue">or next door?</span>
        </h1>
        <p className="mx-auto mt-6 max-w-[520px] text-[17px] leading-relaxed text-muted sm:text-[18px]">
          Enter your website and city. See who AI recommends instead of you, and the five fixes that change it.
        </p>
        <div className="mx-auto mt-8 max-w-[680px]">
          <ScanForm />
        </div>
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-[13px] text-[#3A3F4B]">
          {["No signup", "Real AI answers as proof", "Built for local businesses"].map((t) => (
            <span key={t} className="rounded-full border border-rule bg-white px-3 py-1"><span className="text-blue">✓</span> {t}</span>
          ))}
        </div>
        <p className="mt-5 text-sm text-muted">
          Tracking from $12/mo · <Link href="/sample" className="font-medium no-underline">See a sample report →</Link>
        </p>

        {/* Sample answer card */}
        <div className="card mx-auto mt-14 grid max-w-[820px] overflow-hidden text-left shadow-[0_24px_60px_rgba(11,13,18,.08)] md:grid-cols-[1.5fr_1fr]">
          <div className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="flex gap-1 rounded-full bg-page p-1 text-[12px] font-semibold">
                <span className="rounded-full bg-white px-3 py-1 shadow-sm">ChatGPT</span>
                <span className="px-3 py-1 text-muted">Gemini</span>
              </span>
              <span className="eyebrow text-[10px]">Location · Austin, TX</span>
            </div>
            <div className="mt-5 flex justify-end"><span className="rounded-full bg-ink px-4 py-2 text-[13px] text-white">best dentist in South Austin?</span></div>
            <p className="mt-4 text-[13px] text-[#3A3F4B]">Here are the dentists people in South Austin recommend most:</p>
            <ol className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-[14px]">
              {[["SD", "Smile Dental", "yelp.com"], ["DC", "DentCare Austin", "healthgrades.com"], ["AD", "Austin Dental Studio", "yelp.com"]].map(([i, n, d], k) => (
                <li key={n} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${k === 0 ? "bg-[#F5F6FF]" : ""}`}>
                  <span className="w-3 text-muted">{k + 1}</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F2F4F7] text-[11px] font-bold">{i}</span>
                  <span className="flex-1 font-semibold">{n}</span>
                  <span className="mono text-[11px] text-muted">{d}</span>
                </li>
              ))}
              <li className="mt-1 flex items-center gap-3 rounded-xl border border-dashed border-[#B9C2FF] px-3 py-2">
                <span className="w-3 text-muted">–</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#B9C2FF] text-[12px] font-bold text-blue">?</span>
                <span className="flex-1"><strong>Oakline Dental</strong> <span className="text-muted">isn’t in this answer</span></span>
                <span className="pill-no">Not mentioned</span>
              </li>
            </ol>
          </div>
          <div className="border-t border-rule bg-[#FBFBFD] p-5 sm:p-6 md:border-l md:border-t-0">
            <div className="eyebrow text-[10px]">Your AI visibility</div>
            <div className="mt-3 flex items-baseline gap-1"><span className="text-[56px] font-bold leading-none tracking-[-.05em] text-blue">2</span><span className="text-2xl text-muted">/12</span></div>
            <p className="mt-2 text-[13px] text-[#3A3F4B]">customer questions mentioned you</p>
            <div className="mt-4 grid w-fit grid-cols-6 gap-1.5" aria-hidden>
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} className={`h-5 w-5 rounded-full ${i === 0 || i === 4 ? "bg-blue" : "bg-[#E9EBF0]"}`} />
              ))}
            </div>
            <p className="mt-5 text-[13px] text-[#3A3F4B]">Most recommended: <strong>Smile Dental</strong> · 9 of 12</p>
            <Link href="/sample" className="btn btn-sm mt-4 w-full">See the full sample report →</Link>
          </div>
        </div>
      </section>

      {/* Assistants */}
      <section className="border-t border-rule bg-white">
        <div className="mx-auto grid max-w-[1040px] gap-10 px-5 py-20 sm:px-8 md:grid-cols-2">
          <div>
            <div className="eyebrow text-blue">AI assistants</div>
            <h2 className="mt-3 text-[36px] font-semibold leading-[1.08] tracking-[-.04em] sm:text-[44px]">We check the assistants <span className="accent">your customers use.</span></h2>
            <p className="mt-4 max-w-[380px] text-[16px] leading-relaxed text-muted">ChatGPT and Gemini today, with web search on and your city as the location. More are on the way.</p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {([["chatgpt", "ChatGPT", true], ["gemini", "Gemini", true], ["claude", "Claude", false], ["perplexity", "Perplexity", false], ["grok", "Grok", false]] as const).map(([k, n, live]) => (
              <li key={k} className="flex items-center gap-3 border-b border-rule py-3.5">
                <EngineLogo engine={k} size={30} dim={!live} />
                <span className="flex-1 font-medium">{n}</span>
                {live ? <span className="pill-yes">● Live</span> : <span className="pill-soft">Soon</span>}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Categories */}
      <section className="bg-white pb-20">
        <div className="mx-auto max-w-[1040px] px-5 sm:px-8">
          <h2 className="text-[32px] font-semibold leading-tight tracking-[-.04em] sm:text-[40px]">Whatever you run, someone is <span className="accent">asking AI</span> about it.</h2>
          <p className="mt-3 text-[16px] text-muted">We write the questions your customers ask, for your category and your city.</p>
        </div>
        <div className="mt-8 overflow-hidden border-y border-rule bg-page py-4" aria-hidden>
          <div className="flex w-max gap-3" style={{ animation: "marquee 40s linear infinite" }}>
            {[...QUESTIONS, ...QUESTIONS].map((q, i) => (
              <span key={i} className="mono whitespace-nowrap rounded-full border border-rule bg-white px-4 py-2 text-[13px]">“{q}”</span>
            ))}
          </div>
        </div>
        <div className="mx-auto mt-8 grid max-w-[1040px] gap-3 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-3">
          {GROUPS.map(([t, d]) => (
            <div key={t} className="rounded-[20px] border border-rule bg-white p-5">
              <div className="font-semibold">{t}</div>
              <p className="mt-1 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-5 max-w-[1040px] px-5 text-sm text-muted sm:px-8">
          Run an agency? Run 25 prospect reports a month from just a website and city. <Link href="/pricing">Agency plan →</Link>
        </p>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-rule bg-page">
        <div className="mx-auto max-w-[1040px] px-5 py-20 sm:px-8">
          <div className="eyebrow text-blue">How it works</div>
          <h2 className="mt-3 text-[32px] font-semibold tracking-[-.04em] sm:text-[40px]">From “not on the list” to <span className="accent">recommended.</span></h2>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["01 · Scan", "We ask what your customers ask", "Questions for your category and city, on ChatGPT and Gemini.", <span key="a" className="mono block rounded-xl border border-rule bg-white p-3 text-[12px]">“dentist open on Sunday near Zilker”</span>],
              ["02 · See", "Who gets picked, and from where", "The competitors AI names, and the sites it learned them from.", <span key="b" className="mono flex flex-col gap-2 rounded-xl border border-rule bg-white p-3 text-[12px]"><span className="flex justify-between">yelp.com <span className="pill-no">Not listed</span></span><span className="flex justify-between">healthgrades.com <span className="pill-no">Not listed</span></span></span>],
              ["03 · Fix", "Five things to do this week", "Listings, website code and messages, written for you.", <span key="c" className="flex flex-col gap-2 rounded-xl border border-rule bg-white p-3 text-[12px]"><span className="text-muted line-through">☑ Unblock AI crawlers</span><span className="flex justify-between">☐ List on yelp.com <span className="font-semibold text-blue">Copy</span></span></span>],
              ["04 · Track", "A re-check every week", "Fixes take weeks to land. You’ll see when they do.", <span key="d" className="flex items-center justify-between rounded-xl border border-rule bg-white p-3"><svg width="110" height="28" viewBox="0 0 110 28" aria-hidden><polyline points="0,24 20,22 40,23 60,16 80,13 100,6" fill="none" stroke="#3452FF" strokeWidth="2" /></svg><span className="mono text-[12px] text-blue">17 → 41</span></span>],
            ].map(([k, t, d, art]) => (
              <div key={k as string} className="flex flex-col gap-3 rounded-[20px] border border-rule bg-[#FBFBFD] p-5">
                <span className="mono text-[12px] text-blue">{k}</span>
                <div className="text-[17px] font-semibold leading-snug">{t}</div>
                <p className="m-0 flex-1 text-sm leading-relaxed text-muted">{d}</p>
                {art}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* One page */}
      <section className="border-t border-rule bg-white">
        <div className="mx-auto grid max-w-[1040px] items-center gap-10 px-5 py-20 sm:px-8 md:grid-cols-2">
          <div>
            <h2 className="text-[36px] font-semibold leading-tight tracking-[-.04em] sm:text-[44px]">One page. <span className="accent">No dashboards.</span></h2>
            <p className="mt-4 max-w-[400px] text-[16px] leading-relaxed text-muted">No charts to learn, no prompts to write. A score, who’s ahead of you, and a to-do list with copy buttons.</p>
            <Link href="/sample" className="btn mt-6">See a sample report →</Link>
          </div>
          <div className="card p-6 shadow-[0_20px_50px_rgba(11,13,18,.06)]">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-tint text-[28px] font-bold text-blue">17</div>
              <div><div className="text-[20px] font-semibold">Oakline Dental</div><div className="text-sm text-muted">AI named 7 dentists ahead of you.</div></div>
            </div>
            <div className="eyebrow mt-6 text-[11px]">This week</div>
            {[["Allow AI crawlers on your site", "Copy"], ["Get listed on yelp.com", "Copy text"], ["Ask 5 patients for a Google review", "Copy message"]].map(([t, a]) => (
              <div key={t} className="flex items-center justify-between border-b border-rule py-3 text-[15px]"><span>☐ {t}</span><span className="text-sm font-semibold text-blue">{a}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-rule bg-page">
        <div className="mx-auto grid max-w-[1040px] gap-10 px-5 py-20 sm:px-8 md:grid-cols-[1fr_1.6fr]">
          <h2 className="text-[36px] font-semibold leading-tight tracking-[-.04em] sm:text-[44px]">Questions, <span className="accent">answered straight.</span></h2>
          <div>
            {FAQ.map(([q, a]) => (
              <details key={q} className="ans">
                <summary className="!text-[16px] !font-semibold">{q}</summary>
                <p className="mb-4 mt-0 text-[15px] leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-[760px] px-5 py-20 text-center sm:px-8">
          <h2 className="text-[34px] font-semibold leading-tight tracking-[-.04em] sm:text-[44px]">Find out who AI recommends <span className="accent text-[#9DB0FF]">in your city.</span></h2>
          <p className="mt-3 text-[#C9CDD8]">Free. No signup. Real answers as proof.</p>
          <a href="#top" className="btn btn-primary mt-6">Run my free check →</a>
        </div>
      </section>
      <Footer />
    </div>
  );
}

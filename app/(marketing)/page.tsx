import Link from "next/link";
import { EngineLogo, Footer } from "@/components/brand";
import { MarketingHeader } from "@/components/marketing-header";
import { ScanForm } from "@/components/scan-form";
import { engineList, liveEngines } from "@/lib/engine-names";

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

const ENGINES = engineList();
const SOON = ["Gemini", "Claude", "Perplexity"].filter((n) => !liveEngines().includes(n)).join(", ").replace(/, ([^,]*)$/, " and $1");

const FAQ = [
  ["Is this exactly what my customers see?", `Close, not exact. We ask ${ENGINES} with web search on and your city as the location, and keep the same questions every week because answers vary. The apps also personalise by each person’s history, so your score is an estimate, and we show the raw answers so you can judge for yourself.`],
  ["How fast will I start showing up?", "Usually over weeks, not days. AI answers change as the sites they cite change. Weekly re-checks show you when a fix starts to land."],
  ["What do I actually have to do?", "Five things a week, each with the text written for you: a directory listing, a line of website code, a review request. Most take a few minutes."],
  ["Do you post or email anyone for me?", "No. We draft listings, emails and replies; you send them."],
  ["Which AI assistants do you check?", `${ENGINES} today. ${SOON} are next.`],
  ["How much does it cost?", "The check is free. Pro is $12 a month (or $120 a year) for the full report, fixes and weekly tracking. Agencies can track 5 businesses for $49 a month. Both include unlimited free checks and extra full reports on any website (20 or 75 a month). Cancel anytime."],
];

export default function Landing() {
  return (
    <div className="bg-page">
      {/* Hero */}
      <section id="top" className="relative overflow-hidden border-b border-rule">
        <div aria-hidden className="grid-bg absolute inset-0 opacity-55" />
        <Floaters />
        <MarketingHeader transparent />

        <div className="relative mx-auto flex max-w-[880px] flex-col items-center gap-6 px-5 pt-12 text-center sm:px-8 sm:pt-14">
          <span className="rise inline-flex items-center gap-2.5 rounded-full border border-rule bg-white py-1.5 pl-2 pr-3.5 text-[14px] font-medium text-blue">
            <span className="flex -space-x-1.5">
              <EngineLogo engine="chatgpt" size={28} />
              <EngineLogo engine="gemini" size={28} />
              <EngineLogo engine="perplexity" size={28} />
              <EngineLogo engine="claude" size={28} />
            </span>
            Free AI visibility check
          </span>
          <h1 className="rise m-0 text-[44px] font-semibold leading-[.98] tracking-[-.045em] [animation-delay:.08s] sm:text-[64px] lg:text-[78px]">
            Is ChatGPT sending customers to you,<br /> <span className="accent whitespace-nowrap text-[1.15em] text-blue">or next door?</span>
          </h1>
          <p className="rise m-0 max-w-[600px] text-[17px] leading-normal text-muted [animation-delay:.16s] sm:text-[20px]">
            Enter your website and city. See who AI recommends instead of you, and the five fixes that change it.
          </p>
          <div className="rise relative z-30 w-full max-w-[840px] [animation-delay:.24s]">
            <ScanForm />
          </div>
          <div className="rise flex flex-wrap justify-center gap-2.5 text-[14px] [animation-delay:.3s]">
            {["No signup", "Real AI answers as proof", "Built for local businesses"].map((t) => (
              <span key={t} className="rounded-full border border-rule bg-white px-3.5 py-[7px]"><span className="font-bold text-blue">✓</span> {t}</span>
            ))}
          </div>
          <p className="rise m-0 text-[15px] text-muted [animation-delay:.34s]">
            Tracking from $12/mo · <Link href="/sample" className="font-semibold no-underline">See a sample report →</Link>
          </p>
        </div>

        {/* The list you're not on */}
        <div className="relative mx-auto max-w-[980px] px-5 pb-20 pt-14 sm:px-8 sm:pb-[88px] sm:pt-16">
          <div className="rise flex flex-wrap overflow-hidden rounded-[28px] border border-rule bg-white text-left shadow-[0_1px_2px_rgba(11,13,18,.04),0_40px_90px_rgba(11,13,18,.10)] [animation-delay:.4s]">
            <div className="flex min-w-0 flex-[999_1_440px] flex-col gap-4 p-5 sm:px-7 sm:pb-7 sm:pt-[26px]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="flex gap-1 rounded-full bg-[#F2F4F7] p-1 text-[13px] font-semibold">
                  {liveEngines().map((n, i) => <span key={n} className={i === 0 ? "rounded-full bg-white px-3 py-1.5 shadow-[0_1px_2px_rgba(11,13,18,.08)]" : "px-3 py-1.5 text-muted"}>{n}</span>)}
                </span>
                <span className="mono text-[11px] text-muted">LOCATION · AUSTIN, TX</span>
              </div>
              <div className="self-end rounded-[18px_18px_4px_18px] bg-ink px-4 py-[11px] text-[15px] text-white">best dentist in South Austin?</div>
              <div className="text-[15px] text-[#3A3F4B]">Here are the dentists people in South Austin recommend most:</div>
              <ol className="relative m-0 flex list-none flex-col gap-1 p-0">
                <li aria-hidden className="scan-bar absolute inset-x-0 top-0 h-[52px] rounded-xl bg-[rgba(52,82,255,.05)]" />
                {[["SD", "Smile Dental", "yelp.com"], ["DC", "DentCare Austin", "healthgrades.com"], ["AD", "Austin Dental Studio", "yelp.com"]].map(([i, n, d], k) => (
                  <li key={n} className="rise relative flex items-center gap-3 px-2.5 py-[9px]" style={{ animationDelay: `${0.7 + k * 0.2}s` }}>
                    <span className="w-[22px] text-center text-[13px] font-semibold text-muted">{k + 1}</span>
                    <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[10px] bg-[#F2F4F7] text-[13px] font-bold text-[#3A3F4B]">{i}</span>
                    <span className="flex-1 font-semibold">{n}</span>
                    <span className="mono rounded-full border border-[#EDEFF3] bg-page px-[9px] py-[3px] text-[11px] text-muted">{d}</span>
                  </li>
                ))}
                <li className="rise pulse-ring relative mt-1.5 flex items-center gap-3 rounded-[14px] border-[1.5px] border-dashed border-[#B9C2FF] bg-[repeating-linear-gradient(135deg,#F7F8FF_0_10px,#FFFFFF_10px_20px)] px-2.5 py-3 [animation-delay:1.5s]">
                  <span className="w-[22px] text-center text-[13px] font-semibold text-muted">—</span>
                  <span className="flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-[#9AA8FF] bg-white text-[15px] font-bold text-blue">?</span>
                  <span className="min-w-0 flex-1"><strong>Oakline Dental</strong><span className="text-muted"> isn’t in this answer</span></span>
                  <span className="pill-no">Not mentioned</span>
                </li>
              </ol>
            </div>
            <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-[18px] border-t border-[#EDEFF3] bg-[#F9FAFC] p-5 sm:p-7 md:border-l md:border-t-0">
              <div className="mono text-[11px] tracking-[.05em] text-muted">YOUR AI VISIBILITY</div>
              <div>
                <div className="flex items-baseline gap-1 leading-none">
                  <span className="text-[76px] font-bold tracking-[-.06em] text-blue">2</span>
                  <span className="text-[32px] font-semibold tracking-[-.04em] text-[#7A808C]">/12</span>
                </div>
                <div className="mt-1.5 text-[15px] text-[#3A3F4B]">customer questions mentioned you</div>
              </div>
              <div role="img" aria-label="2 of 12 answers mentioned you" className="grid max-w-[220px] grid-cols-6 gap-2">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} className={`rise aspect-square rounded-full ${i === 0 || i === 4 ? "bg-blue" : "bg-[#E6E9F0]"}`} style={{ animationDelay: `${1.7 + i * 0.05}s` }} />
                ))}
              </div>
              <div className="flex gap-3.5 text-[13px] text-muted">
                <span><span className="mr-1.5 inline-block h-[9px] w-[9px] rounded-full bg-blue" />You</span>
                <span><span className="mr-1.5 inline-block h-[9px] w-[9px] rounded-full bg-[#E6E9F0]" />A competitor</span>
              </div>
              <div className="border-t border-[#EDEFF3] pt-3.5 text-[14px] text-[#3A3F4B]">Most recommended: <strong className="text-ink">Smile Dental</strong> · 9 of 12</div>
              <Link href="/sample" className="btn mt-auto">See the full sample report →</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Assistants */}
      <section className="border-t border-rule bg-white">
        <div className="mx-auto grid max-w-[1040px] gap-10 px-5 py-20 sm:px-8 md:grid-cols-2">
          <div>
            <div className="eyebrow text-blue">AI assistants</div>
            <h2 className="mt-3 text-[36px] font-semibold leading-[1.08] tracking-[-.04em] sm:text-[44px]">We check the assistants <span className="accent">your customers use.</span></h2>
            <p className="mt-4 max-w-[380px] text-[16px] leading-relaxed text-muted">{ENGINES} today, with web search on and your city as the location. More are on the way.</p>
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {([["chatgpt", "ChatGPT"], ["gemini", "Gemini"], ["claude", "Claude"], ["perplexity", "Perplexity"], ["grok", "Grok"]] as const).map(([k, n]) => [k, n, liveEngines().includes(n)] as const).map(([k, n, live]) => (
              <li key={k} className="flex items-center gap-3 border-b border-rule py-3.5">
                <EngineLogo engine={k} size={30} dim={!live} />
                <span className="flex-1 font-medium">{n}</span>
                {live ? <span className="pill-yes">● Live</span> : <span className="pill-soft">Coming soon</span>}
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
          Run an agency? Run 25 full reports a month on prospects, from just their website. <Link href="/pricing">Agency plan →</Link>
        </p>
      </section>

      {/* How it works */}
      <section id="how" className="border-t border-rule bg-page">
        <div className="mx-auto max-w-[1040px] px-5 py-20 sm:px-8">
          <div className="eyebrow text-blue">How it works</div>
          <h2 className="mt-3 text-[32px] font-semibold tracking-[-.04em] sm:text-[40px]">From “not on the list” to <span className="accent">recommended.</span></h2>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["01 · Scan", "We ask what your customers ask", `Questions for your category and city, on ${ENGINES}.`, <span key="a" className="mono block rounded-xl border border-rule bg-white p-3 text-[12px]">“dentist open on Sunday near Zilker”</span>],
              ["02 · See", "Who gets picked, and from where", "The competitors AI names, and the sites it learned them from.", <span key="b" className="mono flex flex-col gap-2 rounded-xl border border-rule bg-white p-3 text-[12px]"><span className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">yelp.com</span><span className="pill-no flex-none !px-2 !py-0.5 !text-[11px]">Not listed</span></span><span className="flex items-center justify-between gap-2"><span className="min-w-0 truncate">zocdoc.com</span><span className="pill-no flex-none !px-2 !py-0.5 !text-[11px]">Not listed</span></span></span>],
              ["03 · Fix", "Five things to do this week", "Listings, website code and messages, written for you.", <span key="c" className="flex flex-col gap-2 rounded-xl border border-rule bg-white p-3 text-[12px]"><span className="text-muted line-through">☑ Unblock AI crawlers</span><span className="flex justify-between">☐ List on yelp.com <span className="font-semibold text-blue">Copy</span></span></span>],
              ["04 · Track", "A re-check every week", "Fixes take weeks to land. You’ll see when they do.", <span key="d" className="flex items-center justify-between rounded-xl border border-rule bg-white p-3"><svg width="110" height="28" viewBox="0 0 110 28" aria-hidden><polyline points="0,24 20,22 40,23 60,16 80,13 100,6" fill="none" stroke="#3452FF" strokeWidth="2" /></svg><span className="mono whitespace-nowrap text-[12px] text-blue">17 → 41</span></span>],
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

/** Soft evidence cards drifting at the hero's edges (hidden under 1180px). */
function Floaters() {
  return (
    <>
      <div aria-hidden className="floater left-14 top-[110px] w-[220px] px-4 py-3.5 opacity-55 blur-[2px]" style={{ ["--r" as string]: "-2deg" }}>
        <div className="mono text-[10px] text-muted">GEMINI · “kids dentist South Austin”</div>
        <div className="mt-1.5 text-[13px] leading-[1.7]">1. <strong>Bright Smile Clinic</strong><br />2. <strong>Smile Dental</strong></div>
      </div>
      <div aria-hidden className="floater right-16 top-[90px] w-[240px] px-4 py-3.5 opacity-80" style={{ ["--r" as string]: "2deg", animationDuration: "18s", animationDelay: "-6s" }}>
        <div className="mb-2 text-[13px] font-semibold">Where ChatGPT looked</div>
        <div className="flex flex-wrap gap-1.5 text-[12px]">
          <span className="mono rounded-full bg-[#F2F4F7] px-[9px] py-1">yelp.com</span>
          <span className="mono rounded-full bg-[#F2F4F7] px-[9px] py-1">healthgrades.com</span>
        </div>
      </div>
      <div aria-hidden className="floater left-24 top-[380px] flex items-center gap-2.5 px-3.5 py-[11px] opacity-80" style={{ ["--r" as string]: "2deg", animationDuration: "15s", animationDelay: "-3s" }}>
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-blue text-[12px] text-white">✓</span>
        <span className="text-[13px] font-semibold">Listed on yelp.com</span>
      </div>
      <div aria-hidden className="floater right-24 top-[370px] w-[180px] px-3.5 py-3 opacity-60 blur-[1.5px]" style={{ ["--r" as string]: "-2deg", animationDuration: "20s", animationDelay: "-9s" }}>
        <div className="mono text-[10px] text-muted">SCORE · 8 WEEKS</div>
        <svg width="150" height="34" viewBox="0 0 150 34"><polyline fill="none" stroke="#3452FF" strokeWidth="2.5" strokeLinecap="round" points="2,30 22,29 44,26 66,27 88,20 110,15 130,13 148,5" /></svg>
      </div>
    </>
  );
}

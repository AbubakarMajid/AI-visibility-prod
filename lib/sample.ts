import type { BusinessView, ReportExtras, ScanView, AnswerView } from "@/lib/views";

/** Static sample report (Oakline Dental, South Austin) for /sample. Matches the design's sample data. */

export const sampleBusiness: BusinessView = {
  id: "sample",
  name: "Oakline Dental",
  aliases: [],
  category: "dentist",
  categoryLabel: "dentist",
  city: "South Austin",
  region: "TX",
  place: "South Austin, TX",
  domain: "oaklinedental.com",
  website: "https://oaklinedental.com",
  ownerId: null,
  tracked: true,
  trackingPaused: false,
  nextScanAt: null,
  siteFacts: null,
};

const Q = [
  "best dentist in South Austin",
  "dentist open on Sunday near Zilker",
  "dental implants clinic in Austin",
  "kids dentist in South Austin",
  "affordable dentist in South Austin",
  "emergency dentist open late in Austin",
  "invisalign provider South Austin reviews",
  "dentist that takes walk-ins near South Lamar",
  "highest rated family dentist Austin 78704",
  "gentle dentist for anxious patients in Austin",
];
const C = ["Smile Dental", "DentCare Austin", "Austin Dental Studio", "Bright Smile Clinic", "South Austin Family Dentistry", "The Tooth Company", "Riverside Dental Care"];

const hits: Record<string, number> = { "gemini:2": 4, "gemini:4": 2, "chatgpt:9": 3 };

function answer(engine: "chatgpt" | "gemini", n: number): AnswerView {
  const key = `${engine}:${n}`;
  const rank = hits[key] ?? null;
  const names = [C[(n + (engine === "gemini" ? 1 : 0)) % 7], C[(n + 2) % 7], C[(n + 4) % 7]];
  const list = [...names];
  if (rank) list.splice(rank - 1, 0, "Oakline Dental");
  const text =
    n === 2 && engine === "gemini"
      ? "Clinics with Sunday hours: DentCare Austin, Smile Dental, Bright Smile Clinic, and Oakline Dental (confirm by phone)."
      : `Here are some well-regarded options for “${Q[n - 1]}”:\n${list.map((x, i) => `${i + 1}. ${x}${i === 0 ? ", cosmetic and general care" : i === 1 ? ", strong reviews on Yelp" : ""}`).join("\n")}\nCheck recent reviews on Yelp and Healthgrades before booking.`;
  return { id: key, engine, question: Q[n - 1], questionNo: n, status: "done", text, hit: !!rank, rank, names, error: null };
}

const answers = Q.flatMap((_, i) => [answer("chatgpt", i + 1), answer("gemini", i + 1)]);

export const sampleScan: ScanView = {
  id: "sample",
  kind: "full",
  status: "done",
  total: 20,
  answered: 20,
  failed: 0,
  score: 15,
  label: "Low",
  hits: 3,
  links: 1,
  linkRate: 5,
  perEngine: { chatgpt: { hits: 1, answered: 10, total: 10, failed: 0 }, gemini: { hits: 2, answered: 10, total: 10, failed: 0 } },
  answers,
  competitors: [
    { name: "Smile Dental", domain: "smiledental.com", count: 15, bestRank: 1 },
    { name: "DentCare Austin", domain: null, count: 13, bestRank: 1 },
    { name: "Austin Dental Studio", domain: null, count: 10, bestRank: 2 },
    { name: "Bright Smile Clinic", domain: null, count: 8, bestRank: 2 },
    { name: "South Austin Family Dentistry", domain: null, count: 6, bestRank: 1 },
    { name: "The Tooth Company", domain: null, count: 5, bestRank: 2 },
    { name: "Riverside Dental Care", domain: null, count: 3, bestRank: 3 },
  ],
  sources: [
    { domain: "yelp.com", topUrl: "https://www.yelp.com", title: null, count: 7, kind: "directory", listsYou: false },
    { domain: "healthgrades.com", topUrl: "https://www.healthgrades.com", title: null, count: 5, kind: "directory", listsYou: false },
    { domain: "austin.culturemap.com", topUrl: null, title: "12 Best Dentists in Austin", count: 4, kind: "blog", listsYou: false },
    { domain: "zocdoc.com", topUrl: null, title: null, count: 3, kind: "directory", listsYou: true },
    { domain: "reddit.com", topUrl: null, title: null, count: 2, kind: "social", listsYou: null },
  ],
  createdAt: "2026-12-20T03:00:00Z",
  finishedAt: "2026-12-20T03:01:00Z",
};

const robots = "# Let AI search tools read the site\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: GPTBot\nAllow: /\n\nUser-agent: Google-Extended\nAllow: /";
const jsonLd = `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Dentist",
  "name": "Oakline Dental",
  "url": "https://oaklinedental.com",
  "telephone": "[YOUR PHONE]",
  "address": { "@type": "PostalAddress", "streetAddress": "[YOUR STREET ADDRESS]", "addressLocality": "South Austin", "addressRegion": "TX", "addressCountry": "US" },
  "openingHours": ["Mo-Sa 10:00-20:00", "Su 11:00-17:00"]
}
</script>`;

export const sampleExtras: ReportExtras = {
  siteChecks: [
    { key: "robots", status: "fail", label: "It blocks AI from reading it", detail: "ChatGPT and Google’s AI are told to skip your pages.", fix: "robots" },
    { key: "jsonld", status: "fail", label: "No business details for AI", detail: "Name, address and hours in a format AI trusts.", fix: "schema" },
    { key: "faq", status: "fail", label: "No answers to common questions", detail: "AI quotes short, direct answers, like your Sunday hours.", fix: "faq" },
    { key: "phone", status: "check", label: "Phone number doesn't match what AI quotes", detail: "Use the same number everywhere." },
    { key: "https", status: "pass", label: "Secure (HTTPS)", detail: "" },
    { key: "services", status: "pass", label: "Clear services", detail: "" },
    { key: "title", status: "pass", label: "Good page title", detail: "" },
    { key: "city", status: "pass", label: "Mentions Austin", detail: "" },
    { key: "speed", status: "pass", label: "Loads quickly", detail: "" },
  ],
  fixPack: {
    json_ld: jsonLd,
    robots_txt: robots,
    faqs: [
      { q: "Are you open on Sundays?", a: "Yes. Oakline Dental in South Austin is open Sundays, 11am to 5pm." },
      { q: "Do you see emergency patients?", a: "Yes. Call us and we’ll see you the same day where we can." },
      { q: "Do you treat children?", a: "Yes. We see patients of all ages, including first visits for toddlers." },
      { q: "Do you take insurance?", a: "We accept most major PPO plans. [LIST YOUR PLANS]" },
      { q: "Where do I park?", a: "Free parking is available behind the building on [STREET]." },
    ],
    gbp_description: "Oakline Dental is a family dental practice in South Austin, TX, open seven days a week including Sundays. We offer check-ups, cleaning, fillings, root canal treatment and [YOUR SERVICES].",
    gbp_categories: ["Dentist", "Dental clinic", "Emergency dental service"],
    llms_txt: "# Oakline Dental\n> Family dental clinic in South Austin, Texas. Open 7 days.\n\n## Pages\n- [Services](https://oaklinedental.com/services)\n- [Contact and hours](https://oaklinedental.com/contact)",
    listing_description: "Oakline Dental is a family dental practice in South Austin, TX, open seven days a week. Check-ups, cleaning, fillings, implants and emergency care.",
    review_request: "Hi [NAME], thanks for visiting Oakline Dental. If you were happy with your visit, would you leave us a quick Google review? It helps neighbours find us: [REVIEW LINK]",
    pitch_email: "Hi [AUTHOR NAME], I run Oakline Dental in South Austin. We’re open seven days, including Sundays, which readers often ask about. Would you consider us for your list? Happy to share anything you need.",
  },
  tasks: [
    { key: "source:yelp.com", title: "Get listed on yelp.com", detail: "AI used it in 7 of 20 answers. Your description is written.", action: "copy_open", action_label: "Copy & open ↗", copy: "Oakline Dental is a family dental practice in South Austin, TX…", href: "https://yelp.com", impact: 17 },
    { key: "site:robots", title: "Let AI read your website", detail: "Your robots.txt tells AI search to skip you. Send this to whoever runs your site.", action: "copy", action_label: "Copy fix", copy: robots, href: null, impact: 11 },
    { key: "source:healthgrades.com", title: "Get listed on healthgrades.com", detail: "Used in 5 answers. Same description works.", action: "copy_open", action_label: "Copy & open ↗", copy: "Oakline Dental is a family dental practice in South Austin, TX…", href: "https://healthgrades.com", impact: 15 },
    { key: "site:jsonld", title: "Add your business details to your homepage", detail: "One block of code. Send it to whoever runs your site.", action: "anchor", action_label: "Get code", copy: jsonLd, href: "#paste", impact: 9 },
    { key: "reviews", title: "Ask 5 happy patients for a Google review", detail: "Reviews are one of the signals AI repeats. Your message is written.", action: "copy", action_label: "Copy message", copy: "Hi [NAME], thanks for visiting Oakline Dental…", href: null, impact: 6 },
  ],
  changes: null,
};

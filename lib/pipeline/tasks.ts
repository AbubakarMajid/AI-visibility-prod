import type { SiteCheck } from "./site-rules";

export type Task = {
  key: string;           // stable across weeks, used by task_progress
  title: string;
  detail: string;
  action: "copy_open" | "copy" | "pitch" | "anchor";
  action_label: string;
  copy: string | null;   // copy-ready text
  href: string | null;
  impact: number;
};

export type TaskSource = {
  domain: string;
  top_url: string | null;
  title: string | null;
  count: number;
  kind: string;
  lists_you: boolean | null;
  competitors_listed?: number;
};

type Texts = { listing_description: string; robots_txt: string; json_ld: string; faqs: { q: string; a: string }[]; llms_txt: string; review_request: string; pitch_email: string };

const CHECK_TASKS: Record<string, { impact: number; title: string; detail: string; label: string; copy: (t: Texts) => string; action: Task["action"] }> = {
  robots: { impact: 11, title: "Let AI read your website", detail: "Your robots.txt tells AI search to skip you. Send this to whoever runs your site.", label: "Copy fix", copy: (t) => t.robots_txt, action: "copy" },
  jsonld: { impact: 9, title: "Add your business details to your homepage", detail: "One block of code. Send it to whoever runs your site.", label: "Get code", copy: (t) => t.json_ld, action: "anchor" },
  faq: { impact: 8, title: "Answer 5 common questions on your site", detail: "AI quotes short, direct answers. Yours are written.", label: "Get 5 answers", copy: (t) => t.faqs.map((f) => `${f.q}\n${f.a}`).join("\n\n"), action: "anchor" },
  phone: { impact: 7, title: "Use one phone number everywhere", detail: "AI quotes a different number from your website.", label: "Copy fix", copy: () => "Update your phone number on Google, Yelp and other listings to match your website.", action: "copy" },
  llms: { impact: 5, title: "Add an llms.txt file", detail: "A plain summary AI tools can read. Ready to upload.", label: "Copy file", copy: (t) => t.llms_txt, action: "copy" },
};

/**
 * Rank fix candidates by impact and keep the top 5: sources that list
 * competitors but not you, then failing site checks, then reviews.
 */
export function buildTasks(opts: { sources: TaskSource[]; checks: SiteCheck[]; texts: Texts; totalAnswers: number; customerWord?: string }): Task[] {
  const out: Task[] = [];

  for (const s of opts.sources) {
    if (s.lists_you || (s.kind !== "directory" && s.kind !== "blog")) continue;
    if (s.domain === "google.com") continue; // covered by the Google profile text
    const isBlog = s.kind === "blog";
    out.push({
      key: `source:${s.domain}`,
      title: isBlog ? `Get into “${(s.title ?? s.domain).slice(0, 60)}”` : `Get listed on ${s.domain}`,
      detail: isBlog
        ? `AI cited this list in ${s.count} of ${opts.totalAnswers} answers. Your pitch email is written.`
        : `AI used it in ${s.count} of ${opts.totalAnswers} answers. Your description is written.`,
      action: isBlog ? "pitch" : "copy_open",
      action_label: isBlog ? "Copy pitch email" : "Copy & open ↗",
      copy: isBlog ? opts.texts.pitch_email : opts.texts.listing_description,
      href: isBlog ? s.top_url : `https://${s.domain}`,
      impact: 10 + s.count,
    });
  }

  for (const c of opts.checks) {
    const t = CHECK_TASKS[c.key];
    if (!t || c.status === "pass") continue;
    out.push({ key: `site:${c.key}`, title: t.title, detail: t.detail, action: t.action, action_label: t.label, copy: t.copy(opts.texts), href: t.action === "anchor" ? "#paste" : null, impact: t.impact });
  }

  out.push({
    key: "reviews",
    title: `Ask 5 happy ${opts.customerWord ?? "customers"} for a Google review`,
    detail: "Reviews are one of the signals AI repeats. Your message is written.",
    action: "copy",
    action_label: "Copy message",
    copy: opts.texts.review_request,
    href: null,
    impact: 6,
  });

  return out.sort((a, b) => b.impact - a.impact).slice(0, 5);
}

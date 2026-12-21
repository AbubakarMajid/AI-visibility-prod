import "server-only";
import { safeFetch } from "@/lib/safe-fetch";
import { readSite, type SiteFacts } from "./resolve-business";
import { checkPhones, robotsBlocks, type SiteCheck } from "./site-rules";

export type { SiteCheck } from "./site-rules";

/** Rule-based website checks. Exact, because they read the site directly. */
export async function auditSite(opts: {
  website: string;
  city: string;
  answerTexts: string[];
  services: string[];
}): Promise<{ checks: SiteCheck[]; facts: SiteFacts | null }> {
  const origin = new URL(opts.website).origin;
  const t0 = Date.now();
  const [home, robots, llms] = await Promise.allSettled([
    safeFetch(opts.website),
    safeFetch(`${origin}/robots.txt`, 5000),
    safeFetch(`${origin}/llms.txt`, 5000),
  ]);
  const loadMs = Date.now() - t0;
  const checks: SiteCheck[] = [];

  const page = home.status === "fulfilled" && home.value.status < 400 ? home.value : null;
  const facts = page ? readSite(page.body, page.url) : null;

  // 1. robots.txt blocks AI crawlers
  const robotsTxt = robots.status === "fulfilled" && robots.value.status < 400 && !/html/i.test(robots.value.contentType) ? robots.value.body : "";
  const blocked = robotsBlocks(robotsTxt);
  checks.push(
    blocked.length
      ? { key: "robots", status: "fail", label: "It blocks AI from reading it", detail: `robots.txt tells ${blocked.join(", ")} to skip your pages.`, fix: "robots" }
      : { key: "robots", status: "pass", label: "AI crawlers allowed", detail: "robots.txt lets ChatGPT and Google's AI read your pages." },
  );

  // 2. LocalBusiness JSON-LD
  checks.push(
    facts?.hasLocalBusinessJsonLd
      ? { key: "jsonld", status: "pass", label: "Business details for AI", detail: "LocalBusiness structured data found." }
      : { key: "jsonld", status: "fail", label: "No business details for AI", detail: "Name, address and hours in a format AI trusts.", fix: "schema" },
  );

  // 3. FAQ content
  checks.push(
    facts?.hasFaq
      ? { key: "faq", status: "pass", label: "Answers common questions", detail: "FAQ content found on the homepage." }
      : { key: "faq", status: "fail", label: "No answers to common questions", detail: "AI quotes short, direct answers, like your opening hours.", fix: "faq" },
  );

  // 4. llms.txt
  const hasLlms = llms.status === "fulfilled" && llms.value.status === 200 && !/html/i.test(llms.value.contentType) && llms.value.body.trim().length > 20;
  checks.push(
    hasLlms
      ? { key: "llms", status: "pass", label: "Has llms.txt", detail: "A plain summary for AI tools." }
      : { key: "llms", status: "fail", label: "No llms.txt", detail: "A short plain-text summary that AI tools can read.", fix: "llms" },
  );

  // 5. Phone differs from the one AI quotes
  const phone = checkPhones(facts?.phones ?? [], opts.answerTexts);
  checks.push(
    phone === "mismatch"
      ? { key: "phone", status: "check", label: "Phone number doesn't match what AI quotes", detail: "Use the same number everywhere." }
      : { key: "phone", status: "pass", label: phone === "match" ? "Phone number matches" : "Phone number", detail: phone === "match" ? "AI quotes the number on your site." : "AI answers didn't quote a different number." },
  );

  // Already fine (or not): the quieter checks
  const isHttps = (page?.url ?? opts.website).startsWith("https://");
  checks.push({ key: "https", status: isHttps ? "pass" : "fail", label: isHttps ? "Secure (HTTPS)" : "Not secure (no HTTPS)", detail: "" });
  const title = facts?.title ?? "";
  const goodTitle = title.length >= 10 && title.length <= 70;
  checks.push({ key: "title", status: goodTitle ? "pass" : "check", label: goodTitle ? "Good page title" : "Page title needs work", detail: title ? `“${title.slice(0, 80)}”` : "No title found." });
  const cityWord = (opts.city ?? "").split(",")[0].trim();
  if (cityWord) {
    // Only for businesses with a location; online businesses skip this check.
    const mentionsCity = !!facts && `${facts.title} ${facts.description} ${facts.text}`.toLowerCase().includes(cityWord.toLowerCase());
    checks.push({ key: "city", status: mentionsCity ? "pass" : "fail", label: mentionsCity ? `Mentions ${cityWord}` : `Doesn't mention ${cityWord}`, detail: "" });
  }
  const servicesShown = !!facts && opts.services.some((s) => facts.text.toLowerCase().includes(s.toLowerCase().split(" ")[0]));
  checks.push({ key: "services", status: servicesShown ? "pass" : "check", label: servicesShown ? "Clear services" : "Services hard to find", detail: "" });
  const fast = !!page && loadMs < 3000;
  checks.push({ key: "speed", status: fast ? "pass" : "check", label: fast ? "Loads quickly" : "Loads slowly", detail: page ? `${(loadMs / 1000).toFixed(1)} s` : "Did not load." });

  return { checks, facts };
}

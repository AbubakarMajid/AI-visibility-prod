import "server-only";
import * as cheerio from "cheerio";
import { z } from "zod";
import { structured } from "@/lib/llm";
import { safeFetch } from "@/lib/safe-fetch";
import { linksDomain, mentionsName } from "./match";
import type { SourceKind } from "./rollup";

export type ReviewedSource = {
  id: string;
  domain: string;
  top_url: string | null;
  title: string | null;
  count: number;
  kind: SourceKind;
  lists_you: boolean | null;
  how_to: string | null;
};

const PageVerdict = z.object({
  page_type: z.enum(["directory", "roundup", "forum_thread", "public_list", "business_website", "other"]),
  businesses_listed: z.number().int().min(0).max(500),
  how_to: z.string().nullable(),
});

const SYSTEM = `You classify a web page that an AI assistant cited when recommending businesses.
page_type:
- directory: a listing or review platform where businesses have profiles (Yelp, G2, Clutch, a local directory).
- roundup: an editorial article or blog post that recommends or ranks several businesses ("best X in Y", "top 10 tools").
- forum_thread: a discussion thread (Reddit, Quora, a forum) where people recommend businesses.
- public_list: a public, editable list such as a GitHub "awesome" list or a community-maintained wiki list.
- business_website: the website of one single business (its homepage, services or about page).
- other: anything else (docs, help pages, news about one company, app store pages, hosting, institutions).
businesses_listed: how many distinct businesses the page names or recommends.
how_to: what the owner of the business named in the input should do to get onto THIS page, as one imperative sentence of at most 16 words (e.g. "Claim your free profile and add photos and hours.", "Email the editor to suggest your business for the next update.", "Reply with a helpful answer and say you're the owner.", "Open a pull request adding your one-line entry."). Never mention any other business by name. Null for business_website and other.
Never invent facts about the page. Output JSON only.`;

/** Turn a model verdict into a kind; a "list" must actually list more than one business. */
function kindFrom(v: z.infer<typeof PageVerdict>, fallback: SourceKind): SourceKind {
  switch (v.page_type) {
    case "directory":
      // Editorial sites (Eater maps, Michelin) have no profiles to claim.
      return fallback === "blog" ? "blog" : "directory";
    case "roundup":
      return v.businesses_listed >= 2 ? "blog" : "other";
    case "forum_thread":
      return "community";
    case "public_list":
      return v.businesses_listed >= 2 ? "community" : "other";
    case "business_website":
      return fallback === "directory" ? "directory" : "competitor";
    default:
      return fallback === "directory" || fallback === "community" ? fallback : "other";
  }
}

/**
 * Read the most-cited pages that could be listing opportunities: set
 * `lists_you` by string match, and let a small model decide what the page
 * really is (a roundup, a thread, a competitor's own site...) and how to get
 * onto it. Pages that can't be fetched keep their domain-based kind; an
 * unknown `site` that can't be read is never suggested.
 */
export async function reviewSources(
  rows: ReviewedSource[],
  biz: { name: string; aliases: string[]; domain: string | null; category: string; city: string },
  limit = 8,
): Promise<ReviewedSource[]> {
  const candidates = rows.filter((r) => r.kind !== "other" && r.kind !== "competitor" && r.kind !== "social").slice(0, limit);
  await Promise.all(
    candidates.map(async (r) => {
      if (!r.top_url) return;
      let text = "";
      try {
        const page = await safeFetch(r.top_url, 6000); // follows Gemini's redirect links too
        const $ = cheerio.load(page.body);
        $("script, style, noscript, svg").remove();
        text = $("body").text().replace(/\s+/g, " ").trim();
        r.lists_you = mentionsName(text, biz.name, biz.aliases) || linksDomain(page.body, [], biz.domain);
        r.top_url = page.url;
        r.title ??= $("title").first().text().trim() || null;
      } catch {
        return; // blocked or slow: keep the domain-based kind, lists_you unknown
      }
      if (text.length < 200) return;
      try {
        const v = await structured({
          schema: PageVerdict,
          name: "page_verdict",
          system: SYSTEM,
          input: `The owner of "${biz.name}" (a ${biz.category}${biz.city ? ` in ${biz.city}` : ", online"}) wants to be listed on this page.\nURL: ${r.top_url}\nTitle: ${r.title ?? ""}\n\nPage text (truncated):\n${text.slice(0, 5000)}`,
          timeoutMs: 20_000,
        });
        const editorialAsDirectory = r.kind === "blog" && v.page_type === "directory";
        r.kind = kindFrom(v, r.kind);
        const how = v.how_to?.trim() ?? "";
        // Drop advice that's long or names someone else; the task has a default line.
        r.how_to = !editorialAsDirectory && ["directory", "blog", "community"].includes(r.kind) && how && how.split(/\s+/).length <= 22 && !/[“"][^”"]+[”"]/.test(how) ? how : null;
      } catch (e) {
        console.error("reviewSources: verdict failed", r.domain, e);
      }
    }),
  );
  return rows;
}

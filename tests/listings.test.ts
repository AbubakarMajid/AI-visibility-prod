import { describe, expect, it } from "vitest";
import { foundationFor, LOCAL_FOUNDATION, ONLINE_FOUNDATION } from "@/lib/pipeline/listing-catalog";
import { listingTask, mergeListingTasks, type Task, type TaskListing } from "@/lib/pipeline/tasks";

const texts = { listing_description: "DESC", robots_txt: "", json_ld: "", faqs: [], llms_txt: "", review_request: "", pitch_email: "PITCH", community_reply: "REPLY", list_entry: "LINE" };
const row = (o: Partial<TaskListing>): TaskListing => ({ key: "yelp", group: "foundation", name: "Yelp", domain: "yelp.com", url: null, state: "not_found", action: "listed", why: "Why.", how: "How.", signup: "https://biz.yelp.com/", weight: 4, ...o });

describe("foundationFor", () => {
  it("uses the local list plus industry sites when there's a location", () => {
    const keys = foundationFor({ city: "Austin", category: "dentist", services: [] }, "dental").map((p) => p.key);
    expect(keys).toEqual([...LOCAL_FOUNDATION.map((p) => p.key), "healthgrades"]);
  });
  it("uses the online list without a location, adding GitHub only for developer tools", () => {
    expect(foundationFor({ city: "", category: "other", services: ["AI essay generation"] }, null).map((p) => p.key)).toEqual(ONLINE_FOUNDATION.map((p) => p.key));
    expect(foundationFor({ city: "", category: "other", services: ["REST API for invoices"] }, null).map((p) => p.key)).toContain("github");
  });
  it("recognises profile URLs and ignores share links", () => {
    const fb = LOCAL_FOUNDATION.find((p) => p.key === "facebook")!;
    expect(fb.profile.test("https://www.facebook.com/oaklinedental")).toBe(true);
    expect(fb.profile.test("https://www.facebook.com/sharer/sharer.php?u=x")).toBe(false);
    const g2 = ONLINE_FOUNDATION.find((p) => p.key === "g2")!;
    expect(g2.profile.test("https://www.g2.com/products/essayflow/reviews")).toBe(true);
    expect(g2.profile.test("https://www.g2.com/categories/ai-writing")).toBe(false);
  });
});

describe("listing tasks", () => {
  it("only recommends sites we checked and didn't find them on", () => {
    expect(listingTask(row({ state: "listed" }), texts)).toBeNull();
    expect(listingTask(row({ state: "unknown" }), texts)).toBeNull();
    const t = listingTask(row({}), texts)!;
    expect(t.title).toBe("Get listed on Yelp");
    expect(t.copy).toBe("DESC");
    expect(t.href).toBe("https://biz.yelp.com/");
  });
  it("picks the right copy for articles, threads and lists", () => {
    expect(listingTask(row({ group: "niche", key: "niche:blog.com", action: "covered", name: "Best tools" }), texts)!.copy).toBe("PITCH");
    expect(listingTask(row({ group: "niche", key: "niche:reddit.com", domain: "reddit.com", action: "join" }), texts)!.copy).toBe("REPLY");
    expect(listingTask(row({ group: "niche", key: "niche:github.com", domain: "github.com", isList: true, name: "awesome-x" }), texts)!.copy).toBe("LINE");
  });
  it("merges into the top 5 without repeating a site", () => {
    const base: Task[] = [
      { key: "source:zocdoc.com", title: "Get listed on zocdoc.com", detail: "", action: "copy_open", action_label: "", copy: "", href: null, impact: 12 },
      { key: "site:robots", title: "robots", detail: "", action: "copy", action_label: "", copy: "", href: null, impact: 11 },
      { key: "reviews", title: "reviews", detail: "", action: "copy", action_label: "", copy: "", href: null, impact: 6 },
    ];
    const out = mergeListingTasks(base, [row({}), row({ group: "niche", key: "niche:zocdoc.com", domain: "zocdoc.com", weight: 5 })], texts);
    expect(out.map((t) => t.key)).toEqual(["source:zocdoc.com", "site:robots", "listing:yelp", "reviews"]);
  });
});

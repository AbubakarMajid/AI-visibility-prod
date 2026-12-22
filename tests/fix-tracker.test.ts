import { describe, expect, it } from "vitest";
import { buildFixList, verifyFix, type LatestEvidence } from "@/lib/fix-tracker";
import type { Task } from "@/lib/pipeline/tasks";

const evidence: LatestEvidence = {
  scanAt: "2026-12-15T00:00:00Z",
  score: 40,
  siteChecks: [{ key: "schema", status: "pass" }, { key: "robots", status: "fail" }, { key: "faq", status: "check" }],
  listings: [
    { key: "g2", state: "listed", url: "https://g2.com/products/x", name: "G2" },
    { key: "yelp", state: "not_found", url: null, name: "Yelp" },
    { key: "bing", state: "unknown", url: null, name: "Bing Places" },
  ],
  sources: [{ domain: "www.techradar.com", listsYou: true, topUrl: "https://techradar.com/best" }, { domain: "zapier.com", listsYou: false, topUrl: null }],
  citedWhenNamed: ["reddit.com"],
};
const before = "2026-12-10T00:00:00Z";

describe("verifyFix", () => {
  it("waits for a scan that ran after the fix was marked done", () => {
    expect(verifyFix("site:schema", "2026-12-16T00:00:00Z", evidence)).toEqual({ state: "pending" });
    expect(verifyFix("site:schema", before, null)).toEqual({ state: "pending" });
  });

  it("checks website fixes against this week's website checks", () => {
    expect(verifyFix("site:schema", before, evidence).state).toBe("confirmed");
    expect(verifyFix("site:robots", before, evidence).state).toBe("not_yet");
    expect(verifyFix("site:faq", before, evidence).state).toBe("unknown");
  });

  it("checks listings, never calling an unchecked site missing", () => {
    expect(verifyFix("listing:g2", before, evidence)).toMatchObject({ state: "confirmed", url: "https://g2.com/products/x" });
    expect(verifyFix("listing:yelp", before, evidence).state).toBe("not_yet");
    expect(verifyFix("listing:bing", before, evidence).state).toBe("unknown");
    expect(verifyFix("listing:g2", before, { ...evidence, listings: null })).toEqual({ state: "pending" });
  });

  it("checks coverage on cited sites", () => {
    expect(verifyFix("source:techradar.com", before, evidence).state).toBe("confirmed");
    expect(verifyFix("source:reddit.com", before, evidence).state).toBe("confirmed");
    expect(verifyFix("source:zapier.com", before, evidence).state).toBe("not_yet");
    expect(verifyFix("source:forbes.com", before, evidence).state).toBe("unknown");
  });

  it("can't check other kinds of fixes", () => {
    expect(verifyFix("reviews", before, evidence)).toEqual({ state: "self" });
  });
});

const task = (key: string, impact: number, title = key): Task => ({ key, title, detail: "", action: "copy", action_label: "Copy", copy: null, href: null, impact });

describe("buildFixList", () => {
  it("merges every report's tasks, newest wording wins, and orders by state then impact", () => {
    const fixes = buildFixList(
      [
        { at: "2026-12-08T00:00:00Z", tasks: [task("site:schema", 9, "Old title"), task("reviews", 5)] },
        { at: "2026-12-15T00:00:00Z", tasks: [task("site:schema", 9, "New title"), task("listing:g2", 8), task("source:zapier.com", 7)] },
      ],
      [
        { task_key: "site:schema", status: "done", done_at: before, started_at: null, score_at_done: 30 },
        { task_key: "source:zapier.com", status: "in_progress", done_at: null, started_at: before, score_at_done: null },
        { task_key: "reviews", status: "skipped", done_at: null, started_at: null, score_at_done: null },
      ],
      evidence,
    );
    expect(fixes.map((f) => [f.key, f.status])).toEqual([
      ["source:zapier.com", "in_progress"],
      ["listing:g2", "todo"],
      ["site:schema", "done"],
      ["reviews", "skipped"],
    ]);
    const schema = fixes.find((f) => f.key === "site:schema")!;
    expect(schema.title).toBe("New title");
    expect(schema.firstSeen).toBe("2026-12-08T00:00:00Z");
    expect(schema.scoreAtDone).toBe(30);
    expect(schema.verification?.state).toBe("confirmed");
    expect(fixes.find((f) => f.key === "listing:g2")!.verification).toBeNull();
  });
});

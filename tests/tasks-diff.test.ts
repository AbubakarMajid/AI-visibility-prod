import { describe, expect, it } from "vitest";
import { alertReasons, diffScans, type DiffInput } from "@/lib/pipeline/diff";
import { buildTasks } from "@/lib/pipeline/tasks";
import type { SiteCheck } from "@/lib/pipeline/site-rules";

const texts = { listing_description: "L", robots_txt: "R", json_ld: "J", faqs: [{ q: "Q", a: "A" }], llms_txt: "T", review_request: "RR", pitch_email: "P" };

describe("buildTasks", () => {
  const checks: SiteCheck[] = [
    { key: "robots", status: "fail", label: "", detail: "" },
    { key: "jsonld", status: "fail", label: "", detail: "" },
    { key: "faq", status: "fail", label: "", detail: "" },
    { key: "https", status: "pass", label: "", detail: "" },
  ];
  it("puts unlisted sources first, then site checks, keeps 5", () => {
    const tasks = buildTasks({
      sources: [
        { domain: "yelp.com", top_url: null, title: null, count: 7, kind: "directory", lists_you: false },
        { domain: "healthgrades.com", top_url: null, title: null, count: 5, kind: "directory", lists_you: false },
        { domain: "zocdoc.com", top_url: null, title: null, count: 4, kind: "directory", lists_you: true },
        { domain: "smiledental.com", top_url: null, title: null, count: 9, kind: "site", lists_you: false },
      ],
      checks,
      texts,
      totalAnswers: 20,
    });
    expect(tasks.map((t) => t.key)).toEqual(["source:yelp.com", "source:healthgrades.com", "site:robots", "site:jsonld", "site:faq"]);
    expect(tasks[0].detail).toContain("7 of 20");
    expect(tasks[0].copy).toBe("L");
  });
  it("falls back to reviews when there is little else", () => {
    const tasks = buildTasks({ sources: [], checks: [], texts, totalAnswers: 12 });
    expect(tasks.map((t) => t.key)).toEqual(["reviews"]);
  });
});

describe("diffScans", () => {
  const a = (question: string, hit: boolean, engine = "chatgpt") => ({ engine, question, status: "done", mentioned: hit, linked: false });
  const prev: DiffInput = {
    score: 20,
    answers: [a("q1", true), a("q2", false), a("q3", true)],
    competitors: [{ name: "Smile Dental", count: 9 }, { name: "DentCare", count: 5 }],
  };
  it("finds gained and lost questions, new top-5 competitors and the score change", () => {
    const cur: DiffInput = {
      score: 10,
      answers: [a("q1", false), a("q2", true), a("q3", true), a("q4", true)],
      competitors: [{ name: "Smile Dental", count: 9 }, { name: "Bright Smile Clinic", count: 6 }],
    };
    const c = diffScans(cur, prev);
    expect(c.score_delta).toBe(-10);
    expect(c.gained).toEqual([{ engine: "chatgpt", question: "q2" }]);
    expect(c.lost).toEqual([{ engine: "chatgpt", question: "q1" }]);
    expect(c.new_competitors).toEqual(["Bright Smile Clinic"]);
    expect(alertReasons(c)).toEqual({ scoreDrop: true, newCompetitor: true });
  });
  it("has nothing to compare on the first scan", () => {
    expect(diffScans(prev, null).score_delta).toBe(null);
  });
  it("does not alert on a small drop", () => {
    expect(alertReasons(diffScans({ ...prev, score: 16 }, prev)).scoreDrop).toBe(false);
  });
});

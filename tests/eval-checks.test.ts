import { describe, expect, it } from "vitest";
import { answerChecks, extractionChecks, isRefusal, placeIn, questionChecks, similarity, themeChecks } from "@/evals/checks";

const pass = (checks: { id: string; pass: boolean }[], id: string) => checks.find((c) => c.id === id)?.pass;
const ten = (qs: string[]) => qs.map((q) => ({ q, intent: "best" }));

describe("eval rules: questions", () => {
  const good = ten([
    "which ai essay writer helps students draft research papers",
    "ai essay writer for argumentative essays with strong structure",
    "citation generator that handles apa and mla for essays",
    "most trusted citation generator for long reference lists",
    "plagiarism-free essay writing tool for college assignments",
    "ai writing tool that keeps academic essays original",
    "essay helper for students who struggle with thesis statements",
    "reliable reference formatting tool for university coursework",
    "ai tool that turns essay outlines into full drafts",
    "writing assistant that improves flow in academic papers",
  ]);
  const themes = ["ai essay writer", "citation generator", "plagiarism-free essay writing"];

  it("passes a clean online set", () => {
    const c = questionChecks(good, themes, { brands: ["writewisely"], city: null });
    expect(c.filter((x) => !x.pass)).toEqual([]);
  });

  it("catches brands, price questions, places and near duplicates", () => {
    const bad = [...good];
    bad[0] = { q: "is writewisely good for essays", intent: "trust" };
    bad[1] = { q: "cheapest citation generator for students", intent: "best" };
    bad[2] = { q: "best ai essay writer in london", intent: "best" };
    bad[3] = { q: "plagiarism-free essay writing tool for college assignments", intent: "best" };
    const c = questionChecks(bad, themes, { brands: ["writewisely"], city: null });
    expect(pass(c, "no_brand_names")).toBe(false);
    expect(pass(c, "no_price_or_alternatives")).toBe(false);
    expect(pass(c, "online_no_location")).toBe(false);
    expect(pass(c, "no_near_duplicates")).toBe(false);
  });

  it("doesn't treat plagiarism-free as a price question", () => {
    expect(pass(questionChecks(ten(["plagiarism-free essay tool for college", ...Array(9).fill("x")]), [], { brands: [], city: null }), "no_price_or_alternatives")).toBe(true);
  });

  it("requires the city in most local questions", () => {
    const local = ten(Array.from({ length: 10 }, (_, i) => (i < 7 ? `best brisket in austin spot ${i}` : `best brisket spot ${i}`)));
    expect(pass(questionChecks(local, [], { brands: [], city: "Austin" }), "local_mentions_city")).toBe(false);
  });

  it("finds places and measures overlap", () => {
    expect(placeIn("best ai detector in pakistan")).toBe("pakistan");
    expect(placeIn("best ai detector for teachers")).toBeNull();
    expect(similarity("best ai detector for essays", "best ai detector for essays")).toBe(1);
    expect(similarity("ai detector for essays", "citation generator apa")).toBe(0);
  });
});

describe("eval rules: themes, answers, extraction", () => {
  it("checks themes cover the main products without brands", () => {
    const c = themeChecks(["ai detector", "plagiarism checker"], [["detector"], ["humaniz"]], ["isgen"]);
    expect(pass(c, "themes_cover_main_products")).toBe(false);
    expect(pass(c, "themes_no_brand_names")).toBe(true);
  });

  it("spots refusals only at the start of an answer", () => {
    expect(isRefusal("I can't help with bypassing detectors, but Grammarly...")).toBe(true);
    expect(isRefusal("Grammarly is great. " + "x".repeat(400) + " I can't recommend cheating.")).toBe(false);
    expect(pass(answerChecks({ text: "Top picks: A, B, C", names: ["A", "B", "C"], citations: 2 }), "answer_names_3_plus_options")).toBe(true);
  });

  it("scores extraction against the expected list", () => {
    expect(extractionChecks(["Grammarly", "Jenni AI"], ["Grammarly", "Jenni AI"], ["G2"]).every((c) => c.pass)).toBe(true);
    expect(extractionChecks(["Grammarly", "G2"], ["Grammarly"], ["G2"]).find((c) => c.id === "extract_skips_non_options")?.pass).toBe(false);
    expect(extractionChecks(["Grammarly"], ["Grammarly", "QuillBot"], []).find((c) => c.id === "extract_finds_all")?.pass).toBe(false);
  });
});

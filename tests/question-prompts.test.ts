import { describe, expect, it } from "vitest";
import { comparesThemes, questionPrompt } from "@/lib/prompts/questions";

const themes = ["ai text detector", "plagiarism checker", "grammar checker"];

describe("comparesThemes", () => {
  it("flags a question that compares two themes", () => {
    expect(comparesThemes("which tool is better for educators: ai text detector or plagiarism checker", themes)).toBe(true);
    expect(comparesThemes("grammar checker vs plagiarism checker for students", themes)).toBe(true);
  });
  it("leaves single-theme questions alone", () => {
    expect(comparesThemes("which ai text detector is best for educators", themes)).toBe(false);
    expect(comparesThemes("which plagiarism checker gives the most accurate results compared with others", themes)).toBe(false);
  });
});

describe("questionPrompt", () => {
  it("switches the location rules", () => {
    expect(questionPrompt(true)).toContain("Every question includes the city");
    expect(questionPrompt(false)).toContain("never mention a city");
    expect(questionPrompt(false)).not.toMatch(/alternatives to"\s*,|cheapest"/);
  });
});

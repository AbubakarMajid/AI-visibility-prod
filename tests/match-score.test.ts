import { describe, expect, it } from "vitest";
import { linksDomain, mentionsName, nameVariants, normalizeDomain, normalizeName } from "@/lib/pipeline/match";
import { computeScore, scoreLabel, type ScoredAnswer } from "@/lib/pipeline/score";

describe("normalizeName", () => {
  it("lowercases, strips accents and punctuation", () => {
    expect(normalizeName("Café Délice & Co.")).toBe("cafe delice and co");
    expect(normalizeName("The Joe's   Pizza!")).toBe("joes pizza");
  });
});

describe("mentionsName", () => {
  it("matches the plain name inside an answer", () => {
    expect(mentionsName("Top picks: 1. Oakline Dental — great reviews", "Oakline Dental")).toBe(true);
  });
  it("matches a longer form of the name", () => {
    expect(mentionsName("Try Oakline Dental Studio on Lamar", "Oakline Dental")).toBe(true);
  });
  it("matches a shorter form when the registered name has a generic suffix", () => {
    expect(mentionsName("Oakline Dental is well rated", "Oakline Dental Studio")).toBe(true);
  });
  it("matches aliases", () => {
    expect(mentionsName("See Dr. Patel at Oakline", "Oakline Dental", ["Dr. Patel"])).toBe(true);
  });
  it("is punctuation and case insensitive", () => {
    expect(mentionsName("**OAKLINE-DENTAL** (4.9★)", "Oakline Dental")).toBe(true);
  });
  it("does not match a partial word", () => {
    expect(mentionsName("Oaklinedentalcare is new", "Oakline Dental")).toBe(false);
  });
  it("does not match a competitor", () => {
    expect(mentionsName("Smile Dental and DentCare Austin", "Oakline Dental")).toBe(false);
  });
  it("drops variants too short to be distinctive", () => {
    expect(nameVariants("Bo Clinic")).toEqual(["bo clinic"]);
    expect(nameVariants("Zest")).toEqual([]);
    expect(nameVariants("Zestful")).toEqual(["zestful"]);
  });
});

describe("normalizeDomain", () => {
  it("strips scheme, www and path", () => {
    expect(normalizeDomain("https://www.OaklineDental.com/about?x=1")).toBe("oaklinedental.com");
    expect(normalizeDomain("oaklinedental.com")).toBe("oaklinedental.com");
  });
  it("rejects garbage", () => {
    expect(normalizeDomain("not a url")).toBe(null);
    expect(normalizeDomain("")).toBe(null);
  });
});

describe("linksDomain", () => {
  const d = "oaklinedental.com";
  it("finds the domain in the text", () => {
    expect(linksDomain("Book at www.oaklinedental.com today", [], d)).toBe(true);
    expect(linksDomain("([oaklinedental.com](https://oaklinedental.com))", [], d)).toBe(true);
  });
  it("finds the domain in citations, including subdomains", () => {
    expect(linksDomain("No link here", [{ url: "https://book.oaklinedental.com/x" }], d)).toBe(true);
    expect(linksDomain("No link here", [{ url: "https://vertexaisearch.cloud.google.com/r/abc", domain: "oaklinedental.com" }], d)).toBe(true);
  });
  it("does not match lookalike domains", () => {
    expect(linksDomain("see notoaklinedental.com", [], d)).toBe(false);
    expect(linksDomain("x", [{ url: "https://oaklinedental.com.evil.io" }], d)).toBe(false);
    expect(linksDomain("oaklinedental.company", [], d)).toBe(false);
  });
  it("is false without a domain", () => {
    expect(linksDomain("anything", [], null)).toBe(false);
  });
});

describe("computeScore", () => {
  const a = (mentioned: boolean, linked: boolean, status: ScoredAnswer["status"] = "done"): ScoredAnswer => ({ status, mentioned, linked });

  it("2 of 12 gives 17", () => {
    const answers = [a(true, false), a(false, true), ...Array.from({ length: 10 }, () => a(false, false))];
    const r = computeScore(answers);
    expect(r.score).toBe(17);
    expect(r.answered).toBe(12);
    expect(r.label).toBe("Low");
  });
  it("3 of 20 gives 15", () => {
    const answers = [a(true, true), a(true, false), a(false, true), ...Array.from({ length: 17 }, () => a(false, false))];
    const r = computeScore(answers);
    expect(r.score).toBe(15);
    expect(r.mentions).toBe(2);
    expect(r.links).toBe(2);
    expect(r.linkRate).toBe(10);
  });
  it("counts a mention and a link in the same answer once", () => {
    expect(computeScore([a(true, true), a(false, false)]).score).toBe(50);
  });
  it("uses only answers that came back", () => {
    const r = computeScore([a(true, false), a(false, false), a(false, false, "failed"), a(false, false, "failed")]);
    expect(r.answered).toBe(2);
    expect(r.score).toBe(50);
  });
  it("is null when nothing came back", () => {
    expect(computeScore([a(false, false, "failed")]).score).toBe(null);
  });
  it("labels the bands", () => {
    expect([0, 24, 25, 49, 50, 74, 75, 100].map(scoreLabel)).toEqual(
      ["Low", "Low", "Some", "Some", "Good", "Good", "Strong", "Strong"],
    );
  });
});

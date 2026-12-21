import { describe, expect, it } from "vitest";
import { cityKey, hasPlace, parseLocation } from "@/lib/pipeline/location";
import { CustomQuestions, questionsHash } from "@/lib/pipeline/questions";

describe("parseLocation", () => {
  it("treats empty input as no location", () => {
    for (const v of ["", "   ", null, undefined, " , "]) {
      const l = parseLocation(v);
      expect(l.city).toBe("");
      expect(l.country).toBeNull();
      expect(hasPlace({ city: l.city })).toBe(false);
    }
  });
  it("parses US state and country names", () => {
    expect(parseLocation("Austin, TX")).toMatchObject({ city: "Austin", region: "TX", country: "US" });
    expect(parseLocation("Leeds, UK")).toMatchObject({ city: "Leeds", country: "GB" });
    expect(parseLocation("Austin")).toMatchObject({ city: "Austin", region: null, country: null });
  });
  it("gives the same key for the same city typed differently", () => {
    expect(cityKey(parseLocation("austin, tx"))).toBe(cityKey(parseLocation("Austin , TX")));
  });
});

describe("custom questions", () => {
  it("hash ignores case and outer spaces but not order", () => {
    expect(questionsHash(["Best dentist?", "Cheap dentist?"])).toBe(questionsHash([" best dentist? ", "CHEAP DENTIST?"]));
    expect(questionsHash(["a question one", "b question two"])).not.toBe(questionsHash(["b question two", "a question one"]));
  });
  it("accepts 3 to 10 questions of sensible length", () => {
    const q = "What is the best dentist?";
    expect(CustomQuestions.safeParse([q, q, q]).success).toBe(true);
    expect(CustomQuestions.safeParse([q, q]).success).toBe(false);
    expect(CustomQuestions.safeParse(Array(11).fill(q)).success).toBe(false);
    expect(CustomQuestions.safeParse([q, q, "short"]).success).toBe(false);
  });
});

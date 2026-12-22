import { describe, expect, it } from "vitest";
import { isCountryOnly, parseLocation } from "@/lib/pipeline/location";

describe("place suggestions", () => {
  it("reads a picked city, state and country", () => {
    expect(parseLocation("Lahore, Punjab, Pakistan")).toMatchObject({ city: "Lahore", region: "Punjab", country: "PK" });
    expect(parseLocation("Austin, Texas, United States")).toMatchObject({ city: "Austin", region: "Texas", country: "US" });
  });
  it("treats a lone country as a country, not a city", () => {
    const loc = parseLocation("Pakistan");
    expect(loc.country).toBe("PK");
    expect(isCountryOnly(loc)).toBe(true);
    expect(isCountryOnly(parseLocation("Austin"))).toBe(false);
  });
});

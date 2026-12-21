import { describe, expect, it } from "vitest";
import { checkPhones, robotsBlocks } from "@/lib/pipeline/site-rules";

describe("robotsBlocks", () => {
  it("finds bots blocked by name", () => {
    expect(robotsBlocks("User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /")).toEqual(["GPTBot"]);
  });
  it("applies * when a bot has no group of its own", () => {
    expect(robotsBlocks("User-agent: *\nDisallow: /")).toEqual(["OAI-SearchBot", "GPTBot", "Google-Extended"]);
  });
  it("lets a bot's own group override *", () => {
    expect(robotsBlocks("User-agent: *\nDisallow: /\n\nUser-agent: OAI-SearchBot\nAllow: /")).toEqual(["GPTBot", "Google-Extended"]);
  });
  it("handles grouped user-agents and comments", () => {
    expect(robotsBlocks("# ai\nUser-agent: GPTBot\nUser-agent: Google-Extended\nDisallow: / # nope")).toEqual(["GPTBot", "Google-Extended"]);
  });
  it("ignores partial disallows", () => {
    expect(robotsBlocks("User-agent: *\nDisallow: /admin")).toEqual([]);
    expect(robotsBlocks("")).toEqual([]);
  });
});

describe("checkPhones", () => {
  it("matches the same number in different formats", () => {
    expect(checkPhones(["+1 512-555-0134"], ["Call (512) 555-0134 to book."])).toBe("match");
  });
  it("flags a different quoted number", () => {
    expect(checkPhones(["512-555-0134"], ["Phone: (512) 555-9999"])).toBe("mismatch");
  });
  it("is unknown when nothing is quoted", () => {
    expect(checkPhones(["512-555-0134"], ["No numbers here"])).toBe("unknown");
    expect(checkPhones([], ["(512) 555-9999"])).toBe("unknown");
  });
});

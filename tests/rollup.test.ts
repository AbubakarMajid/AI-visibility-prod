import { describe, expect, it } from "vitest";
import { rollupCompetitors, rollupSources, sourceKind } from "@/lib/pipeline/rollup";
import { reconcile } from "@/lib/pipeline/reconcile";

const self = { name: "Oakline Dental", aliases: [], domain: "oaklinedental.com" };

describe("rollupCompetitors", () => {
  it("merges by name and domain, counts each answer once, excludes self", () => {
    const rows = rollupCompetitors(
      [
        { citations: [], businesses: [{ name: "Smile Dental", domain: null }, { name: "Oakline Dental", domain: null }, { name: "DentCare Austin", domain: "dentcare.com" }] },
        { citations: [], businesses: [{ name: "smile dental", domain: "smiledental.com" }, { name: "Smile Dental", domain: null }] },
        { citations: [], businesses: [{ name: "DentCare", domain: "www.dentcare.com".replace("www.", "") }] },
      ],
      self,
    );
    expect(rows.map((r) => [r.name, r.count, r.best_rank])).toEqual([
      ["Smile Dental", 2, 1],
      ["DentCare Austin", 2, 1],
    ]);
    expect(rows[0].domain).toBe("smiledental.com");
  });
});

describe("rollupSources", () => {
  it("groups by domain, uses chunk domain for redirect links, flags self", () => {
    const rows = rollupSources(
      [
        { businesses: [], citations: [{ url: "https://www.yelp.com/a" }, { url: "https://yelp.com/b" }, { url: "https://oaklinedental.com/" }] },
        { businesses: [], citations: [{ url: "https://vertexaisearch.cloud.google.com/x", domain: "yelp.com" }] },
      ],
      "oaklinedental.com",
    );
    expect(rows[0]).toMatchObject({ domain: "yelp.com", count: 2, kind: "directory", is_self: false });
    expect(rows.find((r) => r.domain === "oaklinedental.com")?.is_self).toBe(true);
  });
  it("classifies source kinds", () => {
    expect(sourceKind("healthgrades.com")).toBe("directory");
    expect(sourceKind("reddit.com")).toBe("social");
    expect(sourceKind("austin.culturemap.com")).toBe("blog");
    expect(sourceKind("smiledental.com")).toBe("site");
  });
});

describe("reconcile", () => {
  const list = [{ name: "Smile Dental", domain: null }, { name: "Oakline Dental Studio", domain: null }];
  it("ranks self when string checks agree", () => {
    expect(reconcile({ mentioned: true, linked: false }, list, self)).toEqual({ rank: 2, disagreement: null });
  });
  it("trusts string checks when the model lists you but the text doesn't", () => {
    const r = reconcile({ mentioned: false, linked: false }, list, self);
    expect(r.rank).toBe(null);
    expect(r.disagreement).toMatchObject({ model_listed: true, string_hit: false });
  });
  it("records when the text names you but the model missed it", () => {
    const r = reconcile({ mentioned: true, linked: false }, [list[0]], self);
    expect(r.rank).toBe(null);
    expect(r.disagreement).toMatchObject({ model_listed: false, string_hit: true });
  });
});

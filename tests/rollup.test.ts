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
    expect(sourceKind("reddit.com")).toBe("community");
    expect(sourceKind("github.com")).toBe("community");
    expect(sourceKind("instagram.com")).toBe("social");
    expect(sourceKind("austin.culturemap.com")).toBe("blog");
    expect(sourceKind("smiledental.com")).toBe("site");
    expect(sourceKind("g2.com")).toBe("directory");
  });
  it("only treats Google Maps / Business Profile as a Google listing", () => {
    expect(sourceKind("google.com")).toBe("directory");
    expect(sourceKind("maps.google.com")).toBe("directory");
    for (const d of ["sites.google.com", "workspace.google.com", "chromewebstore.google.com", "play.google.com", "cloud.google.com", "support.google.com", "artsandculture.google.com"]) {
      expect(sourceKind(d)).toBe("other");
    }
  });
  it("marks platforms, institutions and competitors' own sites as not listings", () => {
    expect(sourceKind("static1.squarespace.com")).toBe("other");
    expect(sourceKind("en.wikipedia.org")).toBe("other");
    expect(sourceKind("drexel.edu")).toBe("other");
    expect(sourceKind("help-lb.openai.com")).toBe("other");
    expect(sourceKind("uchicago.service-now.com")).toBe("other");
    expect(sourceKind("labarbecue.com", ["labarbecue.com"])).toBe("competitor");
    expect(sourceKind("www.labarbecue.com", ["labarbecue.com"])).toBe("competitor");
    // a named "competitor" on a known platform stays that platform
    expect(sourceKind("clutch.co", ["clutch.co"])).toBe("directory");
    expect(sourceKind("cloud.google.com", ["google.com"])).toBe("other");
    expect(sourceKind("staging.clutch.co")).toBe("other");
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

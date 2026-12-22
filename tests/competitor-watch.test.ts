import { describe, expect, it } from "vitest";
import { buildCompetitorWatch, competitorMoves, type WatchAnswer } from "@/lib/competitor-watch";

const scans = [
  { id: "s1", at: "2026-12-08T00:00:00Z" },
  { id: "s2", at: "2026-12-15T00:00:00Z" },
];
const watched = [{ id: "w1", name: "Bright Smiles", domain: "brightsmiles.com" }];

const ans = (scanId: string, question: string, opts: { you?: boolean; them?: boolean; citeThem?: boolean; cites?: string[]; status?: string } = {}): WatchAnswer => ({
  scanId,
  engine: "chatgpt",
  question,
  status: opts.status ?? "done",
  mentioned: !!opts.you,
  linked: false,
  businesses: [...(opts.them ? [{ name: "Bright Smiles Dental" }, { name: "Bright Smiles" }] : []), ...(opts.you ? [{ name: "Oakline" }] : [])],
  citations: [...(opts.citeThem ? [{ url: "https://www.brightsmiles.com/team" }] : []), ...(opts.cites ?? []).map((d) => ({ url: `https://${d}/x` }))],
});

describe("buildCompetitorWatch", () => {
  it("scores the competitor on named-or-cited answers, like yours", () => {
    const r = buildCompetitorWatch(scans, [
      ans("s2", "q1", { them: true }),
      ans("s2", "q2", { citeThem: true }),
      ans("s2", "q3", { you: true }),
      ans("s2", "q4"),
    ], watched);
    expect(r.competitors[0].score).toBe(50);
    expect(r.you.score).toBe(25);
    expect(r.competitors[0].namedFirst).toBe(0); // listed second, after "Bright Smiles Dental"
    expect(r.answered).toBe(4);
  });

  it("lists head-to-head questions both ways", () => {
    const c = buildCompetitorWatch(scans, [
      ans("s2", "they win", { them: true }),
      ans("s2", "you win", { you: true }),
      ans("s2", "both", { you: true, them: true }),
    ], watched).competitors[0];
    expect(c.theyWin).toEqual(["they win"]);
    expect(c.youWin).toEqual(["you win"]);
    expect([c.both, c.neither]).toEqual([1, 0]);
  });

  it("flags sites newly cited when AI recommends them, excluding their own site", () => {
    const c = buildCompetitorWatch(scans, [
      ans("s1", "q1", { them: true, cites: ["g2.com"] }),
      ans("s2", "q1", { them: true, citeThem: true, cites: ["g2.com", "capterra.com"] }),
    ], watched).competitors[0];
    expect(c.sources).toEqual([
      { domain: "capterra.com", count: 1, isNew: true },
      { domain: "g2.com", count: 1, isNew: false },
    ]);
  });

  it("reports an overtake and a 10+ point rise", () => {
    const r = buildCompetitorWatch(scans, [
      ans("s1", "q1", { you: true }), ans("s1", "q2"),
      ans("s2", "q1", { them: true }), ans("s2", "q2", { them: true }),
    ], watched);
    const c = r.competitors[0];
    expect([c.score, c.delta, c.overtook]).toEqual([100, 100, true]);
    expect(competitorMoves(r)).toEqual(["Bright Smiles overtook you (100 vs your 0)"]);
  });

  it("ignores failed answers and has no delta with one week", () => {
    const c = buildCompetitorWatch([scans[1]], [ans("s2", "q1", { them: true }), ans("s2", "q2", { them: true, status: "failed" })], watched).competitors[0];
    expect(c.score).toBe(100);
    expect(c.delta).toBeNull();
    expect(c.overtook).toBe(false);
  });
});

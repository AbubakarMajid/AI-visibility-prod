import { describe, expect, it } from "vitest";
import { buildQuestionHistory, type HistoryAnswer } from "@/lib/question-history";

const scans = [
  { id: "s1", at: "2026-12-01T00:00:00Z" },
  { id: "s2", at: "2026-12-08T00:00:00Z" },
  { id: "s3", at: "2026-12-15T00:00:00Z" },
];
const you = { name: "Oakline Dental", aliases: [], domain: "oaklinedental.com" };

const ans = (scanId: string, question: string, won: boolean | null, extra: Partial<HistoryAnswer> = {}): HistoryAnswer => ({
  scanId,
  engine: "chatgpt",
  question,
  questionNo: question === "q2" ? 2 : 1,
  status: won === null ? "failed" : "done",
  mentioned: won,
  linked: false,
  rank: won ? 2 : null,
  businesses: [{ name: "Bright Smiles" }, { name: "Oakline Dental" }],
  ...extra,
});

describe("buildQuestionHistory", () => {
  it("marks a new win and counts the streak", () => {
    const { rows, summary } = buildQuestionHistory(scans, [ans("s1", "q1", false), ans("s2", "q1", false), ans("s3", "q1", true)], you);
    expect(rows[0].weeks.map((w) => w.state)).toEqual(["lost", "lost", "won"]);
    expect(rows[0].badge).toBe("new_win");
    expect(rows[0].streak).toBe(1);
    expect(rows[0].rank).toBe(2);
    expect(summary).toEqual({ won: 1, total: 1, newWins: 1, lost: 0 });
  });

  it("marks a loss after a winning streak and names who won instead", () => {
    const rows = buildQuestionHistory(scans, [ans("s1", "q1", true), ans("s2", "q1", true), ans("s3", "q1", false)], you).rows;
    expect(rows[0].badge).toBe("lost");
    expect(rows[0].winner).toBe("Bright Smiles");
    expect(rows[0].rank).toBeNull();
  });

  it("skips weeks without an answer when comparing", () => {
    const rows = buildQuestionHistory(scans, [ans("s1", "q1", false), ans("s2", "q1", null), ans("s3", "q1", true)], you).rows;
    expect(rows[0].weeks.map((w) => w.state)).toEqual(["lost", "none", "won"]);
    expect(rows[0].badge).toBe("new_win");
  });

  it("treats an edited question as new, with no badge", () => {
    const rows = buildQuestionHistory(scans, [ans("s1", "old wording", false), ans("s3", "q1", true)], you).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].weeks.map((w) => w.state)).toEqual(["none", "none", "won"]);
    expect(rows[0].badge).toBeNull();
  });

  it("only lists questions from the latest scan, in question order", () => {
    const rows = buildQuestionHistory(scans, [ans("s3", "q2", true), ans("s3", "q1", false), ans("s1", "dropped", true)], you).rows;
    expect(rows.map((r) => r.question)).toEqual(["q1", "q2"]);
  });

  it("does not count you as the winner", () => {
    const rows = buildQuestionHistory(scans, [ans("s3", "q1", false, { businesses: [{ name: "Oakline Dental Clinic", domain: "oaklinedental.com" }, { name: "Pearl Dental" }] })], you).rows;
    expect(rows[0].winner).toBe("Pearl Dental");
  });
});

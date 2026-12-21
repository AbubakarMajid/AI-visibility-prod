/** Pure website rules, kept apart from fetching so they can be tested. */

export type SiteCheck = {
  key: string;
  status: "pass" | "fail" | "check";
  label: string;
  detail: string;
  fix?: "robots" | "schema" | "faq" | "llms";
};

export const AI_BOTS = ["OAI-SearchBot", "GPTBot", "Google-Extended"] as const;

/**
 * Which AI bots robots.txt blocks from the whole site (`Disallow: /`).
 * A bot's own group wins over `*`, as crawlers implement it.
 */
export function robotsBlocks(txt: string): string[] {
  const groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[] = [];
  let current: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const field = m[1].toLowerCase();
    const value = m[2].trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === "disallow" || field === "allow") && current) {
      current.rules.push({ allow: field === "allow", path: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  const blocksRoot = (g: (typeof groups)[number]) =>
    g.rules.some((r) => !r.allow && r.path === "/") && !g.rules.some((r) => r.allow && r.path === "/");

  return AI_BOTS.filter((bot) => {
    const own = groups.filter((g) => g.agents.includes(bot.toLowerCase()));
    const relevant = own.length ? own : groups.filter((g) => g.agents.includes("*"));
    return relevant.some(blocksRoot);
  });
}

const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/g;

export function phoneDigits(p: string): string {
  return p.replace(/\D/g, "").slice(-9);
}

/** Compare the site's phone(s) against phone numbers quoted in AI answers. */
export function checkPhones(sitePhones: string[], answerTexts: string[]): "match" | "mismatch" | "unknown" {
  const site = new Set(sitePhones.map(phoneDigits).filter((d) => d.length >= 7));
  if (site.size === 0) return "unknown";
  const quoted = new Set<string>();
  for (const t of answerTexts) for (const m of t.match(PHONE_RE) ?? []) {
    const d = phoneDigits(m);
    if (d.length >= 7) quoted.add(d);
  }
  if (quoted.size === 0) return "unknown";
  return [...quoted].some((q) => site.has(q)) ? "match" : "mismatch";
}

/**
 * Deterministic name and domain matching. These decide `mentioned` and
 * `linked`; the extraction model only double-checks them.
 */

const GENERIC_TRAILING = new Set([
  "llc", "inc", "ltd", "co", "company", "corp", "pllc", "pc", "pa", "gmbh",
  "studio", "studios", "clinic", "group", "office", "offices", "center", "centre",
  "practice", "shop", "services", "service",
]);

/** Lowercase, strip accents and punctuation, `&` -> `and`, collapse spaces. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^the /, "")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Name variants worth matching: the name, its aliases, and each with generic
 * trailing words removed ("Oakline Dental Studio" -> "oakline dental").
 * Variants that are too short to be distinctive are dropped.
 */
export function nameVariants(name: string, aliases: string[] = []): string[] {
  const out = new Set<string>();
  for (const raw of [name, ...aliases]) {
    const n = normalizeName(raw);
    if (!n) continue;
    out.add(n);
    const words = n.split(" ");
    while (words.length > 1 && GENERIC_TRAILING.has(words[words.length - 1])) {
      words.pop();
      out.add(words.join(" "));
    }
  }
  return [...out].filter((v) => v.length >= 4 && (v.includes(" ") || v.length >= 6));
}

export function mentionsName(text: string, name: string, aliases: string[] = []): boolean {
  const hay = ` ${normalizeName(text)} `;
  return nameVariants(name, aliases).some((v) => hay.includes(` ${v} `));
}

/** "https://www.OaklineDental.com/about" -> "oaklinedental.com" */
export function normalizeDomain(input: string): string | null {
  let s = input.trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z]+:\/\//.test(s)) s = `http://${s}`;
  try {
    const host = new URL(s).hostname.replace(/^www\./, "").replace(/\.$/, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

export function hostMatches(host: string, domain: string): boolean {
  const h = host.replace(/^www\./, "");
  return h === domain || h.endsWith(`.${domain}`);
}

export type Citation = { url: string; title?: string | null; domain?: string | null };

export function linksDomain(text: string, citations: Citation[], domain: string | null): boolean {
  if (!domain) return false;
  const escaped = domain.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (new RegExp(`(^|[^a-z0-9-])(www\\.)?${escaped}(?![a-z0-9-])`, "i").test(text)) return true;
  return citations.some((c) => {
    const d = c.domain ? normalizeDomain(c.domain) : normalizeDomain(c.url);
    return !!d && hostMatches(d, domain);
  });
}

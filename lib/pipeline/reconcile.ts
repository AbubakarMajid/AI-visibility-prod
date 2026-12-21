import { hostMatches, mentionsName, normalizeName } from "./match";

export type ExtractedBusiness = { name: string; domain: string | null };

/** True when an extracted entry is the business itself. */
export function isSelf(b: ExtractedBusiness, self: { name: string; aliases: string[]; domain: string | null }): boolean {
  if (self.domain && b.domain && hostMatches(b.domain, self.domain)) return true;
  return mentionsName(b.name, self.name, self.aliases) || mentionsName(self.name, b.name);
}

/**
 * The string checks decide `mentioned`/`linked`. The extractor only supplies
 * rank. When they disagree, trust the string checks and record why.
 */
export function reconcile(
  checks: { mentioned: boolean; linked: boolean },
  businesses: ExtractedBusiness[],
  self: { name: string; aliases: string[]; domain: string | null },
): { rank: number | null; disagreement: Record<string, unknown> | null } {
  const idx = businesses.findIndex((b) => isSelf(b, self));
  const modelSaysListed = idx >= 0;
  const hit = checks.mentioned || checks.linked;
  const rank = modelSaysListed && hit ? idx + 1 : null;
  const disagreement =
    modelSaysListed !== hit
      ? { model_listed: modelSaysListed, string_hit: hit, model_entry: modelSaysListed ? businesses[idx] : null }
      : null;
  return { rank, disagreement };
}

/** Normalised key used to merge competitors across answers. */
export function competitorKey(b: ExtractedBusiness): string {
  return b.domain ? `d:${b.domain}` : `n:${normalizeName(b.name)}`;
}

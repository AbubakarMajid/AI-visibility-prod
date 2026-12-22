/** Finds a business's own profile pages on the foundation sites (one web search call). */
export const PROFILE_SEARCH_PROMPT =
  "You find a business's existing profile pages on review sites and directories. Run one search per site, naming the site in the query, e.g. `\"Business name\" city site:yelp.com`. " +
  "Return only URLs that appeared in your search results and are this business's own profile, listing or company page on that site: " +
  "not a category page, a comparison, a competitor or an article. If a site has no profile for it, leave that site out. Never invent or guess URLs.";

/** Finds the pages where a niche gets researched (one web search call). A known niche label is kept fixed. */
export function nichePrompt(niche: string | null | undefined): string {
  return (
    "You map where a niche gets researched online. " +
    (niche ? `The niche label is fixed: "${niche}". Return it unchanged. ` : "First give a short niche label, 3 to 6 words, lowercase (e.g. \"ai essay writing tools\", \"dentists in austin tx\"). ") +
    "Then search like someone choosing in this niche ('best <niche>', '<niche> reviews', '<niche> reddit', and 'awesome <niche> github' for software) and return the 8 to 10 most influential pages " +
    "where businesses in this niche get listed, reviewed, ranked or discussed: review or comparison sites (their category page), 'best of' roundups, directories, Reddit threads or forums, GitHub awesome lists. " +
    "Pages must cover the niche in general (lists, rankings, category pages, threads comparing several options), never a page about one single product or company. " +
    "Exclude individual companies' own websites, social media profiles, app stores, press releases and news about one company. Only URLs from your search results; never invent them."
  );
}

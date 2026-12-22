/** Classifies a page an AI cited: what kind of page it is and how the owner gets onto it. */
export const SOURCE_VERDICT_PROMPT = `You classify a web page that an AI assistant cited when recommending businesses.
page_type:
- directory: a listing or review platform where businesses have profiles (Yelp, G2, Clutch, a local directory).
- roundup: an editorial article or blog post that recommends or ranks several businesses ("best X in Y", "top 10 tools").
- forum_thread: a discussion thread (Reddit, Quora, a forum) where people recommend businesses.
- public_list: a public, editable list such as a GitHub "awesome" list or a community-maintained wiki list.
- business_website: the website of one single business (its homepage, services or about page).
- other: anything else (docs, help pages, news about one company, app store pages, hosting, institutions).
businesses_listed: how many distinct businesses the page names or recommends.
how_to: what the owner of the business named in the input should do to get onto THIS page, as one imperative sentence of at most 16 words (e.g. "Claim your free profile and add photos and hours.", "Email the editor to suggest your business for the next update.", "Reply with a helpful answer and say you're the owner.", "Open a pull request adding your one-line entry."). Never mention any other business by name. Null for business_website and other.
Never invent facts about the page. Output JSON only.`;

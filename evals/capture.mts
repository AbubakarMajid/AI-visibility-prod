/**
 * Snapshot a business's website facts for an eval case, so later eval runs
 * don't depend on the live site:  pnpm eval:capture writewisely.ai "Austin, TX"
 * Prints the JSON to paste into evals/cases.json. Stores only short facts
 * (name, title, description, h1, services), not page text.
 */
import { resolveBusiness } from "@/lib/pipeline/resolve-business";

const [domain, location = ""] = process.argv.slice(2);
if (!domain) {
  console.error("usage: pnpm eval:capture <domain> [location]");
  process.exit(1);
}
const b = await resolveBusiness(domain, location);
console.log(
  JSON.stringify(
    {
      id: b.domain.split(".")[0],
      name: b.name,
      website: b.website,
      category: b.category,
      location,
      services: b.services,
      facts: { title: b.facts.title, description: b.facts.description, h1: b.facts.h1 },
      expect: { themeWords: [], brands: [b.name.toLowerCase(), b.domain.split(".")[0]] },
    },
    null,
    2,
  ),
);

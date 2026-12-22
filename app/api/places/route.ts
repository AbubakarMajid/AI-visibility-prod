import { z } from "zod";
import { bumpCounter, clientIp, keys, PLACE_LOOKUPS_PER_IP_PER_HOUR } from "@/lib/rate-limit";

/**
 * Place suggestions for the location field: cities, states/regions and countries.
 * Proxies Photon (photon.komoot.io, OpenStreetMap data, no key) so the visitor's IP
 * isn't sent to a third party and results are cached for a day.
 */
const Query = z.object({ q: z.string().trim().min(2).max(80) });

const Feature = z.object({
  properties: z.object({
    type: z.string().optional(),
    name: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
    countrycode: z.string().optional(),
  }),
});
const Photon = z.object({ features: z.array(Feature) });

export type PlaceSuggestion = { label: string; kind: "city" | "region" | "country" };

const KIND: Record<string, PlaceSuggestion["kind"]> = { city: "city", district: "city", locality: "city", state: "region", country: "country" };

export async function GET(req: Request) {
  const parsed = Query.safeParse({ q: new URL(req.url).searchParams.get("q") ?? "" });
  if (!parsed.success) return Response.json({ places: [] });

  // Public endpoint in front of a free service: cap lookups per visitor.
  const used = await bumpCounter(keys.places(clientIp(req.headers))).catch(() => 0);
  if (used > PLACE_LOOKUPS_PER_IP_PER_HOUR) return Response.json({ places: [] }, { status: 429 });

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", parsed.data.q);
  url.searchParams.set("limit", "8");
  url.searchParams.set("lang", "en");
  for (const layer of ["city", "district", "locality", "state", "country"]) url.searchParams.append("layer", layer);

  try {
    const res = await fetch(url, {
      headers: { "user-agent": "Shortlisted/1.0 (+https://tryshortlisted.vercel.app)" },
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 86400 },
    });
    if (!res.ok) return Response.json({ places: [] });
    const data = Photon.safeParse(await res.json());
    if (!data.success) return Response.json({ places: [] });

    const seen = new Set<string>();
    const places: PlaceSuggestion[] = [];
    for (const { properties: p } of data.data.features) {
      const kind = p.type ? KIND[p.type] : undefined;
      if (!kind || !p.name) continue;
      const parts = kind === "country" ? [p.name] : kind === "region" ? [p.name, p.country] : [p.name, p.state, p.country];
      const label = parts.filter((x, i, a): x is string => !!x && a.indexOf(x) === i).join(", ");
      if (seen.has(label)) continue;
      seen.add(label);
      places.push({ label, kind });
      if (places.length === 6) break;
    }
    return Response.json({ places }, { headers: { "cache-control": "public, max-age=3600" } });
  } catch {
    return Response.json({ places: [] });
  }
}

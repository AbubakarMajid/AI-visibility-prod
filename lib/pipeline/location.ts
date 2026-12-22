import { normalizeName } from "./match";

export type ParsedLocation = {
  city: string;
  region: string | null;
  country: string | null; // ISO 3166-1 alpha-2 when recognised
  display: string;        // what the user typed, tidied
};

const US_STATES = new Set(
  "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" "),
);

let countryIndex: Map<string, string> | null = null;
function countries(): Map<string, string> {
  if (countryIndex) return countryIndex;
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const m = new Map<string, string>();
  const A = 65;
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 26; j++) {
      const code = String.fromCharCode(A + i, A + j);
      const name = names.of(code);
      if (name && name !== code) {
        m.set(normalizeName(name), code);
        m.set(code.toLowerCase(), code);
      }
    }
  }
  for (const [alias, code] of [["usa", "US"], ["uk", "GB"], ["england", "GB"], ["scotland", "GB"], ["uae", "AE"], ["the netherlands", "NL"]] as const) {
    m.set(alias, code);
  }
  countryIndex = m;
  return m;
}

/**
 * "South Austin, TX" -> {city: "South Austin", region: "TX", country: "US"}.
 * An empty input means no location: city "" (online businesses).
 */
export function parseLocation(input: string | null | undefined): ParsedLocation {
  const parts = (input ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  const display = parts.join(", ");
  const city = parts[0] ?? "";
  let region: string | null = null;
  let country: string | null = null;

  if (parts.length === 1) {
    // "Pakistan" on its own: a whole country.
    country = countries().get(normalizeName(city)) ?? null;
  } else if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const up = last.toUpperCase();
    if (US_STATES.has(up) && parts.length === 2) {
      region = up;
      country = "US";
    } else {
      country = countries().get(normalizeName(last)) ?? null;
      if (parts.length >= 3) region = parts[1];
      else if (!country) region = last;
      if (parts.length >= 3 && US_STATES.has(parts[1].toUpperCase()) && !country) country = "US";
    }
  }
  return { city, region, country, display };
}

/** True when the business has a location to ask about. */
export function hasPlace(b: { city: string | null | undefined }): boolean {
  return !!b.city && b.city.trim().length > 0;
}

/** Key for question_sets: same city typed slightly differently shares one set. */
export function cityKey(loc: ParsedLocation): string {
  return [loc.city, loc.region ?? "", loc.country ?? ""].map(normalizeName).join("|");
}

/** True when the "city" is really a country name ("Pakistan"), so it shouldn't be sent as a city. */
export function isCountryOnly(loc: { city: string; country?: string | null }): boolean {
  return !!loc.country && countries().get(normalizeName(loc.city)) === loc.country;
}

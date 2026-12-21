/** Fixed category list, mapped to the landing page's six groups plus "other". */
export const CATEGORIES = {
  dentist: { label: "dentist", group: "dental" },
  orthodontist: { label: "orthodontist", group: "dental" },
  hair_salon: { label: "hair salon", group: "salons_spas" },
  barber: { label: "barber", group: "salons_spas" },
  nail_salon: { label: "nail salon", group: "salons_spas" },
  spa: { label: "spa", group: "salons_spas" },
  skin_clinic: { label: "skin clinic", group: "skin" },
  dermatologist: { label: "dermatologist", group: "skin" },
  medspa: { label: "med spa", group: "skin" },
  restaurant: { label: "restaurant", group: "restaurants" },
  cafe: { label: "café", group: "restaurants" },
  bakery: { label: "bakery", group: "restaurants" },
  bar: { label: "bar", group: "restaurants" },
  gym: { label: "gym", group: "gyms" },
  yoga_pilates_studio: { label: "yoga or pilates studio", group: "gyms" },
  plumber: { label: "plumber", group: "home_services" },
  hvac: { label: "AC and heating repair", group: "home_services" },
  electrician: { label: "electrician", group: "home_services" },
  cleaning_service: { label: "cleaning service", group: "home_services" },
  veterinarian: { label: "veterinarian", group: "other" },
  physiotherapist: { label: "physiotherapist", group: "other" },
  law_firm: { label: "law firm", group: "other" },
  real_estate_agent: { label: "real estate agent", group: "other" },
  auto_repair: { label: "auto repair shop", group: "other" },
  other: { label: "local business", group: "other" },
} as const;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_KEYS = Object.keys(CATEGORIES) as [Category, ...Category[]];

export function categoryLabel(c: string): string {
  return (CATEGORIES as Record<string, { label: string }>)[c]?.label ?? c;
}

export function pluralLabel(label: string): string {
  if (label.endsWith("repair")) return `${label} services`;
  if (label.endsWith("s")) return label;
  if (label.endsWith("ness")) return `${label}es`;
  if (/[^aeiou]y$/.test(label)) return `${label.slice(0, -1)}ies`;
  return `${label}s`;
}

/**
 * "Dentist · Austin, TX", "Online business", "Austin, TX". The catch-all
 * category and a missing location say nothing, so they're left out.
 */
export function businessMeta(b: { category: string; city: string | null; region?: string | null }): string {
  const place = [b.city, b.region].filter((x) => x && x.trim()).join(", ");
  const kind = b.category !== "other" ? categoryLabel(b.category) : place ? null : "online business";
  const parts = [kind ? kind.charAt(0).toUpperCase() + kind.slice(1) : null, place || null].filter(Boolean);
  return parts.join(" · ");
}

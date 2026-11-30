// Addresses of the map pages. Kept apart from the location data so that menus,
// the footer and articles can link to the map without loading it.

export const gta6MapPath = '/game/gta-6/map';
/** The map data the browser downloads once the page is on screen. */
export const gta6MapDataPath = `${gta6MapPath}/locations.json`;
/** Bump when places are added or moved: shown on the page and sent to search engines. */
export const gta6MapUpdated = '2026-11-30';

/** Categories with a page of their own: enough mapped places to be useful alone. */
export const mapCategoryPages = {
  cards: { en: 'collectible-cards', fr: 'cartes-a-collectionner' },
  jumps: { en: 'stunt-jumps', fr: 'sauts-uniques' },
  scans: { en: 'waink-scans', fr: 'scans-waink' },
} as const;

export type MapPageCategory = keyof typeof mapCategoryPages;
export const mapPageCategories = Object.keys(mapCategoryPages) as MapPageCategory[];
export const isPageCategory = (category: string): category is MapPageCategory =>
  Object.prototype.hasOwnProperty.call(mapCategoryPages, category);

/** Each language lives on its own domain; search engines need both addresses. */
const mapSites = { en: 'https://finalboss.io', fr: 'https://www.finalboss.fr' } as const;

export function mapPath(locale: 'en' | 'fr', category?: string) {
  return category && isPageCategory(category) ? `${gta6MapPath}/${mapCategoryPages[category][locale]}` : gta6MapPath;
}

export function mapAlternates(category?: MapPageCategory) {
  const en = `${mapSites.en}${mapPath('en', category)}`;
  return { en, fr: `${mapSites.fr}${mapPath('fr', category)}`, 'x-default': en };
}

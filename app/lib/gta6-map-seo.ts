// What the map pages say to readers and search engines. Every number is counted
// from the location data, so the text cannot drift from what the map shows.
import { cardCollections, getMapLocations, type CardCollection, type LocalizedMapLocation, type MapCategory } from './gta6-map';
import { isPageCategory, mapPath, type MapPageCategory } from './gta6-map-paths';

type Locale = 'en' | 'fr';

export type MapStats = {
  total: number;
  /** Places with their own pin. */
  pinned: number;
  /** Places grouped in a search area because their position is not confirmed. */
  areas: number;
  /** Places with written directions only. */
  written: number;
  byCategory: Record<MapCategory, { total: number; pinned: number }>;
  regions: string[];
};

const categoryOrder: MapCategory[] = ['cards', 'watches', 'flamingos', 'jumps', 'scans', 'secrets', 'exploration', 'activities'];

export function mapStats(locations: LocalizedMapLocation[]): MapStats {
  const byCategory = Object.fromEntries(categoryOrder.map(key => [key, { total: 0, pinned: 0 }])) as MapStats['byCategory'];
  let pinned = 0;
  let areas = 0;
  for (const item of locations) {
    byCategory[item.category].total += 1;
    if (item.precision === 'sector') areas += 1;
    else if (item.position) {
      pinned += 1;
      byCategory[item.category].pinned += 1;
    }
  }
  return {
    total: locations.length, pinned, areas, written: locations.length - pinned - areas, byCategory,
    regions: Array.from(new Set(locations.map(item => item.region))).sort((a, b) => a.localeCompare(b)),
  };
}

/** The article a place comes from, taken from its guide link. */
export const guideSlug = (href: string) => href.replace(/^\//, '').split('#')[0];

export type MapGuide = { slug: string; count: number; category: MapCategory };

const guideCache = new Map<Locale, MapGuide[]>();

/** Every guide article referenced by the map, with how many places it covers. */
export function mapGuides(locale: Locale): MapGuide[] {
  // Articles ask on every render; the data only changes with a release.
  const cached = guideCache.get(locale);
  if (cached) return cached;
  const guides = new Map<string, Map<MapCategory, number>>();
  for (const item of getMapLocations(locale)) {
    const slug = guideSlug(item.href);
    const counts = guides.get(slug) ?? new Map<MapCategory, number>();
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    guides.set(slug, counts);
  }
  const result = Array.from(guides, ([slug, counts]) => {
    const ranked = Array.from(counts).sort((a, b) => b[1] - a[1]);
    return { slug, category: ranked[0][0], count: ranked.reduce((sum, [, count]) => sum + count, 0) };
  }).sort((a, b) => b.count - a.count);
  guideCache.set(locale, result);
  return result;
}

export type CollectionRow = { name: CardCollection; size: number; listed: number };

export function collectionRows(locations: LocalizedMapLocation[]): CollectionRow[] {
  return (Object.keys(cardCollections) as CardCollection[]).map(name => ({
    name, size: cardCollections[name], listed: locations.filter(item => item.collection === name).length,
  }));
}

type PageCopy = { title: string; description: string; heading: string; intro: string; crumb: string };
type Question = { question: string; answer: string };

const en = {
  home: 'Home',
  hub: 'GTA 6',
  map: 'Interactive map',
  breadcrumb: 'Breadcrumb',
  updated: (date: string) => `Updated ${date}`,
  page: (stats: MapStats): PageCopy => ({
    title: `GTA 6 Interactive Map: ${stats.total} Leonida Locations`,
    description: `Free GTA 6 map of Leonida: ${stats.byCategory.cards.total} collectible card locations, ${stats.byCategory.jumps.total} stunt jumps and ${stats.byCategory.scans.total} WAiNK scans, with directions, filters and progress tracking.`,
    heading: 'GTA 6 interactive map',
    intro: `${stats.total} places in Leonida, with directions: ${stats.pinned} pinned on the map and ${stats.areas} to search by area.`,
    crumb: 'Interactive map',
  }),
  categoryPage: (category: MapPageCategory, stats: MapStats): PageCopy => {
    const { total, pinned } = stats.byCategory[category];
    const text = {
      cards: {
        title: `GTA 6 Collectible Cards Map: ${total} Card Locations`,
        heading: 'GTA 6 collectible cards map',
        subject: 'collectible card pickups',
        crumb: 'Collectible cards',
      },
      jumps: {
        title: `GTA 6 Stunt Jumps Map: ${total} Jump Locations`,
        heading: 'GTA 6 stunt jumps map',
        subject: 'stunt jumps',
        crumb: 'Stunt jumps',
      },
      scans: {
        title: `GTA 6 WAiNK Scan Map: ${total} Scan Locations`,
        heading: 'GTA 6 WAiNK scan map',
        subject: 'WAiNK scans',
        crumb: 'WAiNK scans',
      },
    }[category];
    return {
      title: text.title,
      description: `Find ${total} GTA 6 ${text.subject} in Leonida: ${pinned} pinned on the interactive map, with written directions for each and a tracker for what you have found.`,
      heading: text.heading,
      intro: `${total} ${text.subject} with directions, ${pinned} of them pinned on the map.`,
      crumb: text.crumb,
    };
  },
  categoryText: {
    cards: 'Card pickups, collection by collection.',
    watches: 'Watch pickups and the safes that hold them.',
    flamingos: 'Pink flamingo packages and where they hide.',
    jumps: 'Stunt jumps and the line to take for each.',
    scans: 'Landmarks, murals and sculptures to scan with WAiNK.',
    secrets: 'Easter eggs, hidden entrances, wrecks and special finds.',
    exploration: 'Street art, dive spots, books, meditation spots, shops and playlists.',
    activities: 'Races, golf, drone trials, bars, garages, gang operations and bank jobs.',
  } satisfies Record<MapCategory, string>,
  howTitle: 'How to use the map',
  how: [
    'Pick a category or search a name: the map shows only what you are looking for.',
    'Tap a numbered circle to zoom in. Places sharing a spot fan out.',
    'Open a pin for directions and a picture, then step to a nearby place with Next.',
    'Mark places as found. Your progress stays in this browser, with no account.',
    'A dashed square means the exact position is not confirmed: search that area with the written directions.',
  ],
  categoriesTitle: 'What is on the GTA 6 map',
  counted: (total: number, pinned: number) => `${total} places · ${pinned} pinned`,
  openCategory: (name: string) => `Open the ${name.toLowerCase()} map`,
  showOnMap: 'Show on the map',
  areasTitle: 'All GTA 6 locations by area',
  listTitle: (heading: string) => `${heading}: every location by area`,
  directionsOn: (name: string) => `Directions on the ${name.toLowerCase()} map`,
  collectionsTitle: 'Card collections',
  collection: 'Collection',
  setSize: 'Cards in the set',
  listed: 'Pickups listed here',
  guidesTitle: 'Written GTA 6 location guides',
  guideLink: (name: string, count: number) => (count > 1 ? `${name}: guide to ${count} places` : `${name}: location guide`),
  fullGuide: 'Read the full guide',
  otherMaps: 'More GTA 6 maps',
  fullMap: 'Full interactive map',
  faqTitle: 'Questions about the map',
  faq: (stats: MapStats): Question[] => [
    { question: 'How many locations are on the GTA 6 map?', answer: `${stats.total} places: ${stats.pinned} have a pin, ${stats.areas} are grouped by area because their exact position is not confirmed yet, and ${stats.written} have written directions only.` },
    { question: 'How accurate are the pins?', answer: 'Each place says how it was positioned. Some were checked against gameplay video, dashed circles are approximate, and dashed squares only name the area to search.' },
    { question: 'Is my progress saved?', answer: 'Yes. Places you mark as found are saved in this browser on this device. No account is needed, and clearing your browser data erases them.' },
    { question: 'Does the map work on a phone?', answer: 'Yes. Tap Explore the map to open it full screen, pinch to zoom, and use Filters to choose what to show.' },
    { question: 'Is this an official Rockstar Games map?', answer: 'The background is the official Leonida map published by Rockstar Games. The markers and directions are made by FinalBoss, which is not affiliated with Rockstar Games.' },
  ],
  categoryFaq: (category: MapPageCategory, stats: MapStats, name: string): Question[] => [
    { question: `How many ${name.toLowerCase()} locations are listed?`, answer: `${stats.byCategory[category].total}, of which ${stats.byCategory[category].pinned} have a pin on the map. The others are described in writing or grouped by area.` },
    { question: 'Can I track the ones I have found?', answer: 'Yes. Open a place and press Found it. Progress is saved in this browser, and you can hide what you have already found.' },
  ],
  /** "See these places on the map", shown at the top of a guide article. */
  callout: (count: number) => (count > 1 ? `See the ${count} places from this guide on the interactive map` : 'See this place on the interactive map'),
  calloutGeneric: 'Explore the GTA 6 interactive map',
};

const fr: typeof en = {
  home: 'Accueil',
  hub: 'GTA 6',
  map: 'Carte interactive',
  breadcrumb: 'Fil d’Ariane',
  updated: date => `Mise à jour le ${date}`,
  page: stats => ({
    title: `Carte GTA 6 interactive : ${stats.total} lieux de Leonida`,
    description: `Carte GTA 6 gratuite de Leonida : ${stats.byCategory.cards.total} emplacements de cartes à collectionner, ${stats.byCategory.jumps.total} sauts uniques et ${stats.byCategory.scans.total} scans WAiNK, avec indications, filtres et suivi.`,
    heading: 'Carte interactive de GTA 6',
    intro: `${stats.total} lieux de Leonida avec leurs indications : ${stats.pinned} repérés sur la carte et ${stats.areas} à chercher par secteur.`,
    crumb: 'Carte interactive',
  }),
  categoryPage: (category, stats) => {
    const { total, pinned } = stats.byCategory[category];
    const text = {
      cards: {
        title: `Cartes à collectionner GTA 6 : carte des ${total} emplacements`,
        heading: 'Carte des cartes à collectionner de GTA 6',
        subject: 'cartes à collectionner',
        crumb: 'Cartes à collectionner',
      },
      jumps: {
        title: `Sauts uniques GTA 6 : carte des ${total} emplacements`,
        heading: 'Carte des sauts uniques de GTA 6',
        subject: 'sauts uniques',
        crumb: 'Sauts uniques',
      },
      scans: {
        title: `Scans WAiNK GTA 6 : carte des ${total} emplacements`,
        heading: 'Carte des scans WAiNK de GTA 6',
        subject: 'scans WAiNK',
        crumb: 'Scans WAiNK',
      },
    }[category];
    return {
      title: text.title,
      description: `Les ${total} emplacements de ${text.subject} dans GTA 6 : ${pinned} repérés sur la carte interactive de Leonida, avec les indications écrites et le suivi de vos trouvailles.`,
      heading: text.heading,
      intro: `${total} ${text.subject} avec leurs indications, dont ${pinned} repérés sur la carte.`,
      crumb: text.crumb,
    };
  },
  categoryText: {
    cards: 'Les cartes à ramasser, collection par collection.',
    watches: 'Les montres et les coffres qui les cachent.',
    flamingos: 'Les paquets aux flamants roses et leurs cachettes.',
    jumps: 'Les sauts uniques et la trajectoire pour chacun.',
    scans: 'Monuments, fresques et sculptures à scanner avec WAiNK.',
    secrets: 'Easter eggs, entrées cachées, épaves et trouvailles spéciales.',
    exploration: 'Street art, plongées, livres, méditations, boutiques et playlists.',
    activities: 'Courses, golf, drones, bars, garages, opérations de gangs et braquages.',
  },
  howTitle: 'Comment utiliser la carte',
  how: [
    'Choisissez une catégorie ou cherchez un nom : la carte n’affiche que ce que vous cherchez.',
    'Touchez un rond chiffré pour zoomer. Les lieux empilés s’écartent.',
    'Ouvrez un repère pour lire les indications et voir l’image, puis passez à un lieu proche avec Suivant.',
    'Marquez les lieux trouvés. Votre progression reste dans ce navigateur, sans compte.',
    'Un carré en pointillés signale une position non confirmée : fouillez le secteur avec les indications écrites.',
  ],
  categoriesTitle: 'Ce que montre la carte de GTA 6',
  counted: (total, pinned) => `${total} lieux · ${pinned} repérés`,
  openCategory: name => `Ouvrir la carte : ${name.toLowerCase()}`,
  showOnMap: 'Voir sur la carte',
  areasTitle: 'Tous les lieux de GTA 6 par secteur',
  listTitle: heading => `${heading} : tous les emplacements par secteur`,
  directionsOn: name => `Indications sur la carte : ${name.toLowerCase()}`,
  collectionsTitle: 'Les collections de cartes',
  collection: 'Collection',
  setSize: 'Cartes dans la série',
  listed: 'Emplacements répertoriés',
  guidesTitle: 'Les guides écrits des emplacements de GTA 6',
  guideLink: (name, count) => (count > 1 ? `${name} : guide de ${count} lieux` : `${name} : guide de l’emplacement`),
  fullGuide: 'Lire le guide complet',
  otherMaps: 'Les autres cartes de GTA 6',
  fullMap: 'Carte interactive complète',
  faqTitle: 'Questions sur la carte',
  faq: stats => [
    { question: 'Combien de lieux y a-t-il sur la carte de GTA 6 ?', answer: `${stats.total} lieux : ${stats.pinned} ont un repère, ${stats.areas} sont regroupés par secteur car leur position exacte n’est pas encore confirmée, et ${stats.written} n’ont que des indications écrites.` },
    { question: 'Les repères sont-ils précis ?', answer: 'Chaque fiche précise comment le lieu a été placé. Certains ont été vérifiés en vidéo de jeu, les ronds en pointillés sont indicatifs et les carrés en pointillés désignent seulement le secteur à fouiller.' },
    { question: 'Ma progression est-elle enregistrée ?', answer: 'Oui. Les lieux marqués comme trouvés sont enregistrés dans ce navigateur, sur cet appareil. Aucun compte n’est nécessaire, et effacer les données du navigateur les supprime.' },
    { question: 'La carte fonctionne-t-elle sur téléphone ?', answer: 'Oui. Touchez Explorer la carte pour l’ouvrir en plein écran, pincez pour zoomer et utilisez Filtres pour choisir quoi afficher.' },
    { question: 'Est-ce une carte officielle de Rockstar Games ?', answer: 'Le fond est la carte officielle de Leonida publiée par Rockstar Games. Les repères et les indications sont réalisés par FinalBoss, qui n’est pas affilié à Rockstar Games.' },
  ],
  categoryFaq: (category, stats, name) => [
    { question: `Combien d’emplacements de ${name.toLowerCase()} sont répertoriés ?`, answer: `${stats.byCategory[category].total}, dont ${stats.byCategory[category].pinned} avec un repère sur la carte. Les autres sont décrits par écrit ou regroupés par secteur.` },
    { question: 'Puis-je suivre ce que j’ai déjà trouvé ?', answer: 'Oui. Ouvrez un lieu et appuyez sur Trouvé. La progression est enregistrée dans ce navigateur, et vous pouvez masquer ce que vous avez déjà.' },
  ],
  callout: count => (count > 1 ? `Voir les ${count} lieux de ce guide sur la carte interactive` : 'Voir ce lieu sur la carte interactive'),
  calloutGeneric: 'Explorer la carte interactive de GTA 6',
};

export const mapCopy: Record<Locale, typeof en> = { en, fr };

/** Where a guide's "see it on the map" link should lead. */
export function guideMapHref(locale: Locale, guide: MapGuide) {
  return isPageCategory(guide.category) ? mapPath(locale, guide.category) : `${mapPath(locale)}#guide-${guide.slug}`;
}

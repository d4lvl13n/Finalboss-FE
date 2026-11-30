import { CreditCard, Feather, Flag, Gem, ScanLine, Timer, Watch, Waves } from 'lucide-react';

import { leonidaMap, type CardCollection, type LocalizedMapLocation, type MapCategory, type MapPoint, type MapRegion } from '@/app/lib/gta6-map';

export const categoryIcons = { cards: CreditCard, watches: Watch, flamingos: Feather, jumps: Timer, scans: ScanLine, secrets: Gem, exploration: Waves, activities: Flag };
export const categories = Object.keys(categoryIcons) as MapCategory[];

export const markerId = (id: string) => `pin-${id}`;
export const progressKey = 'finalboss:gta6-map-found:v1';

export type Filters = {
  /** Empty means every category. */
  categories: MapCategory[];
  collection: CardCollection | 'all';
  region: MapRegion | 'all';
  onlyMissing: boolean;
  query: string;
  /** Only the places covered by one guide article, when arriving from it. */
  guide?: string;
};

export const noFilters: Filters = { categories: [], collection: 'all', region: 'all', onlyMissing: false, query: '' };

export const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match));

export const searchable = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

type Placed = LocalizedMapLocation & { position: MapPoint };

/** A place with its own coordinates, drawn as a pin. */
export function isExact(item: LocalizedMapLocation): item is Placed {
  return Boolean(item.position) && item.precision !== 'sector';
}

/** A place we can only locate by neighbourhood, drawn as part of a search area. */
export function isArea(item: LocalizedMapLocation): item is Placed {
  return Boolean(item.position) && item.precision === 'sector';
}

export type MapArea = { region: string; position: MapPoint; items: LocalizedMapLocation[] };

export function groupAreas(items: LocalizedMapLocation[]) {
  const areas = new Map<string, MapArea>();
  for (const item of items) {
    if (!isArea(item)) continue;
    const area = areas.get(item.region);
    if (area) area.items.push(item);
    else areas.set(item.region, { region: item.region, position: item.position, items: [item] });
  }
  return Array.from(areas.values());
}

/**
 * Orders places as a walk from the southern tip, always to the closest remaining
 * one, so "next" in the location sheet leads somewhere nearby.
 */
function walk(places: Placed[]) {
  const left = [...places].sort((a, b) => b.position[1] - a.position[1]);
  const path = left.splice(0, 1);
  while (left.length) {
    const [x, y] = path[path.length - 1].position;
    let closest = 0;
    let shortest = Infinity;
    left.forEach((item, index) => {
      const distance = Math.hypot((item.position[0] - x) * leonidaMap.width, (item.position[1] - y) * leonidaMap.height);
      if (distance < shortest) {
        closest = index;
        shortest = distance;
      }
    });
    path.push(...left.splice(closest, 1));
  }
  return path;
}

export const pinWalk = (items: LocalizedMapLocation[]) => walk(items.filter(isExact));

/** Search areas one after the other, so the last place of one leads to the next. */
export function areaWalk(items: LocalizedMapLocation[]) {
  const areas = new Map(groupAreas(items).map(area => [area.region, area.items]));
  const firsts = Array.from(areas.values(), places => places[0]).filter(isArea);
  return walk(firsts).flatMap(first => areas.get(first.region) ?? []);
}

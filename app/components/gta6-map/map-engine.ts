// Everything that talks to Leaflet. Loaded in the browser only.
import type * as Leaflet from 'leaflet';

import { leonidaMap, type LocalizedMapLocation, type MapCategory, type MapPoint } from '@/app/lib/gta6-map';
import { fill, isArea, type MapArea } from './shared';
import styles from './gta6-map.module.css';

export type Insets = { top: number; right: number; bottom: number; left: number };

/** How much the map reacts to fingers and mouse; a passive map lets the page scroll. */
export type Gestures = 'all' | 'no-wheel' | 'none';

export type MapContent = {
  pins: LocalizedMapLocation[];
  areas: MapArea[];
  found: Set<string>;
  selectedId?: string;
  selectedRegion?: string;
};

export type MapOptions = {
  icons: Record<string, string>;
  labels: {
    group: string;
    area: string;
    areaGroup: string;
    approximate: string;
    found: string;
    searchAreaTag: string;
    categories: Record<MapCategory, string>;
  };
  /** Space covered by the location sheet or sidebar, so the selected place stays visible. */
  insets: () => Insets;
  onSelect: (id: string) => void;
  onSelectArea: (area: MapArea) => void;
  onBackground: () => void;
  onZoom: (state: { canZoomIn: boolean; canZoomOut: boolean }) => void;
};

const PIN_RADIUS = 46;
const AREA_RADIUS = 84;
const OCEAN_PANE = 'ocean-mask';
const AREA_PANE = 'search-areas';
const MIN_ZOOM = -1;
const keysCenter: MapPoint = [42.5, 83.8];
// Inner ocean bounds of Rockstar's 5775x7900 printable poster, cropping the white print border.
const FRAME_LEFT = 3.58;
const FRAME_RIGHT = 96.42;
const FRAME_TOP = 2.6;
const FRAME_BOTTOM = 97.4;
const OCEAN_COLOR = '#05adc8';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);

const classes = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

export function createMapEngine(L: typeof Leaflet, element: HTMLElement, options: MapOptions) {
  const { width, height, maxLevel } = leonidaMap;
  // At zoom `maxLevel`, one screen pixel is one pixel of the poster.
  const toLatLng = ([x, y]: MapPoint) =>
    L.latLng(-(y / 100 * height) / 2 ** maxLevel, (x / 100 * width) / 2 ** maxLevel);
  const poster = L.latLngBounds(toLatLng([0, 100]), toLatLng([100, 0]));
  const mapFrame = L.latLngBounds(toLatLng([FRAME_LEFT, FRAME_BOTTOM]), toLatLng([FRAME_RIGHT, FRAME_TOP]));
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Stop where the poster runs out of detail: about two device pixels per map pixel.
  const ratio = window.devicePixelRatio || 1;
  const maxZoom = ratio >= 2.5 ? maxLevel - 0.5 : ratio >= 1.5 ? maxLevel : maxLevel + 1;

  const map = L.map(element, {
    crs: L.CRS.Simple,
    minZoom: MIN_ZOOM,
    maxZoom,
    zoomSnap: 0.25,
    zoomDelta: 0.75,
    wheelPxPerZoomLevel: 90,
    zoomControl: false,
    maxBounds: mapFrame.pad(0.35),
    maxBoundsViscosity: 0.85,
    bounceAtZoomLimits: false,
  });
  map.attributionControl.setPrefix(false);
  // Seamless ocean mask right above tilePane (200) to hide Rockstar's white printable border.
  const oceanPane = map.createPane(OCEAN_PANE);
  oceanPane.style.zIndex = '250';
  oceanPane.style.pointerEvents = 'none';
  // Below the marker pane, so a search area never covers a pin.
  map.createPane(AREA_PANE).style.zIndex = '590';

  const fitZoom = () => Math.max(MIN_ZOOM, Math.min(maxZoom, map.getBoundsZoom(mapFrame)));
  // How far out the visitor may go. Not set as the map's minimum: marker
  // clustering breaks when that limit changes after it has started.
  const farthest = () => Math.max(MIN_ZOOM, fitZoom() - 0.25);

  /** The opening view: the Leonida Keys, where the story starts. */
  function keysView() {
    const size = map.getSize();
    const share = size.x <= 500 ? 41 : 46;
    const frame = L.latLngBounds(
      toLatLng([keysCenter[0] - share / 2, keysCenter[1] + 8.5]),
      toLatLng([keysCenter[0] + share / 2, keysCenter[1] - 8.5]),
    );
    const zoom = Math.max(fitZoom(), Math.min(maxZoom, map.getBoundsZoom(frame)));
    // On tall screens, end the view at the map frame instead of showing past it.
    const halfScreen = size.y / 2 / (height * 2 ** (zoom - maxLevel)) * 100;
    const y = halfScreen < 50 ? Math.min(keysCenter[1], FRAME_BOTTOM - halfScreen) : 50;
    return { center: toLatLng([keysCenter[0], y]), zoom };
  }

  const opening = keysView();
  map.setView(opening.center, opening.zoom, { animate: false });

  L.tileLayer(leonidaMap.tiles, {
    // 512px files drawn at 256px keep the map sharp on high-density screens.
    tileSize: leonidaMap.tileSize / 2,
    zoomOffset: 1,
    minZoom: MIN_ZOOM,
    maxZoom,
    minNativeZoom: MIN_ZOOM,
    maxNativeZoom: maxLevel - 1,
    bounds: poster,
    keepBuffer: 4,
    attribution: '© Rockstar Games',
  }).addTo(map);

  // Inverted ocean polygon covering everything outside the inner map frame.
  L.polygon(
    [
      [toLatLng([-120, -120]), toLatLng([220, -120]), toLatLng([220, 220]), toLatLng([-120, 220])],
      [
        toLatLng([FRAME_LEFT, FRAME_TOP]),
        toLatLng([FRAME_RIGHT, FRAME_TOP]),
        toLatLng([FRAME_RIGHT, FRAME_BOTTOM]),
        toLatLng([FRAME_LEFT, FRAME_BOTTOM]),
      ],
    ],
    {
      pane: OCEAN_PANE,
      fillColor: OCEAN_COLOR,
      fillOpacity: 1,
      fillRule: 'evenodd',
      stroke: false,
      interactive: false,
    },
  ).addTo(map);

  const icon = (html: string, size: Leaflet.PointExpression = [44, 44], anchor?: Leaflet.PointExpression) =>
    L.divIcon({ className: styles.hit, html, iconSize: size, iconAnchor: anchor });
  const hidden = (text: string) => `<span class="sr-only">${escapeHtml(text)}</span>`;

  const clusterDefaults = {
    showCoverageOnHover: false,
    zoomToBoundsOnClick: false,
    spiderfyOnMaxZoom: false,
    spiderfyDistanceMultiplier: 1.6,
    spiderLegPolylineOptions: { color: '#f4eddf', weight: 1.5, opacity: 0.9 },
  };

  const pinCategory = new WeakMap<Leaflet.Marker, MapCategory>();

  const pinLayer = L.markerClusterGroup({
    ...clusterDefaults,
    maxClusterRadius: PIN_RADIUS,
    iconCreateFunction: cluster => {
      const count = cluster.getChildCount();
      const children = cluster.getAllChildMarkers();
      const firstCat = children.length ? pinCategory.get(children[0]) : undefined;
      const uniformCat = firstCat && children.every(child => pinCategory.get(child) === firstCat) ? firstCat : undefined;
      const cls = classes(styles.cluster, uniformCat && styles[uniformCat]);
      return icon(`<span class="${cls}" aria-hidden="true">${count}</span>${hidden(fill(options.labels.group, { count }))}`);
    },
  });

  // Search areas hang below their point, clear of a pin drawn on the same spot.
  const areaIcon = (count: number, label: string, selected = false) => icon(
    `<span class="${classes(styles.area, selected && styles.areaSelected)}" aria-hidden="true">${options.icons.area ?? '?'}<b>${count}</b></span>${hidden(label)}`,
    [54, 40], [27, -14],
  );
  const areaCounts = new WeakMap<Leaflet.Marker, number>();
  const areaLayer = L.markerClusterGroup({
    ...clusterDefaults,
    clusterPane: AREA_PANE,
    maxClusterRadius: AREA_RADIUS,
    iconCreateFunction: cluster => {
      const count = cluster.getAllChildMarkers().reduce((sum, marker) => sum + (areaCounts.get(marker) ?? 0), 0);
      return areaIcon(count, fill(options.labels.areaGroup, { count }));
    },
  });

  pinLayer.addTo(map);
  areaLayer.addTo(map);

  // One step closer than the opening view, so the first screen shows pins only.
  const areaZoom = () => Math.max(keysView().zoom + 0.5, fitZoom() + 1.5);
  const jumpZoom = () => Math.min(maxZoom, Math.max(keysView().zoom + 0.75, fitZoom() + 2));

  function centerOn(latlng: Leaflet.LatLng, zoom: number) {
    const size = map.getSize();
    const covered = options.insets();
    const target = L.point((covered.left + size.x - covered.right) / 2, (covered.top + size.y - covered.bottom) / 2);
    const offset = size.divideBy(2).subtract(target);
    map.setView(map.unproject(map.project(latlng, zoom).add(offset), zoom), zoom);
  }

  /** True when zooming all the way in would still not pull the markers apart. */
  function isStack(cluster: Leaflet.MarkerCluster, radius: number) {
    const bounds = cluster.getBounds();
    return map.project(bounds.getNorthEast(), maxZoom).distanceTo(map.project(bounds.getSouthWest(), maxZoom)) < radius;
  }

  function openCluster(radius: number) {
    return (event: Leaflet.LeafletEvent & { originalEvent?: KeyboardEvent }) => {
      if (event.type === 'clusterkeypress' && event.originalEvent?.key !== 'Enter') return;
      const cluster = (event as unknown as { layer: Leaflet.MarkerCluster }).layer;
      // Places sharing a spot fan out; others get a closer view.
      if (isStack(cluster, radius) || map.getZoom() >= maxZoom) {
        cluster.spiderfy();
        return;
      }
      const bounds = cluster.getBounds();
      const covered = options.insets();
      const fitted = map.getBoundsZoom(bounds, false, L.point(96 + covered.left + covered.right, 96 + covered.top + covered.bottom));
      centerOn(bounds.getCenter(), Math.min(maxZoom, Math.max(map.getZoom() + 1, fitted)));
    };
  }

  pinLayer.on('clusterclick clusterkeypress', openCluster(PIN_RADIUS));
  areaLayer.on('clusterclick clusterkeypress', openCluster(AREA_RADIUS));

  const pins = new Map<string, { marker: Leaflet.Marker; look: string }>();
  let areaSignature = '';
  let hasPins = false;

  function syncAreas() {
    // Far out, areas only clutter the pins. Show them once closer, or when
    // they are all there is to show.
    const show = !hasPins || map.getZoom() >= areaZoom();
    if (show && !map.hasLayer(areaLayer)) map.addLayer(areaLayer);
    if (!show && map.hasLayer(areaLayer)) map.removeLayer(areaLayer);
  }

  function reportZoom() {
    options.onZoom({ canZoomIn: map.getZoom() < map.getMaxZoom(), canZoomOut: map.getZoom() > farthest() });
  }

  function pinIcon(item: LocalizedMapLocation, found: boolean, selected: boolean) {
    const label = [item.name, item.precision === 'approximate' && options.labels.approximate, found && options.labels.found]
      .filter(Boolean).join(' · ');
    const look = classes(
      styles.pin, styles[item.category], item.precision === 'approximate' && styles.pinApproximate,
      found && styles.pinFound, selected && styles.pinSelected,
    );
    return icon(`<span class="${look}" aria-hidden="true">${options.icons[found ? 'found' : item.category]}</span>${hidden(label)}`);
  }

  function pinTooltipHtml(item: LocalizedMapLocation, found: boolean) {
    const sub = `${escapeHtml(item.region)} · ${escapeHtml(item.collection ?? options.labels.categories[item.category])}`;
    const img = item.image
      ? `<img class="${styles.tipThumb}" src="${escapeHtml(item.image.src)}" alt="" width="76" height="44" loading="lazy" />`
      : '';
    const done = found ? `<span class="${styles.tipFound}">✓ ${escapeHtml(options.labels.found)}</span>` : '';
    return `<div class="${classes(styles.tipCard, styles[item.category])}">${img}<div class="${styles.tipBody}"><span class="${styles.tipMeta}"><i aria-hidden="true"></i>${sub}</span><strong>${escapeHtml(item.name)}</strong>${done}</div></div>`;
  }

  function update({ pins: items, areas, found, selectedId, selectedRegion }: MapContent) {
    // Only touch markers that changed, so a fanned-out stack stays open.
    const wanted = new Set(items.map(item => item.id));
    const removed: Leaflet.Marker[] = [];
    pins.forEach(({ marker }, id) => {
      if (wanted.has(id)) return;
      removed.push(marker);
      pins.delete(id);
    });
    if (removed.length) pinLayer.removeLayers(removed);

    const added: Leaflet.Marker[] = [];
    for (const item of items) {
      if (!item.position) continue;
      const isFound = found.has(item.id);
      const selected = item.id === selectedId;
      const look = `${isFound}|${selected}`;
      const existing = pins.get(item.id);
      if (!existing) {
        const marker = L.marker(toLatLng(item.position), {
          icon: pinIcon(item, isFound, selected),
          title: finePointer ? '' : item.name,
          riseOnHover: true,
          zIndexOffset: selected ? 1000 : 0,
        });
        pinCategory.set(marker, item.category);
        if (finePointer) {
          marker.bindTooltip(pinTooltipHtml(item, isFound), {
            direction: 'top',
            offset: [0, -18],
            opacity: 1,
            className: styles.pinTooltip,
          });
        }
        marker.on('click', () => options.onSelect(item.id));
        marker.on('keypress', event => {
          if ((event as Leaflet.LeafletKeyboardEvent).originalEvent.key === 'Enter') options.onSelect(item.id);
        });
        pins.set(item.id, { marker, look });
        added.push(marker);
      } else if (existing.look !== look) {
        existing.marker.setIcon(pinIcon(item, isFound, selected));
        existing.marker.setZIndexOffset(selected ? 1000 : 0);
        if (finePointer) existing.marker.setTooltipContent(pinTooltipHtml(item, isFound));
        existing.look = look;
      }
    }
    if (added.length) pinLayer.addLayers(added);
    hasPins = items.length > 0;

    const signature = `${selectedRegion}|${areas.map(area => `${area.region}:${area.items.map(item => item.id).join()}`).join('|')}`;
    if (signature !== areaSignature) {
      areaSignature = signature;
      areaLayer.clearLayers();
      areaLayer.addLayers(areas.map(area => {
        const label = fill(options.labels.area, { region: area.region, count: area.items.length });
        const marker = L.marker(toLatLng(area.position), {
          icon: areaIcon(area.items.length, label, area.region === selectedRegion),
          title: finePointer ? '' : label,
          pane: AREA_PANE,
        });
        if (finePointer) {
          const tip = escapeHtml(fill(options.labels.searchAreaTag, { region: area.region, count: area.items.length }));
          marker.bindTooltip(`<div class="${styles.areaTip}">${tip}</div>`, {
            direction: 'top',
            offset: [0, 10],
            opacity: 1,
            className: styles.pinTooltip,
          });
        }
        areaCounts.set(marker, area.items.length);
        marker.on('click', () => options.onSelectArea(area));
        marker.on('keypress', event => {
          if ((event as Leaflet.LeafletKeyboardEvent).originalEvent.key === 'Enter') options.onSelectArea(area);
        });
        return marker;
      }));
    }
    syncAreas();
  }

  /** Only the latest trip may move the map. */
  let trip = 0;

  /** Travel to a place chosen away from the map (search, list, previous/next, link). */
  function focus(item: LocalizedMapLocation) {
    const current = ++trip;
    if (!item.position) return;
    const latlng = toLatLng(item.position);
    if (isArea(item)) {
      centerOn(latlng, Math.max(map.getZoom(), Math.min(maxZoom, areaZoom() + 0.5)));
      return;
    }
    const marker = pins.get(item.id)?.marker;
    const zoom = Math.max(map.getZoom(), jumpZoom());
    if (!marker) {
      centerOn(latlng, zoom);
      return;
    }
    // Already drawn on its own (possibly fanned out): move without zooming.
    if (map.hasLayer(marker) && map.getZoom() >= jumpZoom() - 0.5) {
      centerOn(marker.getLatLng(), map.getZoom());
      return;
    }
    arriveThen(() => reveal(current, marker));
    centerOn(latlng, zoom);
  }

  /** Runs once the next move and any cluster animation are over. */
  function arriveThen(action: () => void) {
    map.once('moveend', () => {
      // Markercluster ignores requests made while its zoom animation runs.
      if ((pinLayer as unknown as { _inZoomAnimation?: number })._inZoomAnimation) pinLayer.once('animationend', action);
      else action();
    });
  }

  /** Brings a marker out of its cluster, zooming further only if that can help. */
  function reveal(current: number, marker: Leaflet.Marker) {
    // The visitor may have chosen something else, or filtered this place away.
    if (current !== trip || !pinLayer.hasLayer(marker)) return;
    const parent = pinLayer.getVisibleParent(marker) as Leaflet.Marker | Leaflet.MarkerCluster | null;
    if (!parent || parent === marker) {
      centerOn(marker.getLatLng(), map.getZoom());
      return;
    }
    const cluster = parent as Leaflet.MarkerCluster;
    if (isStack(cluster, PIN_RADIUS) || map.getZoom() >= maxZoom) {
      pinLayer.once('spiderfied', () => {
        if (current === trip) centerOn(marker.getLatLng(), map.getZoom());
      });
      cluster.spiderfy();
      return;
    }
    arriveThen(() => reveal(current, marker));
    centerOn(marker.getLatLng(), Math.min(maxZoom, map.getZoom() + 0.75));
  }

  /** After a tap on the map, only nudge it if the sheet would hide the place. */
  function keepVisible(item: LocalizedMapLocation) {
    if (!item.position) return;
    const marker = pins.get(item.id)?.marker;
    const covered = options.insets();
    map.panInside(marker && map.hasLayer(marker) ? marker.getLatLng() : toLatLng(item.position), {
      paddingTopLeft: [covered.left + 32, covered.top + 56],
      paddingBottomRight: [covered.right + 32, covered.bottom + 32],
    });
  }

  function frame(points: MapPoint[]) {
    if (!points.length) return;
    trip += 1;
    const bounds = L.latLngBounds(points.map(toLatLng));
    const zoom = Math.min(jumpZoom(), map.getBoundsZoom(bounds, false, L.point(96, 96)));
    centerOn(bounds.getCenter(), Math.max(farthest(), zoom));
  }

  map.on('zoomend', () => {
    if (map.getZoom() < farthest()) {
      map.setZoom(farthest());
      return;
    }
    syncAreas();
    reportZoom();
  });
  map.on('click', options.onBackground);

  const resize = new ResizeObserver(() => {
    map.invalidateSize({ animate: false });
    if (map.getZoom() < farthest()) map.setZoom(farthest(), { animate: false });
    syncAreas();
    reportZoom();
  });
  resize.observe(element);

  function setGestures(mode: Gestures) {
    const move = mode !== 'none';
    const handlers: [Leaflet.Handler | undefined, boolean][] = [
      [map.dragging, move], [map.touchZoom, move], [map.doubleClickZoom, move], [map.boxZoom, move],
      [map.keyboard, move], [map.scrollWheelZoom, mode === 'all'],
    ];
    for (const [handler, on] of handlers) {
      if (on) handler?.enable();
      else handler?.disable();
    }
  }

  function jumpToBounds(box: [MapPoint, MapPoint]) {
    trip += 1;
    const bounds = L.latLngBounds(toLatLng(box[0]), toLatLng(box[1]));
    const covered = options.insets();
    const fitted = map.getBoundsZoom(bounds, false, L.point(48 + covered.left + covered.right, 48 + covered.top + covered.bottom));
    centerOn(bounds.getCenter(), Math.max(farthest(), Math.min(maxZoom, fitted)));
  }

  return {
    update,
    focus,
    keepVisible,
    frame,
    jumpToBounds,
    setGestures,
    /** Frames the places unless a few of them are already on screen. */
    frameIfHidden(points: MapPoint[]) {
      const view = map.getBounds();
      const onScreen = points.filter(point => view.contains(toLatLng(point))).length;
      if (onScreen < Math.min(3, points.length)) frame(points);
    },
    zoomIn: () => void map.zoomIn(),
    zoomOut: () => void map.setZoom(Math.max(farthest(), map.getZoom() - 0.75)),
    showAll: () => {
      const covered = options.insets();
      const fitted = map.getBoundsZoom(mapFrame, false, L.point(24 + covered.left + covered.right, 24 + covered.top + covered.bottom));
      centerOn(mapFrame.getCenter(), Math.max(farthest(), Math.min(maxZoom, fitted)));
    },
    showKeys: () => {
      const view = keysView();
      centerOn(view.center, view.zoom);
    },
    destroy() {
      resize.disconnect();
      map.remove();
    },
  };
}

export type MapEngine = ReturnType<typeof createMapEngine>;

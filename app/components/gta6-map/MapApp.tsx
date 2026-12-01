'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, CheckCircle2, EyeOff, Info, Map as MapIcon, Maximize2, Minus, Plus, Search, SlidersHorizontal, TreePalm, X } from 'lucide-react';

import { leonidaMap, mapLabels, type LocalizedMapLocation, type MapCategory, type MapPoint } from '@/app/lib/gta6-map';
import { gta6MapDataPath } from '@/app/lib/gta6-map-paths';
import LeonidaMap, { type LeonidaMapHandle } from './LeonidaMap';
import MapDetails, { type DetailsProps } from './MapDetails';
import MapRail, { MapPanel, type PanelName } from './MapRail';
import { MapDesktopSidebar, MapDrawer, type MenuProps } from './MapSidebar';
import type { Gestures } from './map-engine';
import {
  areaWalk, categories, categoryIcons, fill, groupAreas, isArea, isExact, markerId, noFilters,
  parseProgressBackup, pinWalk, progressKey, searchable, serializeProgressBackup,
  type Filters, type MapArea, type QuickRegion,
} from './shared';
import styles from './gta6-map.module.css';

const noInsets = { top: 0, right: 0, bottom: 0, left: 0 };
/** Below this width the desktop sidebar/rail becomes a drawer and details a bottom sheet. */
const narrowQuery = '(max-width: 899px)';
/** At or above this width the full labelled sidebar opens by default. */
const wideQuery = '(min-width: 1100px)';
const touchQuery = '(pointer: coarse)';
/** The sticky banner the ad network pins to the bottom of the screen. */
const stickyAds = '.adhesion_wrapper, #adhesion_mobile_wrapper, #adhesion_tablet_wrapper, #adhesion_desktop_wrapper';

/** A tap on the map keeps the view; any other choice travels to the place. */
type Selection = { id: string; travel: boolean; request: number };
type MapToast = { id: number; tone: 'success' | 'info' | 'error'; title: string; body: string; duration: number };

function useMediaQuery(query: string, fallback = false) {
  const [matches, setMatches] = useState(fallback);
  useEffect(() => {
    const media = window.matchMedia(query);
    const sync = () => setMatches(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [query]);
  return matches;
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

/** Marks our own history entry, so the Back button closes the full screen map. */
const appState = () => (window.history.state?.fbMapApp ? { fbMapApp: true } : null);

export default function MapApp({
  locale, total, categoryCounts, regions, initialCategory,
}: {
  locale: keyof typeof mapLabels;
  total: number;
  categoryCounts: Record<MapCategory, number>;
  regions: string[];
  initialCategory?: MapCategory;
}) {
  const t = mapLabels[locale];
  const baseFilters = useMemo<Filters>(() => ({ ...noFilters, categories: initialCategory ? [initialCategory] : [] }), [initialCategory]);
  const [locations, setLocations] = useState<LocalizedMapLocation[]>();
  const [mapReady, setMapReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [dataFailed, setDataFailed] = useState(false);
  const [filters, setFilters] = useState<Filters>(baseFilters);
  const [showAreas, setShowAreas] = useState(true);
  const [selection, setSelection] = useState<Selection>();
  const [found, setFound] = useState<Set<string>>(() => new Set());
  const [appMode, setAppMode] = useState(false);
  const [sidebarPref, setSidebarPref] = useState<boolean | null>(null);
  const [panel, setPanel] = useState<PanelName>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [wheelActive, setWheelActive] = useState(false);
  const [wheelHint, setWheelHint] = useState(false);
  const [zoomState, setZoomState] = useState({ canZoomIn: true, canZoomOut: true });
  const [copyStatus, setCopyStatus] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [toast, setToast] = useState<MapToast>();
  const [activeQuickRegion, setActiveQuickRegion] = useState<string>();
  const narrow = useMediaQuery(narrowQuery);
  const wide = useMediaQuery(wideQuery, true);
  const touch = useMediaQuery(touchQuery);
  const sidebarOpen = !narrow && (sidebarPref ?? wide);

  const map = useRef<LeonidaMapHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const hintTimer = useRef<number>();
  const toastTimer = useRef<number>();
  const toastSeq = useRef(0);
  const requests = useRef(0);
  const pendingView = useRef<'reveal' | 'region' | 'all'>();

  const byId = useMemo(() => new Map(locations?.map(item => [item.id, item])), [locations]);
  const walks = useMemo(() => ({
    pins: pinWalk(locations ?? []),
    areas: areaWalk(locations ?? []),
    unmapped: (locations ?? []).filter(item => !item.position),
  }), [locations]);

  const matches = useCallback((item: LocalizedMapLocation, active: Filters, done: Set<string>) => {
    const term = searchable(active.query);
    return (active.categories.length === 0 || active.categories.includes(item.category)) &&
      (active.region === 'all' || item.region === active.region) &&
      (active.collection === 'all' || item.category !== 'cards' || !active.categories.includes('cards') || item.collection === active.collection) &&
      (!active.onlyMissing || !done.has(item.id)) &&
      (!active.guide || item.href.split('#')[0] === `/${active.guide}`) &&
      (!term || searchable(`${item.name} ${item.region} ${t.categories[item.category]} ${item.collection ?? ''} ${item.directions}`).includes(term));
  }, [t]);

  const visible = useMemo(() => (locations ?? []).filter(item => matches(item, filters, found)), [locations, matches, filters, found]);
  const pins = useMemo(() => visible.filter(isExact), [visible]);
  const areas = useMemo(() => showAreas ? groupAreas(visible) : [], [visible, showAreas]);
  const counts = useMemo(() => {
    const totals = new Map<MapCategory | 'all', number>();
    if (!locations) {
      // Known before the data arrives, so the menu does not jump.
      totals.set('all', total);
      categories.forEach(key => totals.set(key, categoryCounts[key]));
      return totals;
    }
    const base = locations.filter(item => matches(item, { ...filters, categories: [] }, found));
    totals.set('all', base.length);
    for (const item of base) totals.set(item.category, (totals.get(item.category) ?? 0) + 1);
    return totals;
  }, [locations, matches, filters, found, total, categoryCounts]);

  const selected = selection ? byId.get(selection.id) : undefined;
  const areaPlaces = selected && isArea(selected) ? visible.filter(item => isArea(item) && item.region === selected.region) : [];
  const areaIndex = areaPlaces.findIndex(item => item.id === selected?.id);
  const filterCount = Number(filters.categories.length > 0) + Number(filters.region !== 'all') +
    Number(filters.onlyMissing) + Number(Boolean(filters.guide)) + Number(!showAreas);
  const gestures: Gestures = appMode ? 'all' : touch ? 'none' : wheelActive ? 'all' : 'no-wheel';

  const enterApp = useCallback((drawer = false) => {
    if (!window.history.state?.fbMapApp) window.history.pushState({ fbMapApp: true }, '');
    setAppMode(true);
    setDrawerOpen(drawer);
  }, []);

  function exitApp() {
    setDrawerOpen(false);
    if (window.history.state?.fbMapApp) window.history.back();
    else setAppMode(false);
  }

  const clearSelection = useCallback(() => {
    setSelection(undefined);
    setCopyStatus('');
    if (window.location.hash.startsWith('#pin-')) {
      window.history.replaceState(appState(), '', window.location.pathname + window.location.search);
    }
  }, []);

  const open = useCallback((item: LocalizedMapLocation, travel: boolean) => {
    // A link must not land on a place the current filters hide.
    setFilters(current => matches(item, current, found) ? current : noFilters);
    if (isArea(item)) setShowAreas(true);
    requests.current += 1;
    setSelection({ id: item.id, travel, request: requests.current });
    setDrawerOpen(false);
    setCopyStatus('');
    window.history.replaceState(appState(), '', `#${markerId(item.id)}`);
  }, [matches, found]);

  useEffect(() => {
    try {
      const items: unknown = JSON.parse(window.localStorage.getItem(progressKey) || '[]');
      if (Array.isArray(items)) setFound(new Set(items.filter((id): id is string => typeof id === 'string')));
    } catch {
      // Progress remains available during this visit if storage is disabled.
    }
    const controller = new AbortController();
    fetch(gta6MapDataPath, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error(`Map data: ${response.status}`);
        return response.json() as Promise<LocalizedMapLocation[]>;
      })
      .then(setLocations)
      .catch(error => {
        if (!controller.signal.aborted) {
          console.error(error);
          setDataFailed(true);
        }
      });
    return () => controller.abort();
  }, []);

  // Links into the map: #pin-<place>, #show-<category>, #guide-<article>.
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => {
    if (!locations) return;
    function readHash(arriving: boolean) {
      const hash = decodeURIComponent(window.location.hash.slice(1));
      if (!hash) {
        setSelection(undefined);
        return;
      }
      const item = hash.startsWith('pin-') ? byId.get(hash.slice(4)) : undefined;
      const category = categories.find(key => hash === `show-${key}`);
      const guide = hash.startsWith('guide-') ? hash.slice(6) : undefined;
      if (!item && !category && !guide) return;
      const phone = window.matchMedia(narrowQuery).matches;
      // A shared link starts at the top; a link in the text brings the map into view
      // (on phones it opens full screen, and closing it returns to the text).
      if (arriving) window.scrollTo(0, 0);
      else if (!phone) root.current?.scrollIntoView({ block: 'start' });
      // Take the fragment off the entry the link made, so Back does not replay it.
      window.history.replaceState(appState(), '', window.location.pathname + window.location.search);
      if (phone) enterApp();
      if (item) {
        openRef.current(item, true);
        return;
      }
      pendingView.current = 'reveal';
      setSelection(undefined);
      setFilters({ ...noFilters, categories: category ? [category] : [], guide });
    }
    const followLink = () => readHash(false);
    function followHistory() {
      setAppMode(Boolean(window.history.state?.fbMapApp));
    }
    readHash(true);
    window.addEventListener('hashchange', followLink);
    window.addEventListener('popstate', followHistory);
    return () => {
      window.removeEventListener('hashchange', followLink);
      window.removeEventListener('popstate', followHistory);
    };
  }, [locations, byId, enterApp]);

  // Move the map once the details are on screen, so their size can be taken into account.
  useEffect(() => {
    if (!selection || !mapReady) return;
    const item = byId.get(selection.id);
    if (!item) return;
    if (selection.travel) map.current?.focus(item);
    else map.current?.keepVisible(item);
  }, [selection, mapReady, byId]);

  useEffect(() => {
    const action = pendingView.current;
    if (!action || !mapReady || !locations) return;
    pendingView.current = undefined;
    const points = visible.flatMap<MapPoint>(item => item.position && (showAreas || isExact(item)) ? [item.position] : []);
    if (action === 'all') map.current?.showAll();
    else if (action === 'region') map.current?.frame(points);
    else map.current?.frameIfHidden(points);
  }, [visible, showAreas, mapReady, locations]);

  // The phone preview cannot be moved, so frame the map afresh once it is full screen.
  const arrange = useRef<() => void>(() => {});
  arrange.current = () => {
    if (selected) {
      map.current?.focus(selected);
    } else if (filters.categories.length || filters.region !== 'all' || filters.guide || filters.query) {
      map.current?.frame(visible.flatMap<MapPoint>(item => item.position && (showAreas || isExact(item)) ? [item.position] : []));
    } else {
      map.current?.showKeys();
    }
  };
  useEffect(() => {
    if (!appMode || !mapReady || !window.matchMedia(touchQuery).matches) return;
    const timer = window.setTimeout(() => arrange.current(), 160);
    return () => window.clearTimeout(timer);
  }, [appMode, mapReady]);

  useEffect(() => {
    if (!appMode) return;
    const page = document.documentElement;
    const scroll = window.scrollY;
    // The text and ads under the map are taken out of the layout while it covers them.
    page.dataset.mapApp = 'true';
    page.style.overflow = 'hidden';
    const element = root.current;
    // Leave room for the sticky banner: the map must never cover an ad, nor be covered.
    function fitAboveAd() {
      let height = 0;
      document.querySelectorAll(stickyAds).forEach(ad => {
        const box = ad.getBoundingClientRect();
        if (box.height > 0 && box.top < window.innerHeight && box.bottom >= window.innerHeight - 4) {
          height = Math.max(height, window.innerHeight - box.top);
        }
      });
      element?.style.setProperty('--ad-bottom', `${Math.min(height, window.innerHeight / 3)}px`);
    }
    fitAboveAd();
    const timer = window.setInterval(fitAboveAd, 1000);
    return () => {
      window.clearInterval(timer);
      element?.style.removeProperty('--ad-bottom');
      delete page.dataset.mapApp;
      page.style.overflow = '';
      window.requestAnimationFrame(() => window.scrollTo(0, scroll));
    };
  }, [appMode]);

  function changeFilters(change: Partial<Filters>) {
    const next = { ...filters, ...change };
    // Moving the map follows deliberate choices, not each letter typed.
    pendingView.current = change.region !== undefined ? (change.region === 'all' ? 'all' : 'region')
      : change.query === undefined ? 'reveal' : undefined;
    if (change.region !== undefined) setActiveQuickRegion(undefined);
    setFilters(next);
    setCopyStatus('');
    if (selected && !matches(selected, next, found)) clearSelection();
  }

  function toggleCategory(category: MapCategory) {
    changeFilters({
      categories: filters.categories.includes(category)
        ? filters.categories.filter(item => item !== category)
        : [...filters.categories, category],
    });
  }

  function changeAreas(show: boolean) {
    setShowAreas(show);
    if (!show && selected && isArea(selected)) clearSelection();
  }

  function resetFilters() {
    pendingView.current = undefined;
    setFilters(noFilters);
    setShowAreas(true);
    setActiveQuickRegion(undefined);
  }

  function jumpToRegion(region: QuickRegion) {
    setActiveQuickRegion(region.id);
    map.current?.jumpToBounds(region.bounds);
  }

  function selectArea(area: MapArea) {
    open(area.items.find(item => !found.has(item.id)) ?? area.items[0], false);
  }

  /** The closest visible place before or after this one, of the same kind. */
  function neighbour(direction: 1 | -1) {
    if (!selected) return undefined;
    const pool = isExact(selected) ? walks.pins : isArea(selected) ? walks.areas : walks.unmapped;
    const start = pool.findIndex(item => item.id === selected.id);
    const shown = new Set(visible.map(item => item.id));
    for (let offset = 1; offset < pool.length; offset += 1) {
      const next = pool[((start + direction * offset) % pool.length + pool.length) % pool.length];
      if (shown.has(next.id)) return next;
    }
    return undefined;
  }

  function persistFound(next: Set<string>) {
    setFound(next);
    try {
      window.localStorage.setItem(progressKey, JSON.stringify(Array.from(next)));
    } catch {
      // Keep this visit's progress when persistent storage is unavailable.
    }
  }

  function toggleFound(id: string) {
    const next = new Set(found);
    if (!next.delete(id)) next.add(id);
    persistFound(next);
    setCopyStatus('');
  }

  function dismissToast() {
    window.clearTimeout(toastTimer.current);
    setToast(undefined);
  }

  function showToast(tone: MapToast['tone'], title: string, body: string, duration = 9500) {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, tone, title, body, duration });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(undefined), duration);
  }

  useEffect(() => () => {
    window.clearTimeout(toastTimer.current);
    window.clearTimeout(hintTimer.current);
  }, []);

  function exportProgress() {
    const json = serializeProgressBackup(found);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'finalboss-gta6-map-progress.json';
    link.click();
    URL.revokeObjectURL(url);
    setBackupStatus(t.exported);
    showToast(
      'success',
      t.backupExportToastTitle,
      found.size > 0 ? fill(t.backupExportToastBody, { count: found.size }) : t.backupExportEmptyBody,
    );
  }

  function importProgress(raw: string) {
    const validIds = locations ? new Set(locations.map(item => item.id)) : undefined;
    const parsed = parseProgressBackup(raw, validIds);
    if (!parsed) {
      setBackupStatus(t.importError);
      showToast('error', t.importError, t.backupErrorToastBody);
      return;
    }
    persistFound(new Set(parsed));
    const summary = fill(t.importSuccess, { count: parsed.length });
    setBackupStatus(summary);
    showToast('success', summary, t.backupImportToastBody);
  }

  function showBackupHelp() {
    showToast('info', t.backupHelpLabel, t.backupHelpBody, 11000);
  }

  async function copyLocation(id: string) {
    window.history.replaceState(appState(), '', `#${markerId(id)}`);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus(t.copied);
    } catch {
      setCopyStatus(t.copyFailed);
    }
  }

  const previous = neighbour(-1);
  const next = neighbour(1);

  // Keyboard shortcuts: / search, ← → step between places, F toggle found, Esc dismiss.
  const shortcuts = useRef<(event: KeyboardEvent) => void>(() => {});
  shortcuts.current = event => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Escape') {
      const from = event.target as Node;
      if (from !== document.body && !root.current?.contains(from)) return;
      if (toast) dismissToast();
      else if (drawerOpen) setDrawerOpen(false);
      else if (selection) clearSelection();
      else if (panel) setPanel(undefined);
      else if (appMode) exitApp();
      else return;
      event.preventDefault();
      return;
    }
    if (isTypingTarget(event.target)) return;
    if (event.key === '/') {
      event.preventDefault();
      if (narrow) {
        if (!appMode) enterApp(true);
        else setDrawerOpen(true);
        window.setTimeout(() => searchInput.current?.focus(), 60);
      } else if (sidebarOpen) {
        if (selection) clearSelection();
        window.setTimeout(() => searchInput.current?.focus({ preventScroll: true }), 20);
      } else {
        if (selection) clearSelection();
        setPanel('search');
      }
      return;
    }
    if (!selected) return;
    if (event.key === 'ArrowLeft' && previous) {
      event.preventDefault();
      open(previous, true);
    } else if (event.key === 'ArrowRight' && next) {
      event.preventDefault();
      open(next, true);
    } else if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      toggleFound(selected.id);
    }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => shortcuts.current(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Opening the search panel puts the cursor in it.
  useEffect(() => {
    if (panel === 'search' && !narrow && !sidebarOpen) searchInput.current?.focus({ preventScroll: true });
  }, [panel, narrow, sidebarOpen]);

  function togglePanel(name: PanelName) {
    // An open place gives way to the panel just asked for.
    if (selection) clearSelection();
    setPanel(current => (current === name && !selection ? undefined : name));
  }

  function showWheelHint() {
    if (gestures !== 'no-wheel') return;
    setWheelHint(true);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setWheelHint(false), 1600);
  }

  /** How much of the map is covered by a floating flyout or mobile sheet. */
  function sheetInsets() {
    const flyout = root.current?.querySelector<HTMLElement>(`.${styles.flyout}`);
    if (flyout?.offsetWidth) return { ...noInsets, left: flyout.offsetWidth };
    const sheet = stage.current?.querySelector<HTMLElement>(`.${styles.sheet}`);
    const area = stage.current;
    if (!sheet || !area) return noInsets;
    // A narrow sheet sits on the left (sideways phones); a full-width one at the bottom.
    return sheet.offsetWidth < area.offsetWidth * 0.8
      ? { ...noInsets, left: sheet.offsetLeft + sheet.offsetWidth }
      : { ...noInsets, bottom: sheet.offsetHeight };
  }

  const details: DetailsProps | undefined = selected && {
    locale,
    item: selected,
    found: found.has(selected.id),
    areaStep: areaIndex >= 0 ? { index: areaIndex + 1, count: areaPlaces.length } : undefined,
    status: copyStatus,
    onPrevious: previous && (() => open(previous, true)),
    onNext: next && (() => open(next, true)),
    onToggleFound: () => toggleFound(selected.id),
    onCopy: () => copyLocation(selected.id),
    onClose: clearSelection,
  };
  const menu: MenuProps = {
    locale,
    filters,
    counts,
    regions,
    results: locations ? visible : undefined,
    found,
    total,
    showAreas,
    activeQuickRegion,
    backupStatus,
    onChange: changeFilters,
    onToggleCategory: toggleCategory,
    onShowAreas: changeAreas,
    onSelect: item => open(item, true),
    onJumpRegion: jumpToRegion,
    onExportProgress: exportProgress,
    onImportProgress: importProgress,
    onBackupHelp: showBackupHelp,
    onReset: resetFilters,
  };

  const flyout = !narrow && !sidebarOpen && (details || panel);
  const foundPercent = total > 0 ? Math.min(100, Math.round((found.size / total) * 100)) : 0;

  // Removable chips for active filters so the visitor always knows why pins are filtered.
  const chips: { key: string; label: string; category?: MapCategory; onRemove: () => void }[] = [
    ...filters.categories.map(cat => ({
      key: `cat-${cat}`,
      label: t.categories[cat],
      category: cat,
      onRemove: () => toggleCategory(cat),
    })),
    ...(filters.query.trim() ? [{
      key: 'query',
      label: `“${filters.query.trim()}”`,
      onRemove: () => changeFilters({ query: '' }),
    }] : []),
    ...(filters.region !== 'all' ? [{
      key: 'region',
      label: filters.region,
      onRemove: () => changeFilters({ region: 'all' }),
    }] : []),
    ...(filters.collection !== 'all' && filters.categories.includes('cards') ? [{
      key: 'collection',
      label: filters.collection,
      category: 'cards' as MapCategory,
      onRemove: () => changeFilters({ collection: 'all' }),
    }] : []),
    ...(filters.guide ? [{
      key: 'guide',
      label: t.guideFilter,
      onRemove: () => changeFilters({ guide: undefined }),
    }] : []),
    ...(filters.onlyMissing ? [{
      key: 'missing',
      label: t.remaining,
      onRemove: () => changeFilters({ onlyMissing: false }),
    }] : []),
    ...(!showAreas ? [{
      key: 'areas',
      label: t.hideAreasChip,
      onRemove: () => changeAreas(true),
    }] : []),
  ];

  return (
    <div ref={root} className={styles.app} data-app={appMode} data-sidebar={sidebarOpen} data-panel={Boolean(flyout)}
      data-drawer={drawerOpen ? 'open' : 'closed'}>
      {/* Shown on phones while the map is full screen. */}
      <div className={styles.topbar}>
        <button type="button" onClick={() => setDrawerOpen(true)}>
          <SlidersHorizontal size={17} aria-hidden="true" /> {t.filters}
          {filterCount > 0 && <span className={styles.filterCount}>{filterCount}</span>}
        </button>
        <button type="button" aria-label={t.search} onClick={() => { setDrawerOpen(true); window.setTimeout(() => searchInput.current?.focus(), 60); }}>
          <Search size={17} aria-hidden="true" />
        </button>
        <span className={styles.topCount}>{found.size} / {total}</span>
        <button type="button" aria-label={t.closeApp} onClick={exitApp}><X size={19} aria-hidden="true" /></button>
      </div>

      {narrow ? (
        <>
          <div className={styles.sidebar} role="complementary" aria-label={t.menu}>
            <MapDrawer ref={searchInput} {...menu} onClose={() => setDrawerOpen(false)} />
          </div>
          {drawerOpen && <button type="button" className={styles.scrim} aria-label={t.closeMenu} onClick={() => setDrawerOpen(false)} />}
        </>
      ) : sidebarOpen ? (
        <div className={`${styles.desktopSidebar} ${styles.scripted}`} role="complementary" aria-label={t.menu}>
          {details ? (
            <MapDetails variant="panel" backLabel={t.backToMenu} {...details} />
          ) : (
            <MapDesktopSidebar ref={searchInput} {...menu} onCollapse={() => { setPanel(undefined); setSidebarPref(false); }} />
          )}
        </div>
      ) : (
        <MapRail {...menu} panel={details ? undefined : panel} onTogglePanel={togglePanel}
          onExpandSidebar={() => { setPanel(undefined); setSidebarPref(true); }} className={styles.scripted} />
      )}
      {flyout && (
        <div className={styles.flyout} role="complementary" aria-label={t.menu}>
          {details ? <MapDetails variant="panel" backLabel={panel === 'search' ? t.backToPlaces : undefined} {...details} />
            : panel && <MapPanel ref={searchInput} {...menu} panel={panel} onClose={() => setPanel(undefined)} />}
        </div>
      )}

      <div ref={stage} className={styles.stage} data-sheet={Boolean(details && narrow && appMode)}
        onPointerDown={event => { if (event.pointerType === 'mouse') setWheelActive(true); }}
        onMouseLeave={() => setWheelActive(false)} onWheel={showWheelHint}>
        {/* Shown until the interactive map is drawn, and without JavaScript. */}
        {(!mapReady || mapFailed) && (
          <Image className={styles.staticMap} src={leonidaMap.overview} alt={t.mapCredit} width={1080} height={1477} unoptimized priority />
        )}
        {!mapFailed && (
          <LeonidaMap ref={map} label={t.map} labels={t} gestures={gestures} pins={pins} areas={areas} found={found}
            selectedId={selected?.id} selectedRegion={selected && isArea(selected) ? selected.region : undefined}
            insets={sheetInsets}
            onSelect={id => { const item = byId.get(id); if (item) open(item, false); }}
            onSelectArea={selectArea}
            onBackground={() => {
              if (selection) clearSelection();
              else if (!sidebarOpen) setPanel(undefined);
            }}
            onZoom={setZoomState}
            onReady={() => setMapReady(true)}
            onError={() => setMapFailed(true)} />
        )}
        {(mapFailed || dataFailed) && <p className={styles.mapMessage} role="alert">{mapFailed ? t.mapUnavailable : t.loadFailed}</p>}
        {locations && visible.length === 0 && !selected && (
          <div className={styles.mapMessage} role="status">
            <p>{t.empty}</p>
            <button type="button" onClick={resetFilters}>{t.reset}</button>
          </div>
        )}
        {mapReady && !mapFailed && (
          <>
            <div className={styles.tools}>
              {!appMode && (
                <button type="button" className={styles.tip} aria-label={t.openApp} data-tip={t.openApp} onClick={() => enterApp()}><Maximize2 size={17} aria-hidden="true" /></button>
              )}
              <button type="button" className={styles.tip} aria-label={t.overview} data-tip={t.overview} onClick={() => { setActiveQuickRegion(undefined); map.current?.showAll(); }}><MapIcon size={17} aria-hidden="true" /></button>
              <button type="button" className={styles.tip} aria-label={t.fit} data-tip={t.fit} onClick={() => { setActiveQuickRegion('keys'); map.current?.showKeys(); }}><TreePalm size={17} aria-hidden="true" /></button>
              <button type="button" className={styles.tip} aria-label={t.plus} data-tip={t.plus} disabled={!zoomState.canZoomIn} onClick={() => map.current?.zoomIn()}><Plus size={18} aria-hidden="true" /></button>
              <button type="button" className={styles.tip} aria-label={t.minus} data-tip={t.minus} disabled={!zoomState.canZoomOut} onClick={() => map.current?.zoomOut()}><Minus size={18} aria-hidden="true" /></button>
              <button type="button" className={`${styles.tip} ${styles.counter}`} aria-pressed={filters.onlyMissing} data-tip={t.foundToggle}
                onClick={() => changeFilters({ onlyMissing: !filters.onlyMissing })}>
                {filters.onlyMissing ? <EyeOff size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
                <span aria-live="polite">{found.size} / {total} <span className="sr-only">{t.found}</span></span>
                <span className={styles.counterTrack} aria-hidden="true"><span style={{ width: `${foundPercent}%` }} /></span>
              </button>
            </div>

            {chips.length > 0 && (!narrow || appMode) && (
              <div className={styles.chips} role="region" aria-label={t.activeFilters}>
                {chips.map(chip => (
                  <button key={chip.key} type="button" className={`${styles.chip} ${chip.category ? styles[chip.category] : ''}`}
                    onClick={chip.onRemove}>
                    <span>{chip.label}</span>
                    <X size={13} aria-hidden="true" />
                  </button>
                ))}
                {chips.length > 1 && (
                  <button type="button" className={`${styles.chip} ${styles.chipClear}`} onClick={resetFilters}>
                    {t.clearAll}
                  </button>
                )}
              </div>
            )}

            {appMode && (
              <button type="button" className={styles.appButton} onClick={exitApp}>
                <X size={17} aria-hidden="true" /> <span>{t.closeApp}</span>
              </button>
            )}
          </>
        )}
        {/* On phones, keep the preview clean and open straight into full screen. */}
        {!appMode && (touch || narrow) && (
          <button type="button" className={styles.explore} onClick={() => enterApp()}
            onTouchStart={event => { if (event.touches.length > 1) enterApp(); }}>
            <span><Maximize2 size={17} aria-hidden="true" /> {t.explore}</span>
          </button>
        )}
        <p className={styles.wheelHint} data-show={wheelHint} aria-hidden="true">{t.wheelHint}</p>
        {details && narrow && appMode && <MapDetails variant="sheet" {...details} />}
      </div>

      {/* Phone shortcuts under the map preview, with a right fade indicating scroll. */}
      <div className={`${styles.quickbarWrap} ${styles.scripted}`}>
        <div className={styles.quickbar}>
          <button type="button" onClick={() => enterApp(true)}>
            <SlidersHorizontal size={16} aria-hidden="true" /> {t.allFilters}
          </button>
          {categories.map(key => {
            const Icon = categoryIcons[key];
            return (
              <button key={key} type="button" className={styles[key]} aria-pressed={filters.categories.includes(key)}
                onClick={() => { toggleCategory(key); enterApp(); }}>
                <Icon size={16} aria-hidden="true" /> {t.categories[key]} <small>{categoryCounts[key]}</small>
              </button>
            );
          })}
        </div>
      </div>

      {toast && (
        <div key={toast.id} className={styles.toast} data-tone={toast.tone}
          role={toast.tone === 'error' ? 'alert' : 'status'} aria-live="polite"
          onMouseEnter={() => window.clearTimeout(toastTimer.current)}
          onMouseLeave={() => {
            window.clearTimeout(toastTimer.current);
            toastTimer.current = window.setTimeout(() => setToast(undefined), 4000);
          }}>
          <span className={styles.toastIcon} aria-hidden="true">
            {toast.tone === 'success' ? <CheckCircle2 size={18} />
              : toast.tone === 'error' ? <AlertCircle size={18} />
                : <Info size={18} />}
          </span>
          <div className={styles.toastBody}>
            <strong>{toast.title}</strong>
            <p>{toast.body}</p>
          </div>
          <button type="button" className={styles.toastClose} aria-label={t.dismissToast} onClick={dismissToast}>
            <X size={16} aria-hidden="true" />
          </button>
          <span className={styles.toastBar} style={{ animationDuration: `${toast.duration}ms` }} aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

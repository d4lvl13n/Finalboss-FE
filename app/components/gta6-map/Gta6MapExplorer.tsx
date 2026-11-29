'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, CreditCard, Feather, Flag, Gem, Link2, List, Map, MapPin, Minus, Plus, RotateCcw, ScanLine, Search, SlidersHorizontal, Timer, Watch, Waves, X } from 'lucide-react';

import AdSlot from '@/app/components/Section/AdSlot';
import { cardCollectionGuide, cardCollections, leonidaMap, mapLabels, type CardCollection, type LocalizedMapLocation, type MapCategory, type MapPoint, type MapRegion } from '@/app/lib/gta6-map';
import styles from './gta6-map.module.css';

const categoryIcons = { cards: CreditCard, watches: Watch, flamingos: Feather, jumps: Timer, scans: ScanLine, secrets: Gem, exploration: Waves, activities: Flag };
const categories = Object.keys(categoryIcons) as MapCategory[];
const storageKey = 'finalboss:gta6-map-found:v1';
const collections = Object.keys(cardCollections) as CardCollection[];
const markerId = (id: string) => `pin-${id}`;
const searchable = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const keysCenter: MapPoint = [42.5, 83.8];
const overviewCenter: MapPoint = [50, 50];

type MarkerGroup = { point: MapPoint; items: LocalizedMapLocation[] };

function readCenter(viewport: HTMLDivElement, scene: HTMLDivElement): MapPoint {
  return [
    (viewport.scrollLeft - scene.offsetLeft + viewport.clientWidth / 2) * 100 / scene.offsetWidth,
    (viewport.scrollTop - scene.offsetTop + viewport.clientHeight / 2) * 100 / scene.offsetHeight,
  ];
}

function centerMap(viewport: HTMLDivElement, scene: HTMLDivElement, point: MapPoint) {
  viewport.scrollLeft = scene.offsetLeft + scene.offsetWidth * point[0] / 100 - viewport.clientWidth / 2;
  viewport.scrollTop = scene.offsetTop + scene.offsetHeight * point[1] / 100 - viewport.clientHeight / 2;
}

function groupMarkers(locations: LocalizedMapLocation[], width: number, height: number) {
  const groups: MarkerGroup[] = [];
  for (const item of locations) {
    if (!item.position) continue;
    const [x, y] = item.position;
    const group = groups.find(({ point }) =>
      Math.hypot((point[0] - x) * width / 100, (point[1] - y) * height / 100) < 39,
    );
    if (!group) {
      groups.push({ point: [x, y], items: [item] });
      continue;
    }
    const count = group.items.length;
    group.point = [(group.point[0] * count + x) / (count + 1), (group.point[1] * count + y) / (count + 1)];
    group.items.push(item);
  }
  return groups;
}

export default function Gta6MapExplorer({
  locale, locations,
}: {
  locale: keyof typeof mapLabels;
  locations: LocalizedMapLocation[];
}) {
  const t = mapLabels[locale];
  const [ready, setReady] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const [openGroup, setOpenGroup] = useState<MarkerGroup>();
  const [found, setFound] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [searchActive, setSearchActive] = useState(false);
  const [category, setCategory] = useState<MapCategory | 'all'>('all');
  const [collection, setCollection] = useState<CardCollection | 'all'>('all');
  const [region, setRegion] = useState<MapRegion | 'all'>('all');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState<number | null>(null);
  const [copyStatus, setCopyStatus] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const filters = useRef<HTMLDetailsElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const closeControl = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement>();
  const scene = useRef<HTMLDivElement>(null);
  const zoomCenter = useRef<MapPoint | undefined>(keysCenter);
  const drag = useRef<{ x: number; y: number; left: number; top: number }>();

  useEffect(() => {
    function readHash() {
      const id = window.location.hash.replace(/^#pin-/, '');
      const item = locations.find(item => item.id === id);
      setSelectedId(item?.id);
      setOpenGroup(undefined);
      setCopyStatus('');
      if (!item) {
        drawer.current?.close();
        return;
      }
      // The fragment also points to the server-rendered list for no-JS readers.
      // With the map active, keep that deep link at the map instead of the list.
      window.scrollTo(0, 0);
      if (!item.position) return;
      if (viewport.current && scene.current) centerMap(viewport.current, scene.current, item.position);
      else zoomCenter.current = item.position;
    }
    readHash();
    try {
      const items: unknown = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(items)) {
        setFound(locations.filter(item => items.includes(item.id)).map(item => item.id));
      }
    } catch {
      // Progress remains available during this visit if storage is disabled.
    }
    setReady(true);
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, [locations]);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      if (!zoomCenter.current && scene.current) {
        zoomCenter.current = readCenter(element, scene.current);
      }
      setSize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function closeOnOutsidePress(event: globalThis.PointerEvent) {
      const panel = filters.current;
      if (panel?.open && !panel.contains(event.target as Node)) panel.open = false;
    }
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, []);

  const fit = Math.min(size.width / leonidaMap.width, size.height / leonidaMap.height);
  const keysWidth = size.width <= 500 ? 0.41 : 0.46;
  const keysFit = Math.min(size.width / (leonidaMap.width * keysWidth), size.height / (leonidaMap.height * 0.17));
  const keysZoom = fit ? Math.max(1, keysFit / fit) : 1;
  const viewZoom = zoom ?? keysZoom;
  const maximumZoom = Math.max(24, keysZoom * 3);
  const width = Math.round(leonidaMap.width * fit * viewZoom);
  const height = Math.round(leonidaMap.height * fit * viewZoom);

  useEffect(() => {
    const center = zoomCenter.current;
    if (!center || !viewport.current || !scene.current) return;
    centerMap(viewport.current, scene.current, center);
    zoomCenter.current = undefined;
  }, [width, height, size]);

  useEffect(() => {
    const dialog = drawer.current;
    if (!dialog || !(selectedId || openGroup)) return;
    if (!dialog.open) dialog.showModal();
    closeControl.current?.focus({ preventScroll: true });
  }, [selectedId, openGroup]);

  const regions = Array.from(new Set(locations.map(item => item.region))).sort((a, b) => a.localeCompare(b));
  const term = searchable(query);
  const activeCollection = category === 'cards' ? collection : 'all';
  const visible = locations.filter(item =>
    (category === 'all' || item.category === category) &&
    (region === 'all' || item.region === region) &&
    (activeCollection === 'all' || item.collection === activeCollection) &&
    (!onlyMissing || !found.includes(item.id)) &&
    (!term || searchable(`${item.name} ${item.region} ${t.categories[item.category]} ${item.collection ?? ''} ${item.directions}`).includes(term)),
  );
  const selected = locations.find(item => item.id === selectedId);
  const groups = width && height ? groupMarkers(visible, width, height) : [];
  const filterCount = Number(category !== 'all') + Number(region !== 'all') +
    Number(activeCollection !== 'all') + Number(onlyMissing);
  const showMatches = searchActive && Boolean(term);

  function select(event: MouseEvent<HTMLAnchorElement>, item: LocalizedMapLocation, fromList = false) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opener.current = event.currentTarget;
    showLocation(item, fromList);
  }

  function showLocation(item: LocalizedMapLocation, focusOnMap = false) {
    setSearchActive(false);
    setSelectedId(item.id);
    setCopyStatus('');
    window.history.replaceState(null, '', `#${markerId(item.id)}`);
    if (focusOnMap && item.position && viewport.current && scene.current) {
      if (viewZoom < keysZoom) changeZoom(null, item.position);
      else centerMap(viewport.current, scene.current, item.position);
    }
  }

  function clearLocation() {
    setSelectedId(undefined);
    setCopyStatus('');
    if (selectedId && window.location.hash === `#${markerId(selectedId)}`) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function closeDrawer() {
    if (selectedId && !opener.current) window.scrollTo(0, 0);
    clearLocation();
    setOpenGroup(undefined);
    const target = opener.current?.isConnected ? opener.current : viewport.current;
    target?.focus({ preventScroll: true });
    opener.current = undefined;
  }

  function toggleFound(id: string) {
    const next = found.includes(id) ? found.filter(item => item !== id) : [...found, id];
    setFound(next);
    setCopyStatus('');
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep this visit's progress when persistent storage is unavailable.
    }
  }

  async function copyLocation(id: string) {
    window.history.replaceState(null, '', `#${markerId(id)}`);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus(t.copied);
    } catch {
      setCopyStatus(t.copyFailed);
    }
  }

  function changeZoom(next: number | null, point?: MapPoint) {
    const element = viewport.current;
    const plane = scene.current;
    if (!element || !plane) return;
    const center = point ?? readCenter(element, plane);
    const nextZoom = next ?? keysZoom;
    if (nextZoom === viewZoom) centerMap(element, plane, center);
    else zoomCenter.current = center;
    setZoom(next);
  }

  function chooseRegion(next: MapRegion | 'all') {
    setRegion(next);
    setCopyStatus('');
    if (next === 'all') {
      changeZoom(null, keysCenter);
      return;
    }
    const points = locations.flatMap(item => item.region === next && item.position ? [item.position] : []);
    if (!points.length) return;
    const sum = points.reduce<MapPoint>((total, [x, y]) => [total[0] + x, total[1] + y], [0, 0]);
    changeZoom(keysZoom, [sum[0] / points.length, sum[1] / points.length]);
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (viewZoom === 1 || event.button !== 0 || event.pointerType !== 'mouse' || (event.target as HTMLElement).closest('a, button')) return;
    const element = event.currentTarget;
    element.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start) return;
    event.currentTarget.scrollLeft = start.left + start.x - event.clientX;
    event.currentTarget.scrollTop = start.top + start.y - event.clientY;
  }

  function clearFilters() {
    setQuery('');
    setCategory('all');
    setCollection('all');
    setRegion('all');
    setOnlyMissing(false);
    setCopyStatus('');
  }

  return (
    <div className={styles.explorer}>
      <header className={styles.toolbar}>
        <div className={styles.title}>
          <Link href="/game/gta-6" className={styles.back} aria-label={t.backToHub} title={t.backToHub}>
            <ArrowLeft size={19} aria-hidden="true" />
          </Link>
          <h1><span className="sr-only">{t.title}</span><span aria-hidden="true">{t.shortTitle}</span></h1>
        </div>
        {ready && (
          <>
            <form className={styles.searchBox} role="search" onSubmit={event => {
              event.preventDefault();
              if (!term || !visible[0]) return;
              opener.current = searchInput.current ?? undefined;
              showLocation(visible[0], true);
            }} onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setSearchActive(false);
            }} onKeyDown={event => {
              if (event.key === 'Escape' && showMatches) {
                event.preventDefault();
                searchInput.current?.focus();
                setSearchActive(false);
              }
            }}>
              <label className={styles.search}>
                <Search size={17} aria-hidden="true" />
                <span className="sr-only">{t.search}</span>
                <input ref={searchInput} type="search" value={query} placeholder={t.searchHint}
                  onFocus={() => {
                    if (filters.current) filters.current.open = false;
                    setSearchActive(true);
                  }}
                  onChange={event => { setQuery(event.target.value); setSearchActive(true); }} />
              </label>
              {showMatches && (
                <div className={styles.matches}>
                  {visible.length ? (
                    <>
                      <ul>
                        {visible.slice(0, 6).map(item => {
                          const Icon = categoryIcons[item.category];
                          return (
                            <li key={item.id} className={styles[item.category]}>
                              <a href={`#${markerId(item.id)}`} onClick={event => select(event, item, true)}>
                                <Icon size={16} aria-hidden="true" />
                                <span><strong>{item.name}</strong><small>{item.region} · {t.categories[item.category]}</small></span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                      {visible.length > 6 && <a className={styles.allMatches} href="#gta6-map-results" onClick={() => setSearchActive(false)}>{t.showList} ({visible.length})</a>}
                    </>
                  ) : <p role="status">{t.empty}</p>}
                </div>
              )}
            </form>
            <details ref={filters} className={styles.filters} onKeyDown={event => {
              if (event.key === 'Escape' && event.currentTarget.open) {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary')?.focus();
              }
            }}>
              <summary className={styles.control}>
                <SlidersHorizontal size={17} aria-hidden="true" /> {t.filters}
                {filterCount > 0 && <span className={styles.filterCount}>{filterCount}</span>}
              </summary>
              <div className={styles.filterPanel}>
                <label>
                  {t.category}
                  <select aria-label={t.category} value={category} onChange={event => setCategory(event.target.value as MapCategory | 'all')}>
                    <option value="all">{t.all}</option>
                    {categories.map(key => <option key={key} value={key}>{t.categories[key]}</option>)}
                  </select>
                </label>
                <label>
                  {t.region}
                  <select aria-label={t.region} value={region} onChange={event => chooseRegion(event.target.value as MapRegion | 'all')}>
                    <option value="all">{t.allRegions}</option>
                    {regions.map(area => <option key={area} value={area}>{area}</option>)}
                  </select>
                </label>
                {category === 'cards' && (
                  <label>
                    {t.collection}
                    <select aria-label={t.collection} value={collection} onChange={event => setCollection(event.target.value as CardCollection | 'all')}>
                      <option value="all">{t.allCollections}</option>
                      {collections.map(name => <option key={name} value={name}>{name} ({cardCollections[name]})</option>)}
                    </select>
                  </label>
                )}
                <label className={styles.remaining}>
                  <input type="checkbox" checked={onlyMissing} onChange={event => setOnlyMissing(event.target.checked)} /> {t.remaining}
                </label>
                {filterCount > 0 && <button type="button" onClick={clearFilters}>{t.reset}</button>}
              </div>
            </details>
          </>
        )}
        <a href="#gta6-map-results" className={`${styles.control} ${styles.listLink}`} aria-label={t.showList} title={t.showList}>
          <List size={19} aria-hidden="true" />
        </a>
      </header>

      <div className={styles.board}>
        <div className={styles.viewport} ref={viewport} tabIndex={0} role="region" aria-label={t.map}
          data-zoomed={viewZoom > 1} onPointerDown={startDrag} onPointerMove={moveDrag}
          onLostPointerCapture={() => { drag.current = undefined; }}>
          {mapFailed ? (
            <p className={styles.mapUnavailable}>{t.mapUnavailable}</p>
          ) : width > 0 && height > 0 ? (
            <div className={styles.canvas} style={{ minWidth: width, minHeight: height }}>
              <div className={styles.scene} ref={scene} style={{ width, height }}>
                <Image className={styles.mapImage} src={leonidaMap.src} alt="" draggable={false}
                  width={leonidaMap.width} height={leonidaMap.height} unoptimized onError={() => setMapFailed(true)} />
                {groups.map(({ point, items }) => {
                  const [item] = items;
                  const pinStyle = { left: `${point[0]}%`, top: `${point[1]}%` };
                  if (items.length > 1) {
                    const names = items.length <= 4 ? items.map(location => location.name).join(', ') : item.region;
                    const label = `${t.group} · ${items.length} · ${names}`;
                    const isArea = items.every(location => location.precision === 'sector');
                    return (
                      <button key={item.id} type="button" className={styles.cluster} style={pinStyle}
                        aria-label={label} aria-haspopup="dialog" data-approximate={isArea}
                        onClick={event => { opener.current = event.currentTarget; setOpenGroup({ point, items }); }}>
                        {items.length}
                      </button>
                    );
                  }
                  const Icon = found.includes(item.id) ? Check : categoryIcons[item.category];
                  const label = [item.name, item.precision !== 'pin' && t[item.precision], found.includes(item.id) && t.found].filter(Boolean).join(' · ');
                  return (
                    <a key={item.id} href={`#${markerId(item.id)}`} onClick={event => select(event, item)}
                      className={`${styles.marker} ${styles[item.category]}`}
                      style={pinStyle} data-approximate={item.precision === 'approximate' || item.precision === 'sector'}
                      aria-haspopup="dialog"
                      aria-current={selected?.id === item.id ? 'location' : undefined} title={label} aria-label={label}>
                      <Icon size={17} aria-hidden="true" />
                    </a>
                  );
                })}
              </div>
            </div>
          ) : (
            <Image className={styles.staticMap} src={leonidaMap.src} alt={t.mapCredit}
              width={leonidaMap.width} height={leonidaMap.height} unoptimized onError={() => setMapFailed(true)} />
          )}
        </div>
        {ready && !mapFailed && (
          <div className={styles.zoom}>
            <button type="button" aria-label={t.overview} title={t.overview} aria-pressed={viewZoom === 1} onClick={() => changeZoom(1, overviewCenter)}><Map size={17} /></button>
            <button type="button" aria-label={t.fit} title={t.fit} onClick={() => changeZoom(null, keysCenter)}><RotateCcw size={16} /></button>
            <button type="button" aria-label={t.plus} title={t.plus} disabled={viewZoom >= maximumZoom} onClick={() => changeZoom(Math.min(maximumZoom, viewZoom * 1.5))}><Plus size={18} /></button>
            <button type="button" aria-label={t.minus} title={t.minus} disabled={viewZoom <= 1} onClick={() => changeZoom(Math.max(1, viewZoom / 1.5))}><Minus size={18} /></button>
          </div>
        )}
      </div>

      <dialog ref={drawer} className={styles.drawer} aria-labelledby="gta6-location-title" onClose={closeDrawer}
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        {(selected || openGroup) && (
          <div className={styles.selected}>
            {selected && openGroup && (
              <button type="button" className={styles.groupBack} onClick={clearLocation}>
                <ArrowLeft size={16} aria-hidden="true" /> {t.groupBack}
              </button>
            )}
            <header className={styles.drawerHeader}>
              <div>
                {selected && (
                  <p className={`${styles.place} ${styles[selected.category]}`}>
                    <MapPin size={14} aria-hidden="true" /> {selected.region} · {t.categories[selected.category]}{selected.precision !== 'pin' && ` · ${t[selected.precision]}`}
                  </p>
                )}
                <h2 id="gta6-location-title">{selected?.name ?? `${openGroup?.items.length} ${t.stops.toLowerCase()}`}</h2>
              </div>
              <button ref={closeControl} type="button" className={styles.close} aria-label={t.close} onClick={() => drawer.current?.close()}>
                <X size={20} aria-hidden="true" />
              </button>
            </header>
            {selected ? (
              <>
                {selected.image && (
                  <Image className={styles.preview} src={selected.image.src} alt={selected.image.alt}
                    width={480} height={270} loading="eager" unoptimized />
                )}
                <p className={styles.directions}>{selected.directions}</p>
                <a className={styles.guide} href={selected.href}>{t.guide} <ArrowUpRight size={16} aria-hidden="true" /></a>
                <div className={styles.actions}>
                  <button type="button" aria-pressed={found.includes(selected.id)} onClick={() => toggleFound(selected.id)}>
                    <Check size={17} aria-hidden="true" /> {found.includes(selected.id) ? t.undoFound : t.markFound}
                  </button>
                  <button type="button" onClick={() => copyLocation(selected.id)}>
                    <Link2 size={17} aria-hidden="true" /> {t.copy}
                  </button>
                </div>
                {copyStatus && <p className={styles.status} role="status">{copyStatus}</p>}
              </>
            ) : openGroup && (
              <>
                <ul className={styles.groupList}>
                  {openGroup.items.map(item => {
                    const Icon = found.includes(item.id) ? Check : categoryIcons[item.category];
                    return (
                      <li key={item.id}>
                        <button type="button" className={styles[item.category]} onClick={() => showLocation(item)}>
                          <Icon size={18} aria-hidden="true" />
                          <span><strong>{item.name}</strong><small>{item.region} · {item.collection ?? t.categories[item.category]}{item.precision === 'sector' && ` · ${t.sector}`}</small></span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" disabled={viewZoom >= maximumZoom} onClick={() => {
                  changeZoom(Math.min(maximumZoom, Math.max(keysZoom, viewZoom * 1.7)), openGroup.point);
                  drawer.current?.close();
                }}>
                  <Plus size={17} aria-hidden="true" /> {t.groupZoom}
                </button>
              </>
            )}
          </div>
        )}
      </dialog>

      <div className={styles.belowMap}>
        <p className={styles.scaleNote}>
          <a href={leonidaMap.source}>{t.mapCredit}</a> · {t.mapPrecision}
          <br />
          {t.coordinateCredit} <a href="https://github.com/fbritoferreira/gta6">Open GTA 6 Map</a> (
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>) ·
          {' '}<a href="https://progressbar.gg/gta6/map/">Progress Bar</a>
        </p>

        <div className={styles.adSpace}>
          <span>{t.ad}</span>
          <AdSlot id="gta6-map-after-map" />
        </div>

        <section className={styles.results} aria-labelledby="gta6-map-results">
          <div className={styles.resultsBar}>
            <h2 id="gta6-map-results" tabIndex={-1}>{t.stops} <span>{visible.length}</span></h2>
            <div className={styles.progress}>
              <span aria-live="polite">{found.length} / {locations.length} {t.found.toLowerCase()}</span>
              <progress value={found.length} max={locations.length} aria-label={t.found} />
            </div>
          </div>
          {category === 'cards' && <p className={styles.collectionGuide}><a href={cardCollectionGuide(locale)}>{t.collectionGuide}</a></p>}
          <ul className={styles.list}>
            {visible.map(item => {
              const isFound = found.includes(item.id);
              const Icon = isFound ? Check : categoryIcons[item.category];
              return (
                <li key={item.id} id={markerId(item.id)} className={styles[item.category]}>
                  <a href={ready ? `#${markerId(item.id)}` : item.href} onClick={event => select(event, item, true)}
                    aria-haspopup={ready ? 'dialog' : undefined}
                    aria-current={selected?.id === item.id ? 'location' : undefined}>
                    <Icon size={20} aria-hidden="true" />
                    <span><strong>{item.name}</strong><small>{item.region} · {item.collection ?? t.categories[item.category]}{item.precision === 'unmapped' && ` · ${t.unmapped}`}{isFound && ` · ${t.found}`}</small></span>
                  </a>
                  <p>{item.directions}</p>
                </li>
              );
            })}
          </ul>
          {visible.length === 0 && (
            <div className={styles.empty}>
              <p>{activeCollection !== 'all' && !locations.some(item => item.collection === activeCollection) ? t.noCollection : t.empty}</p>
              <button type="button" onClick={clearFilters}>{t.reset}</button>
            </div>
          )}
        </section>

        <div className={styles.adSpace} hidden={visible.length <= 6}>
          <span>{t.ad}</span>
          <AdSlot id="gta6-map-after-list" />
        </div>
      </div>
    </div>
  );
}

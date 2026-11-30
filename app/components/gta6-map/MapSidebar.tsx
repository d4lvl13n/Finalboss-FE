// The pieces of the map menu. Large screens show them in the panel beside the
// icon rail; phones show them together in a drawer.
import { Check, ChevronDown, EyeOff, Search, X } from 'lucide-react';
import { forwardRef, useState } from 'react';

import { cardCollectionGuide, cardCollections, mapLabels, type CardCollection, type LocalizedMapLocation, type MapCategory } from '@/app/lib/gta6-map';
import { categories, categoryIcons, fill, type Filters } from './shared';
import styles from './gta6-map.module.css';

const collections = Object.keys(cardCollections) as CardCollection[];
const pageSize = 30;

export type MenuProps = {
  locale: keyof typeof mapLabels;
  filters: Filters;
  counts: ReadonlyMap<MapCategory | 'all', number>;
  regions: string[];
  /** Places matching the filters; undefined while they load. */
  results?: LocalizedMapLocation[];
  found: Set<string>;
  total: number;
  showAreas: boolean;
  onChange: (change: Partial<Filters>) => void;
  onToggleCategory: (category: MapCategory) => void;
  onShowAreas: (show: boolean) => void;
  onSelect: (item: LocalizedMapLocation) => void;
  onReset: () => void;
};

export const SearchBox = forwardRef<HTMLInputElement, Pick<MenuProps, 'locale' | 'filters' | 'results' | 'onChange' | 'onSelect'>>(
  function SearchBox({ locale, filters, results, onChange, onSelect }, ref) {
    const t = mapLabels[locale];
    return (
      <form className={styles.searchForm} role="search" onSubmit={event => {
        event.preventDefault();
        if (filters.query.trim() && results?.[0]) onSelect(results[0]);
      }}>
        <label className={styles.search}>
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">{t.search}</span>
          <input ref={ref} type="search" value={filters.query} placeholder={t.searchHint} enterKeyHint="search"
            onChange={event => onChange({ query: event.target.value })} />
        </label>
      </form>
    );
  },
);

export function GuideTag({ locale, filters, onChange }: Pick<MenuProps, 'locale' | 'filters' | 'onChange'>) {
  const t = mapLabels[locale];
  if (!filters.guide) return null;
  return (
    <button type="button" className={styles.guideTag} onClick={() => onChange({ guide: undefined })}>
      <span>{t.guideFilter}</span> <X size={15} aria-hidden="true" />
      <span className="sr-only">{t.removeGuideFilter}</span>
    </button>
  );
}

/** The matching places, once something narrows them down. */
export function PlaceResults({ locale, filters, results, found, onSelect }: Pick<MenuProps, 'locale' | 'filters' | 'results' | 'found' | 'onSelect'>) {
  const t = mapLabels[locale];
  // A new choice starts the list from the top again.
  const choice = `${filters.query}|${filters.categories.join()}|${filters.region}|${filters.collection}|${filters.guide}`;
  const [page, setPage] = useState({ choice, limit: pageSize });
  const limit = page.choice === choice ? page.limit : pageSize;
  const narrowed = Boolean(filters.query.trim()) || filters.categories.length > 0 ||
    filters.region !== 'all' || filters.onlyMissing || Boolean(filters.guide);

  if (!results) return <p className={styles.hint} role="status">{t.loading}</p>;
  if (!narrowed) return <p className={styles.hint}>{t.placesHint}</p>;
  if (!results.length) {
    return (
      <p className={styles.hint} role="status">
        {filters.collection !== 'all' && filters.categories.includes('cards') ? t.noCollection : t.empty}
      </p>
    );
  }
  return (
    <>
      <p className={styles.hint} role="status">{fill(t.placesCount, { count: results.length })}</p>
      <ul className={styles.results}>
        {results.slice(0, limit).map(item => {
          const Icon = found.has(item.id) ? Check : categoryIcons[item.category];
          return (
            <li key={item.id} className={styles[item.category]}>
              <button type="button" onClick={() => onSelect(item)}>
                <Icon size={16} aria-hidden="true" />
                <span><strong>{item.name}</strong><small>{item.region} · {item.collection ?? t.categories[item.category]}</small></span>
              </button>
            </li>
          );
        })}
      </ul>
      {results.length > limit && (
        <button type="button" onClick={() => setPage({ choice, limit: limit + pageSize })}>
          {fill(t.morePlaces, { count: Math.min(pageSize, results.length - limit) })}
        </button>
      )}
    </>
  );
}

/** Area, card collection and the two switches, with a way to clear everything. */
export function FilterFields({ locale, filters, regions, showAreas, onChange, onShowAreas, onReset }: Pick<MenuProps,
  'locale' | 'filters' | 'regions' | 'showAreas' | 'onChange' | 'onShowAreas' | 'onReset'>) {
  const t = mapLabels[locale];
  const narrowed = Boolean(filters.query.trim()) || filters.categories.length > 0 ||
    filters.region !== 'all' || filters.onlyMissing || Boolean(filters.guide);
  return (
    <>
      <label className={styles.field}>
        {t.region}
        <select value={filters.region} onChange={event => onChange({ region: event.target.value })}>
          <option value="all">{t.allRegions}</option>
          {regions.map(area => <option key={area} value={area}>{area}</option>)}
        </select>
      </label>
      {filters.categories.includes('cards') && (
        <>
          <label className={styles.field}>
            {t.collection}
            <select value={filters.collection} onChange={event => onChange({ collection: event.target.value as CardCollection | 'all' })}>
              <option value="all">{t.allCollections}</option>
              {collections.map(name => <option key={name} value={name}>{name} ({cardCollections[name]})</option>)}
            </select>
          </label>
          <a className={styles.menuLink} href={cardCollectionGuide(locale)}>{t.collectionGuide}</a>
        </>
      )}
      <label className={styles.check}>
        <input type="checkbox" checked={filters.onlyMissing} onChange={event => onChange({ onlyMissing: event.target.checked })} /> {t.remaining}
      </label>
      <label className={styles.check}>
        <input type="checkbox" checked={showAreas} onChange={event => onShowAreas(event.target.checked)} /> {t.showAreas}
      </label>
      {(narrowed || !showAreas) && <button type="button" onClick={onReset}>{t.reset}</button>}
    </>
  );
}

export function Legend({ locale, open }: { locale: keyof typeof mapLabels; open?: boolean }) {
  const t = mapLabels[locale];
  return (
    <details className={styles.legend} open={open}>
      <summary>{t.legend} <ChevronDown size={15} aria-hidden="true" /></summary>
      <ul>
        <li><span className={styles.legendExact} aria-hidden="true" />{t.legendExact}</li>
        <li><span className={styles.legendApproximate} aria-hidden="true" />{t.legendApproximate}</li>
        <li><span className={styles.legendArea} aria-hidden="true">?</span>{t.legendArea}</li>
      </ul>
    </details>
  );
}

/** Phones: every filter in one drawer, with names, since nothing can be hovered. */
export const MapDrawer = forwardRef<HTMLInputElement, MenuProps & { onClose: () => void }>(function MapDrawer(props, searchRef) {
  const { locale, filters, counts, results, found, total, onChange, onToggleCategory, onClose } = props;
  const t = mapLabels[locale];
  return (
    <>
      <div className={styles.sidebarHead}>
        <SearchBox ref={searchRef} {...props} />
        <button type="button" className={styles.close} aria-label={t.closeMenu} onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.sidebarScroll}>
        <button type="button" className={styles.progress} aria-pressed={filters.onlyMissing} title={t.foundToggle}
          onClick={() => onChange({ onlyMissing: !filters.onlyMissing })}>
          {filters.onlyMissing ? <EyeOff size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
          <span aria-live="polite">{found.size} / {total} {t.found.toLowerCase()}</span>
          <progress value={found.size} max={total} aria-hidden="true" />
        </button>

        <GuideTag {...props} />

        <h2 className={styles.menuTitle}>{t.categoryHeading}</h2>
        <ul className={styles.categoryList}>
          <li>
            <button type="button" aria-pressed={filters.categories.length === 0} onClick={() => onChange({ categories: [] })}>
              <span>{t.all}</span> <small>{counts.get('all') ?? 0}</small>
            </button>
          </li>
          {categories.map(key => {
            const Icon = categoryIcons[key];
            return (
              <li key={key} className={styles[key]}>
                <button type="button" aria-pressed={filters.categories.includes(key)} onClick={() => onToggleCategory(key)}>
                  <Icon size={16} aria-hidden="true" /> <span>{t.categories[key]}</span> <small>{counts.get(key) ?? 0}</small>
                </button>
              </li>
            );
          })}
        </ul>

        <FilterFields {...props} />
        <h2 className={styles.menuTitle}>{t.places}</h2>
        <PlaceResults {...props} />
        <Legend locale={locale} />
      </div>

      {/* Always in reach: the way back to the map. */}
      <div className={styles.drawerFooter}>
        <button type="button" className={styles.foundButton} onClick={onClose}>
          {fill(t.showResults, { count: results?.length ?? total })}
        </button>
      </div>
    </>
  );
});

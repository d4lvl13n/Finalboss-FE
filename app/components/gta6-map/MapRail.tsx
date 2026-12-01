// Compact vertical icon rail (used when the desktop sidebar is collapsed).
// Tooltips name each icon on hover and keyboard focus.
import { LayoutGrid, PanelLeftOpen, Search, SlidersHorizontal, X } from 'lucide-react';
import { forwardRef } from 'react';

import { mapLabels } from '@/app/lib/gta6-map';
import { FilterFields, GuideTag, Legend, PlaceResults, ProgressBackup, QuickRegions, SearchBox, type MenuProps } from './MapSidebar';
import { categories, categoryIcons } from './shared';
import styles from './gta6-map.module.css';

export type PanelName = 'search' | 'filters';

type RailProps = Pick<MenuProps, 'locale' | 'filters' | 'counts' | 'showAreas' | 'onChange' | 'onToggleCategory'> & {
  panel?: PanelName;
  onTogglePanel: (panel: PanelName) => void;
  onExpandSidebar: () => void;
  className?: string;
};

export default function MapRail({ locale, filters, counts, showAreas, panel, onChange, onToggleCategory, onTogglePanel, onExpandSidebar, className }: RailProps) {
  const t = mapLabels[locale];
  const named = (name: string) => ({ 'aria-label': name, 'data-tip': name });
  const searching = Boolean(filters.query.trim() || filters.guide);
  const filtering = filters.region !== 'all' || filters.onlyMissing || !showAreas ||
    (filters.collection !== 'all' && filters.categories.includes('cards'));

  return (
    <div className={`${styles.iconRail} ${className ?? ''}`} role="toolbar" aria-orientation="vertical" aria-label={t.menu}>
      <button type="button" className={styles.tip} {...named(t.expandSidebar)} onClick={onExpandSidebar}>
        <PanelLeftOpen size={19} aria-hidden="true" />
      </button>
      <button type="button" className={styles.tip} {...named(t.searchPanel)} aria-expanded={panel === 'search'}
        data-active={searching} onClick={() => onTogglePanel('search')}>
        <Search size={19} aria-hidden="true" />
      </button>
      <span className={styles.railRule} aria-hidden="true" />
      <button type="button" className={styles.tip} {...named(`${t.all} · ${counts.get('all') ?? 0}`)}
        aria-pressed={filters.categories.length === 0} onClick={() => onChange({ categories: [] })}>
        <LayoutGrid size={19} aria-hidden="true" />
      </button>
      {categories.map(key => {
        const Icon = categoryIcons[key];
        return (
          <button key={key} type="button" className={`${styles.tip} ${styles[key]}`}
            {...named(`${t.categories[key]} · ${counts.get(key) ?? 0}`)}
            aria-pressed={filters.categories.includes(key)} onClick={() => onToggleCategory(key)}>
            <Icon size={19} aria-hidden="true" />
          </button>
        );
      })}
      <span className={styles.railRule} aria-hidden="true" />
      <button type="button" className={styles.tip} {...named(t.filters)} aria-expanded={panel === 'filters'}
        data-active={filtering} onClick={() => onTogglePanel('filters')}>
        <SlidersHorizontal size={19} aria-hidden="true" />
      </button>
    </div>
  );
}

/** The panel that slides out beside the collapsed rail. */
export const MapPanel = forwardRef<HTMLInputElement, MenuProps & { panel: PanelName; onClose: () => void }>(
  function MapPanel(props, searchRef) {
    const { locale, panel, onClose } = props;
    const t = mapLabels[locale];
    return (
      <>
        <div className={styles.sidebarHead}>
          {panel === 'search' ? <SearchBox ref={searchRef} {...props} /> : <h2 className={styles.panelTitle}>{t.filters}</h2>}
          <button type="button" className={styles.close} aria-label={t.closePanel} onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.sidebarScroll}>
          {panel === 'search' ? (
            <>
              <GuideTag {...props} />
              <PlaceResults {...props} />
            </>
          ) : (
            <>
              <QuickRegions {...props} />
              <FilterFields {...props} />
              <ProgressBackup {...props} />
              <Legend locale={locale} open />
            </>
          )}
        </div>
      </>
    );
  },
);

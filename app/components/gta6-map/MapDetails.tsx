import Image from 'next/image';
import { ArrowLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Link2, MapPin, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { mapLabels, type LocalizedMapLocation } from '@/app/lib/gta6-map';
import { fill } from './shared';
import styles from './gta6-map.module.css';

export type DetailsProps = {
  locale: keyof typeof mapLabels;
  item: LocalizedMapLocation;
  found: boolean;
  /** Position within a search area, e.g. 3 of 12. */
  areaStep?: { index: number; count: number };
  status: string;
  /** Absent when the filters leave nowhere to go. */
  onPrevious?: () => void;
  onNext?: () => void;
  onToggleFound: () => void;
  onCopy: () => void;
  onClose: () => void;
};

/**
 * One place, shown in the panel beside the icon rail on large screens and as a
 * bottom sheet on phones. Neither blocks the map. The buttons stay near the top
 * so a sticky ad at the bottom of the screen cannot cover them.
 */
export default function MapDetails({
  variant, backLabel, locale, item, found, areaStep, status, onPrevious, onNext, onToggleFound, onCopy, onClose,
}: DetailsProps & { variant: 'panel' | 'sheet'; backLabel?: string }) {
  const t = mapLabels[locale];
  const heading = useRef<HTMLHeadingElement>(null);
  // Once, when the details open: keyboard and screen-reader users start here.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  return (
    <aside className={`${variant === 'sheet' ? styles.sheet : styles.panel} ${styles[item.category]}`} aria-labelledby="gta6-location-title">
      {backLabel && (
        <button type="button" className={styles.backButton} onClick={onClose}>
          <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
        </button>
      )}
      <header className={styles.detailsHeader}>
        <div>
          <p className={styles.place}>
            <MapPin size={14} aria-hidden="true" /> {item.region} · {item.collection ?? t.categories[item.category]}
          </p>
          <h2 ref={heading} id="gta6-location-title" tabIndex={-1}>{item.name}</h2>
        </div>
        <button type="button" className={styles.close} aria-label={t.close} onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>

      <div className={styles.stepper}>
        <button type="button" aria-label={t.previousLocation} disabled={!onPrevious} onClick={onPrevious}>
          <ChevronLeft size={18} aria-hidden="true" /> <span className={styles.stepLabel}>{t.previous}</span>
        </button>
        <button type="button" className={styles.foundButton} aria-pressed={found} title={found ? t.undoFound : t.markFound} onClick={onToggleFound}>
          <Check size={17} aria-hidden="true" /> {t.foundShort}
        </button>
        <button type="button" aria-label={t.nextLocation} disabled={!onNext} onClick={onNext}>
          <span className={styles.stepLabel}>{t.next}</span> <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>

      {/* The key puts a new place back at the top of the scroll area. */}
      <div className={styles.detailsBody} key={item.id}>
        {item.precision === 'sector' ? (
          <p className={styles.areaNote}>
            {areaStep && <strong>{fill(t.areaProgress, { ...areaStep, region: item.region })}. </strong>}
            {t.areaNote}
          </p>
        ) : item.precision !== 'pin' && <p className={styles.precision}>{t[item.precision]}</p>}
        <p className={styles.directions}>{item.directions}</p>
        {item.image && (
          <a href={item.image.src} target="_blank" rel="noopener" title={t.picture}>
            <Image className={styles.preview} src={item.image.src} alt={item.image.alt}
              width={480} height={270} loading="eager" unoptimized />
          </a>
        )}
        <div className={styles.links}>
          <a className={styles.guide} href={item.href}>{t.guide} <ArrowUpRight size={16} aria-hidden="true" /></a>
          <button type="button" onClick={onCopy}><Link2 size={16} aria-hidden="true" /> {t.copy}</button>
        </div>
        {status && <p className={styles.status} role="status">{status}</p>}
      </div>
    </aside>
  );
}

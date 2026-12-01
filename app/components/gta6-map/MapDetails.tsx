import Image from 'next/image';
import { ArrowLeft, ArrowUpRight, Check, ChevronLeft, ChevronRight, Flag, Link2, MapPin, Maximize2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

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
  const closeLightboxRef = useRef<HTMLButtonElement>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Once, when the details open: keyboard and screen-reader users start here.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  // Close the lightbox whenever the selected location changes.
  useEffect(() => setLightboxOpen(false), [item.id]);

  // Capture Escape so closing the lightbox does not also dismiss the details panel.
  useEffect(() => {
    if (!lightboxOpen) return;
    closeLightboxRef.current?.focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setLightboxOpen(false);
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [lightboxOpen]);

  const imprecise = item.precision === 'approximate' || item.precision === 'sector';
  const reportHref = `/contact?topic=gta6-map&place=${encodeURIComponent(item.id)}`;

  return (
    <>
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
            <button type="button" className={styles.previewButton} aria-label={t.picture} title={t.zoomPicture}
              onClick={() => setLightboxOpen(true)}>
              <Image className={styles.preview} src={item.image.src} alt={item.image.alt}
                width={480} height={270} loading="eager" unoptimized />
              <span className={styles.previewZoom} aria-hidden="true"><Maximize2 size={14} /></span>
            </button>
          )}
          <div className={styles.links}>
            <a className={styles.guide} href={item.href}>{t.guide} <ArrowUpRight size={16} aria-hidden="true" /></a>
            <button type="button" onClick={onCopy}><Link2 size={16} aria-hidden="true" /> {t.copy}</button>
          </div>
          {imprecise && (
            <a className={styles.reportLink} href={reportHref}>
              <Flag size={13} aria-hidden="true" /> {t.reportSpot}
            </a>
          )}
          {status && <p className={styles.status} role="status">{status}</p>}
        </div>
      </aside>

      {lightboxOpen && item.image && typeof document !== 'undefined' && createPortal(
        <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={item.name}
          onClick={event => { if (event.target === event.currentTarget) setLightboxOpen(false); }}>
          <div className={styles.lightboxCard}>
            <div className={styles.lightboxBar}>
              <span>{item.name} · {item.region}</span>
              <button ref={closeLightboxRef} type="button" className={styles.lightboxClose} aria-label={t.closePicture}
                onClick={() => setLightboxOpen(false)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <Image className={styles.lightboxImage} src={item.image.src} alt={item.image.alt}
              width={1280} height={720} unoptimized />
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

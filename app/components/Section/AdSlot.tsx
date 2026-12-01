'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ResponsiveAd, VerticalAd } from '../AdSense/AdBanner';
import { SHOW_MANUAL_ADS } from '../../lib/adsConfig';
import { scheduleJourneySlots } from '../../lib/totk-builds/journey';
import { t } from '../../lib/i18n';

export interface AdSlotProps {
  id: string;
  format?: 'feed' | 'rail';
  /**
   * Mediavine Journey target slot type:
   * - `'content'` (default): in-feed, below-article, hub and secondary rail slots
   *   (Journey numbers them content_N_btf automatically with no ID collisions).
   * - `'sidebar'`: dedicated native `#sidebar_wrapper` auction slot — use at most
   *   ONCE per page for the sticky desktop rail slot so it unlocks 300x600 / 300x250
   *   sidebar demand without colliding with in-content units.
   */
  slot?: 'content' | 'sidebar';
  /**
   * Minimum viewport width (px) required before activating a desktop `rail` slot.
   * Prevents mobile/tablet browsers from loading hidden 0%-viewability rail units
   * that would drag down domain-wide CPM. Defaults to 1100 for rails.
   */
  minWidth?: number;
  /** Optional explicit Journey hint sizes (e.g. "d300x600,d300x250"). */
  sizes?: string;
  className?: string;
}

/**
 * A named place where an ad may go across articles, homepage, sections and hubs.
 *
 * - Mediavine Journey (production default): activates the `.mv_slot_target` /
 *   `.mv_slot_target_desktop` marker AFTER hydration so third-party DOM injection
 *   never causes React hydration mismatches, gates desktop rails by viewport width,
 *   keys the slot wrapper by `pathname` so Next.js SPA transitions between sibling
 *   routes (e.g. article -> article) mount a fresh marker instead of keeping stale
 *   Journey DOM, and calls `scheduleJourneySlots()` on mount and route change.
 * - Manual AdSense mode (`NEXT_PUBLIC_SHOW_MANUAL_ADS=true`): renders a manual unit.
 *
 * Unfilled/blocked slots take zero vertical space via `.fb-ad-slot` CSS in `site.css`.
 */
export default function AdSlot({
  id,
  format = 'feed',
  slot = 'content',
  minWidth = 1100,
  sizes,
  className,
}: AdSlotProps) {
  const pathname = usePathname() || '';
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (SHOW_MANUAL_ADS) return;
    if (format === 'rail' && !window.matchMedia(`(min-width: ${minWidth}px)`).matches) {
      return;
    }
    setActive(true);
  }, [format, minWidth]);

  useEffect(() => {
    if (active) scheduleJourneySlots();
  }, [active, pathname]);

  const wrapperClass = [`fb-ad-slot`, `fb-ad-${format}`, className].filter(Boolean).join(' ');
  const resolvedSizes = sizes ?? (format === 'rail' ? 'd300x600,d300x250' : undefined);

  return (
    <div key={pathname} className={wrapperClass} data-fb-ad={id}>
      {SHOW_MANUAL_ADS ? (
        <>
          <div className="ad-label">{t('article.adLabel')}</div>
          {format === 'rail' ? <VerticalAd adSlot="1258229391" /> : <ResponsiveAd adSlot="5844341661" />}
        </>
      ) : (
        <div
          className={active ? (format === 'rail' ? 'mv_slot_target_desktop' : 'mv_slot_target') : undefined}
          data-slot={slot}
          data-hint-slot-sizes={resolvedSizes}
          suppressHydrationWarning
        />
      )}
    </div>
  );
}

/** An in-feed ad after every N rows: frequent enough to earn, far enough apart to read. */
export const ROWS_PER_AD = 6;

'use client';

import { useEffect, useState } from 'react';

import AdSlot from '@/app/components/Section/AdSlot';
import { SHOW_MANUAL_ADS } from '@/app/lib/adsConfig';
import { scheduleJourneySlots } from '@/app/lib/totk-builds/journey';
import styles from './gta6-map.module.css';

/** Matches .rail and .leftRail breakpoints in gta6-map.module.css. */
const rightRailQuery = '(min-width: 1340px)';
const leftRailQuery = '(min-width: 2040px)';
const leftRailWideQuery = '(min-width: 2260px)';

export type MapAdVariant = 'content' | 'leaderboard' | 'rail' | 'leftRail';

/**
 * A place where the ad network (Journey) may put an advert. The marker is
 * switched on after the page is interactive and gated by viewport width so
 * phones and narrow screens never load desktop/ultrawide rail slots.
 */
export default function MapAd({
  id,
  label,
  rail = false,
  variant,
}: {
  id: string;
  label: string;
  rail?: boolean;
  variant?: MapAdVariant;
}) {
  const kind: MapAdVariant = variant ?? (rail ? 'rail' : 'content');
  const isRail = kind === 'rail' || kind === 'leftRail';
  const [active, setActive] = useState(false);
  const [leftWide, setLeftWide] = useState(false);

  useEffect(() => {
    if (kind === 'rail' && !window.matchMedia(rightRailQuery).matches) return;
    if (kind === 'leftRail') {
      if (!window.matchMedia(leftRailQuery).matches) return;
      setLeftWide(window.matchMedia(leftRailWideQuery).matches);
    }
    setActive(true);
  }, [kind]);

  useEffect(() => {
    if (active) scheduleJourneySlots();
  }, [active]);

  if (SHOW_MANUAL_ADS) return <AdSlot id={id} format={isRail ? 'rail' : 'feed'} />;

  const slotSizes =
    kind === 'rail' ? 'd300x600,d300x250'
      : kind === 'leftRail' ? (leftWide ? 'd300x600,d160x600' : 'd160x600')
        : kind === 'leaderboard' ? 'd970x90,d728x90,m320x100,m300x250'
          : undefined;

  const className =
    isRail ? styles.railAd
      : kind === 'leaderboard' ? styles.leaderboardAd
        : styles.contentAd;

  return (
    <div className={className} data-fb-ad={id}>
      <span>{label}</span>
      <div
        className={active ? (isRail ? 'mv_slot_target_desktop' : 'mv_slot_target') : undefined}
        data-slot="content"
        data-hint-slot-sizes={slotSizes}
        suppressHydrationWarning
      />
    </div>
  );
}

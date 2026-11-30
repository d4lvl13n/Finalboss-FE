'use client';

import { useEffect, useState } from 'react';

import AdSlot from '@/app/components/Section/AdSlot';
import { SHOW_MANUAL_ADS } from '@/app/lib/adsConfig';
import { scheduleJourneySlots } from '@/app/lib/totk-builds/journey';
import styles from './gta6-map.module.css';

/** The side column only exists from this width (see .rail in the stylesheet). */
const railQuery = '(min-width: 1440px)';

/**
 * A place where the ad network (Journey) may put an advert. As in the build
 * catalogue, the marker is switched on after the page is interactive and the
 * network is asked to look again. The side column asks for desktop sizes only,
 * so phones never load an advert they cannot show.
 */
export default function MapAd({ id, label, rail = false }: { id: string; label: string; rail?: boolean }) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (rail && !window.matchMedia(railQuery).matches) return;
    setActive(true);
  }, [rail]);

  useEffect(() => {
    if (active) scheduleJourneySlots();
  }, [active]);

  if (SHOW_MANUAL_ADS) return <AdSlot id={id} format={rail ? 'rail' : 'feed'} />;
  return (
    <div className={rail ? styles.railAd : styles.contentAd} data-fb-ad={id}>
      <span>{label}</span>
      <div className={active ? (rail ? 'mv_slot_target_desktop' : 'mv_slot_target') : undefined}
        data-slot="content" data-hint-slot-sizes={rail ? 'd300x600,d300x250' : undefined} suppressHydrationWarning />
    </div>
  );
}

import Link from 'next/link';
import { Map as MapIcon } from 'lucide-react';

import { mapLabels } from '@/app/lib/gta6-map';
import { mapPageCategories, mapPath } from '@/app/lib/gta6-map-paths';
import { categoryIcons } from './shared';
import styles from './callout.module.css';

/** The GTA 6 hub's way into the map and its category maps. */
export default function Gta6MapHubLink({ locale }: { locale: 'en' | 'fr' }) {
  const t = mapLabels[locale];
  return (
    <nav className={styles.hub} aria-label={t.title}>
      <Link href={mapPath(locale)} prefetch={false}>
        <MapIcon size={19} aria-hidden="true" /> {t.title}
      </Link>
      {mapPageCategories.map(category => {
        const Icon = categoryIcons[category];
        return (
          <Link key={category} href={mapPath(locale, category)} prefetch={false}>
            <Icon size={17} aria-hidden="true" /> {t.categories[category]}
          </Link>
        );
      })}
    </nav>
  );
}

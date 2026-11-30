import Link from 'next/link';
import { ArrowRight, Map as MapIcon } from 'lucide-react';

import { mapPath } from '@/app/lib/gta6-map-paths';
import { guideMapHref, mapCopy, mapGuides } from '@/app/lib/gta6-map-seo';
import siteConfig from '@/app/lib/siteConfig';
import styles from './callout.module.css';

const gta6Tags = new Set(['gta-6', 'grand-theft-auto-vi']);
const gta6Slug = /^(gta-?6|gta-vi-|grand-theft-auto-vi-)/;

/**
 * Link from an article to the interactive map: to its own places when the map
 * uses that guide, otherwise to the map for any other GTA 6 article.
 */
export default function Gta6MapCallout({ slug, gameSlug }: { slug?: string; gameSlug?: string }) {
  if (!slug) return null;
  const locale = siteConfig.locale;
  const copy = mapCopy[locale];
  const guide = mapGuides(locale).find(item => item.slug === slug);
  if (!guide && !gta6Slug.test(slug) && !(gameSlug && gta6Tags.has(gameSlug))) return null;
  return (
    <Link prefetch={false} className={`${styles.callout} not-prose`} href={guide ? guideMapHref(locale, guide) : mapPath(locale)}>
      <MapIcon size={20} aria-hidden="true" />
      <span>{guide ? copy.callout(guide.count) : copy.calloutGeneric}</span>
      <ArrowRight size={18} aria-hidden="true" />
    </Link>
  );
}

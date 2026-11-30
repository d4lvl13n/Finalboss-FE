import type { Metadata } from 'next';

import { getMapLocations } from './gta6-map';
import { mapAlternates, mapPath, type MapPageCategory } from './gta6-map-paths';
import { mapCopy, mapStats } from './gta6-map-seo';
import { absoluteUrl, buildPageMetadata } from './seo';
import siteConfig from './siteConfig';

/** Title, description, preview image and the other-language address of a map page. */
export function mapMetadata(category?: MapPageCategory): Metadata {
  const locale = siteConfig.locale;
  const copy = mapCopy[locale];
  const stats = mapStats(getMapLocations(locale));
  const page = category ? copy.categoryPage(category, stats) : copy.page(stats);
  const path = mapPath(locale, category);
  return {
    ...buildPageMetadata({
      title: page.title, description: page.description, path,
      image: '/gta-6-map/og.jpg', imageWidth: 1200, imageHeight: 630,
    }),
    alternates: { canonical: absoluteUrl(path), languages: mapAlternates(category) },
  };
}

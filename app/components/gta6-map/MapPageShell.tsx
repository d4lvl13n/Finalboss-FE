import Link from 'next/link';

import Footer from '@/app/components/Footer';
import Header from '@/app/components/Header';
import { getMapLocations, mapLabels } from '@/app/lib/gta6-map';
import { gta6MapUpdated, mapPageCategories, mapPath, type MapPageCategory } from '@/app/lib/gta6-map-paths';
import { mapCopy, mapStats } from '@/app/lib/gta6-map-seo';
import { breadcrumbJsonLd, faqJsonLd, graph, itemListJsonLd } from '@/app/lib/jsonld';
import { absoluteUrl } from '@/app/lib/seo';
import siteConfig, { intlLocale } from '@/app/lib/siteConfig';
import MapAd from './MapAd';
import MapApp from './MapApp';
import MapContent from './MapContent';
import { categories } from './shared';
import styles from './gta6-map.module.css';

export const mapImage = '/gta-6-map/og.jpg';

/** The layout shared by the full map and the category maps. */
export default function MapPageShell({ category }: { category?: MapPageCategory }) {
  const locale = siteConfig.locale;
  const t = mapLabels[locale];
  const copy = mapCopy[locale];
  const locations = getMapLocations(locale);
  const stats = mapStats(locations);
  const page = category ? copy.categoryPage(category, stats) : copy.page(stats);
  const path = mapPath(locale, category);
  const updated = new Intl.DateTimeFormat(intlLocale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(gta6MapUpdated));

  const crumbs = [
    { name: copy.home, path: '/' },
    { name: copy.hub, path: '/game/gta-6' },
    { name: copy.map, path: mapPath(locale) },
    ...(category ? [{ name: page.crumb, path }] : []),
  ];
  const questions = category ? copy.categoryFaq(category, stats, t.categories[category]) : copy.faq(stats);
  const structured = graph([
    breadcrumbJsonLd(crumbs),
    {
      '@type': 'CollectionPage',
      '@id': absoluteUrl(path),
      url: absoluteUrl(path),
      name: page.title,
      description: page.description,
      inLanguage: locale,
      dateModified: gta6MapUpdated,
      isPartOf: { '@type': 'WebSite', name: siteConfig.name, url: siteConfig.url },
      about: { '@type': 'VideoGame', name: 'Grand Theft Auto VI', url: absoluteUrl('/game/gta-6') },
      primaryImageOfPage: { '@type': 'ImageObject', url: absoluteUrl(mapImage), width: 1200, height: 630 },
    },
    ...(category ? [] : [itemListJsonLd({
      name: copy.otherMaps,
      items: mapPageCategories.map(key => ({ name: copy.categoryPage(key, stats).heading, path: mapPath(locale, key) })),
    })]),
    faqJsonLd(questions),
  ]);

  return (
    <>
      <Header />
      <main id="top" className={`${styles.page} fb-wide-page`}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, '\\u003c') }} />
        <div id="mediavine-settings" data-blocklist-universal-player-desktop="1" data-blocklist-universal-player-mobile="1" />
        {/* Without JavaScript the map is a still picture and the list carries the content. */}
        <noscript dangerouslySetInnerHTML={{ __html: `<style>.${styles.scripted}{display:none!important}.${styles.app}{grid-template-columns:1fr!important}.${styles.stage}{grid-column:1!important}</style>` }} />
        <div className={styles.shell}>
          <aside className={styles.leftRail} aria-label={t.ad}>
            <MapAd variant="leftRail" id="gta6-map-left-rail-1" label={t.ad} />
            <div className={styles.railStickyTrack}>
              <div className={styles.railSticky}>
                <MapAd variant="leftRail" id="gta6-map-left-rail-2" label={t.ad} />
              </div>
            </div>
          </aside>
          <div className={styles.column}>
            <nav className={styles.crumbs} aria-label={copy.breadcrumb}>
              <ol>
                {crumbs.map((crumb, index) => (
                  <li key={crumb.path}>
                    {index === crumbs.length - 1
                      ? <span aria-current="page">{crumb.name}</span>
                      : <Link prefetch={false} href={crumb.path}>{crumb.name}</Link>}
                  </li>
                ))}
              </ol>
            </nav>
            <header className={styles.heading}>
              <div className={styles.headingTop}>
                <h1>{page.heading}</h1>
                <time className={styles.updatedBadge} dateTime={gta6MapUpdated}>{copy.updated(updated)}</time>
              </div>
              <p>{page.intro}</p>
            </header>
            <MapApp locale={locale} total={stats.total} regions={stats.regions} initialCategory={category}
              categoryCounts={Object.fromEntries(categories.map(key => [key, stats.byCategory[key].total])) as Record<typeof categories[number], number>} />
            <MapAd variant="leaderboard" id="gta6-map-below-map" label={t.ad} />
            <MapContent locale={locale} category={category} locations={locations} stats={stats} />
          </div>
          <aside className={styles.rail} aria-label={t.ad}>
            <MapAd variant="rail" id="gta6-map-rail-1" label={t.ad} />
            <MapAd variant="rail" id="gta6-map-rail-2" label={t.ad} />
            <div className={styles.railStickyTrack}>
              <div className={styles.railSticky}>
                <MapAd variant="rail" id="gta6-map-rail-3" label={t.ad} />
              </div>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}

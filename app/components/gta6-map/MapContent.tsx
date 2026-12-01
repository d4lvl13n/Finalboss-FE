import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

import { leonidaMap, mapLabels, type LocalizedMapLocation, type MapCategory } from '@/app/lib/gta6-map';
import { isPageCategory, mapPageCategories, mapPath, type MapPageCategory } from '@/app/lib/gta6-map-paths';
import { collectionRows, guideSlug, mapCopy, mapGuides, type MapStats } from '@/app/lib/gta6-map-seo';
import MapAd from './MapAd';
import { categories, categoryIcons, markerId } from './shared';
import styles from './gta6-map.module.css';

type Locale = 'en' | 'fr';

/**
 * The text under the map: server-rendered, readable without JavaScript, and what
 * search engines index. Directions appear once on the whole site: on a category's
 * own page when it has one, otherwise on the main map page. Hundreds of rows:
 * their dots and arrows are drawn by the stylesheet to keep the page light.
 */
function Places({ locale, items, onCategoryPage }: { locale: Locale; items: LocalizedMapLocation[]; onCategoryPage: boolean }) {
  const t = mapLabels[locale];
  const copy = mapCopy[locale];
  const areas = new Map<string, LocalizedMapLocation[]>();
  for (const item of [...items].sort((a, b) => a.region.localeCompare(b.region))) {
    const group = areas.get(item.region);
    if (group) group.push(item);
    else areas.set(item.region, [item]);
  }

  return (
    <div className={styles.groups}>
      {Array.from(areas, ([region, places]) => (
        // The browser may open a group itself, to reach a linked place.
        <details key={region} className={styles.group} suppressHydrationWarning>
          <summary>
            <h3>{region}</h3>
            <span>{places.length}</span>
          </summary>
          <ul className={styles.list}>
            {places.map(item => {
              const elsewhere = !onCategoryPage && isPageCategory(item.category);
              return (
                <li key={item.id} id={markerId(item.id)} className={styles[item.category]}>
                  <a href={`#${markerId(item.id)}`}>
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {item.collection ?? t.categories[item.category]}
                        {item.precision === 'sector' && ` · ${t.sector}`}
                        {item.precision === 'unmapped' && ` · ${t.unmapped}`}
                      </small>
                    </span>
                  </a>
                  {elsewhere ? (
                    <Link className={styles.moreLink} prefetch={false} href={`${mapPath(locale, item.category)}#${markerId(item.id)}`}>
                      {copy.directionsOn(t.categories[item.category])}
                    </Link>
                  ) : (
                    <>
                      <p>{item.directions}</p>
                      {item.image && (
                        <Image className={styles.thumb} src={item.image.src} alt={`${item.name}, ${region}: ${item.image.alt}`}
                          width={480} height={270} loading="lazy" unoptimized />
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </div>
  );
}

function Questions({ title, items }: { title: string; items: { question: string; answer: string }[] }) {
  return (
    <section aria-labelledby="gta6-map-faq">
      <h2 id="gta6-map-faq">{title}</h2>
      <div className={styles.faq}>
        {items.map(item => (
          <div key={item.question}>
            <h3>{item.question}</h3>
            <p>{item.answer}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Credits({ locale }: { locale: Locale }) {
  const t = mapLabels[locale];
  return (
    <p className={styles.credits}>
      <a href={leonidaMap.source}>{t.mapCredit}</a> · {t.mapPrecision}
      <br />
      {t.coordinateCredit} <a href="https://github.com/fbritoferreira/gta6">Open GTA 6 Map</a> (
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>) ·
      {' '}<a href="https://progressbar.gg/gta6/map/">Progress Bar</a>
    </p>
  );
}

function CategoryContent({ locale, category, locations, stats }: { locale: Locale; category: MapPageCategory; locations: LocalizedMapLocation[]; stats: MapStats }) {
  const t = mapLabels[locale];
  const copy = mapCopy[locale];
  const page = copy.categoryPage(category, stats);
  const items = locations.filter(item => item.category === category);
  const guides = mapGuides(locale).filter(guide => guide.category === category);

  return (
    <>
      <section className={styles.guideBox} aria-label={copy.fullGuide}>
        <p>{copy.categoryText[category]}</p>
        {guides.map(guide => (
          <Link key={guide.slug} prefetch={false} href={`/${guide.slug}`}>
            {copy.fullGuide} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        ))}
      </section>

      <MapAd id="gta6-map-content-1" label={t.ad} />

      {category === 'cards' && (
        <section aria-labelledby="gta6-map-collections">
          <h2 id="gta6-map-collections">{copy.collectionsTitle}</h2>
          <div className={styles.tableWrap}>
            <table>
              <thead><tr><th scope="col">{copy.collection}</th><th scope="col">{copy.setSize}</th><th scope="col">{copy.listed}</th></tr></thead>
              <tbody>
                {collectionRows(locations).map(row => (
                  <tr key={row.name}><th scope="row">{row.name}</th><td>{row.size}</td><td>{row.listed}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-labelledby="gta6-map-results">
        <h2 id="gta6-map-results">{copy.listTitle(page.heading)}</h2>
        <Places locale={locale} items={items} onCategoryPage />
      </section>

      <MapAd id="gta6-map-content-2" label={t.ad} />

      <nav aria-labelledby="gta6-map-more">
        <h2 id="gta6-map-more">{copy.otherMaps}</h2>
        <ul className={styles.linkList}>
          <li><Link prefetch={false} href={mapPath(locale)}>{copy.fullMap}</Link></li>
          {mapPageCategories.filter(other => other !== category).map(other => (
            <li key={other}><Link prefetch={false} href={mapPath(locale, other)}>{copy.categoryPage(other, stats).heading}</Link></li>
          ))}
        </ul>
      </nav>

      <Questions title={copy.faqTitle} items={copy.categoryFaq(category, stats, t.categories[category])} />
      <MapAd id="gta6-map-content-3" label={t.ad} />
    </>
  );
}

function OverviewContent({ locale, locations, stats }: { locale: Locale; locations: LocalizedMapLocation[]; stats: MapStats }) {
  const t = mapLabels[locale];
  const copy = mapCopy[locale];
  const guides = mapGuides(locale);

  return (
    <>
      <section aria-labelledby="gta6-map-how">
        <h2 id="gta6-map-how">{copy.howTitle}</h2>
        <ul className={styles.how}>{copy.how.map(step => <li key={step}>{step}</li>)}</ul>
      </section>

      <MapAd id="gta6-map-content-1" label={t.ad} />

      <section aria-labelledby="gta6-map-categories">
        <h2 id="gta6-map-categories">{copy.categoriesTitle}</h2>
        <ul className={styles.cardGrid}>
          {categories.map((category: MapCategory) => {
            const Icon = categoryIcons[category];
            const count = stats.byCategory[category];
            return (
              <li key={category} className={styles[category]}>
                <h3><Icon size={18} aria-hidden="true" /> {t.categories[category]}</h3>
                <p>{copy.categoryText[category]}</p>
                <small>{copy.counted(count.total, count.pinned)}</small>
                <div>
                  {isPageCategory(category) && (
                    <Link prefetch={false} href={mapPath(locale, category)}>{copy.openCategory(t.categories[category])}</Link>
                  )}
                  <a href={`#show-${category}`}>{copy.showOnMap}</a>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <MapAd id="gta6-map-content-2" label={t.ad} />

      <section aria-labelledby="gta6-map-results">
        <h2 id="gta6-map-results">{copy.areasTitle}</h2>
        <Places locale={locale} items={locations} onCategoryPage={false} />
      </section>

      <MapAd id="gta6-map-content-4" label={t.ad} />

      <Questions title={copy.faqTitle} items={copy.faq(stats)} />

      <MapAd id="gta6-map-content-3" label={t.ad} />

      <nav aria-labelledby="gta6-map-guides">
        <h2 id="gta6-map-guides">{copy.guidesTitle}</h2>
        <ul className={styles.linkList}>
          {guides.map(guide => {
            // Named after what the map shows from it: one place, or its categories.
            const places = locations.filter(item => guideSlug(item.href) === guide.slug);
            const subject = places.length === 1
              ? places[0].name
              : Array.from(new Set(places.map(item => t.categories[item.category]))).join(', ');
            return <li key={guide.slug}><Link prefetch={false} href={`/${guide.slug}`}>{copy.guideLink(subject, places.length)}</Link></li>;
          })}
        </ul>
      </nav>
    </>
  );
}

export default function MapContent({ locale, category, locations, stats }: {
  locale: Locale; category?: MapPageCategory; locations: LocalizedMapLocation[]; stats: MapStats;
}) {
  return (
    <div className={styles.content}>
      {category
        ? <CategoryContent locale={locale} category={category} locations={locations} stats={stats} />
        : <OverviewContent locale={locale} locations={locations} stats={stats} />}
      <Credits locale={locale} />
    </div>
  );
}

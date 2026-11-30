import { Fragment, cache } from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import Header from '../Header';
import Footer from '../Footer';
import PageHero from '../PageHero';
import PostRow from './PostRow';
import AdSlot, { ROWS_PER_AD } from './AdSlot';
import Pager from './Pager';
import SectionStructuredData from './SectionStructuredData';
import { t } from '../../lib/i18n';
import { buildPageMetadata } from '../../lib/seo';
import siteConfig from '../../lib/siteConfig';
import {
  ARTICLE_PAGE_SIZE,
  fetchGuideGameCategory,
  fetchPaginatedArticles,
  fetchSectionCategory,
  parsePageParam,
  totalPagesFor,
} from '../../lib/pagination';
import { gameNameFromCategory, pagePath, sectionInfo, type SectionKey } from '../../lib/sections';

/**
 * Page 2, 3, ... of a section ("/reviews/page/2") or of one game's guides
 * ("/guides/elden-ring-guide/page/2").
 *
 * Plain server-rendered HTML with real links, so a crawler can walk the whole
 * archive without running JavaScript. Page 1 is the section itself and
 * redirects there; a page that does not exist is a 404.
 */
export interface ArchiveTarget {
  section: SectionKey;
  /** The [page] segment of the address, exactly as requested */
  rawPage: string;
  /** Set for /guides/[slug]/page/[page] */
  gameSlug?: string;
}

const loadArchive = cache(async (section: SectionKey, rawPage: string, gameSlug?: string) => {
  const page = parsePageParam(rawPage);
  if (!page) notFound();

  const info = sectionInfo(section);
  let basePath: string = info.path;
  let title = info.title;
  let heading = info.label;
  const crumbs = [{ name: info.label, path: info.path }];
  let categoryId: number | undefined;

  if (gameSlug) {
    // Same rule as /guides/[slug]: only the per-game categories under Guides.
    const game = await fetchGuideGameCategory(gameSlug);
    if (!game) notFound();
    const gameName = gameNameFromCategory(game.name);
    basePath = `${info.path}/${gameSlug}`;
    title = t('seoSections.guideGameTitle', { game: gameName });
    heading = `${info.label}: ${gameName}`;
    crumbs.push({ name: title, path: basePath });
    categoryId = game.id;
  }

  // "Page 1" is the section address itself: one URL per page.
  if (page === 1) permanentRedirect(basePath);

  if (!gameSlug && info.categorySlug) {
    const category = await fetchSectionCategory(info.categorySlug);
    // A section category that vanished is a broken backend, not a missing page:
    // fail (and be retried) rather than cache a 404 for an hour.
    if (!category) throw new Error(`WordPress category "${info.categorySlug}" not found`);
    categoryId = category.id;
  }

  const { articles, total } = await fetchPaginatedArticles(page, categoryId);
  const totalPages = totalPagesFor(total);
  if (articles.length === 0 || page > totalPages) notFound();

  return { page, total, totalPages, articles, basePath, title, heading, crumbs };
});

export async function archiveMetadata({ section, rawPage, gameSlug }: ArchiveTarget): Promise<Metadata> {
  const { page, totalPages, basePath, title } = await loadArchive(section, rawPage, gameSlug);
  return buildPageMetadata({
    title: t('seoSections.pageTitle', { section: title, page }),
    description: t('seoSections.pageDescription', { section: title, page, pages: totalPages, name: siteConfig.name }),
    path: pagePath(basePath, page),
    // No robots override: the site default is already "index, follow" and also
    // carries max-image-preview:large, which an override would drop. These
    // pages are reached through the links above and stay out of the sitemap.
  });
}

export default async function SectionArchive({ section, rawPage, gameSlug }: ArchiveTarget) {
  const { page, total, totalPages, articles, basePath, title, heading, crumbs } = await loadArchive(
    section,
    rawPage,
    gameSlug,
  );
  const from = (page - 1) * ARTICLE_PAGE_SIZE + 1;

  return (
    <>
      <Header />
      <SectionStructuredData
        name={t('seoSections.pageTitle', { section: title, page })}
        description={t('seoSections.pageDescription', { section: title, page, pages: totalPages, name: siteConfig.name })}
        path={pagePath(basePath, page)}
        crumbs={[...crumbs, { name: t('seoSections.pageCrumb', { page }), path: pagePath(basePath, page) }]}
        posts={articles}
        offset={from - 1}
      />
      <main className="fb-section fb-section-flush">
        <PageHero
          title={t('seoSections.pageHeading', { section: heading, page })}
          description={t('boss.showing', { from, to: from + articles.length - 1, total })}
        />
        <div className="fb-wrap fb-section-body fb-feed-narrow">
          {articles.map((article, i) => (
            <Fragment key={article.id}>
              <PostRow post={article} />
              {/* Not "feed-1": that name is the slot under the lead stories, which reserves room. */}
              {(i + 1) % ROWS_PER_AD === 0 && i + 1 < articles.length && <AdSlot id={`page-${(i + 1) / ROWS_PER_AD}`} />}
            </Fragment>
          ))}
          <Pager basePath={basePath} page={page} totalPages={totalPages} />
        </div>
      </main>
      <Footer />
    </>
  );
}

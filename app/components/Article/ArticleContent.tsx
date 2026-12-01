import type { CSSProperties } from 'react';
import Link from 'next/link';
import '../../styles/article.css';
import '../../styles/ads.css';
import '../../styles/boss.css';
import { formatDate } from '../../utils/formatDate';
import RelatedArticles from './RelatedArticles';
import AdSlot from '../Section/AdSlot';
import InlineRelatedLinks from './InlineRelatedLinks';
import { contextualizeKinguinLinks } from '../../lib/kinguin';
import { normalizeWordPressImageSrc } from '../../lib/imageUrl';
import { articleHeadings, withUniqueHeadingIds } from '../../lib/articleHeadings';
import { categoryHref } from '../../lib/categoryHref';
import type { ArticleExtras } from '../../lib/articleExtras';
import ReviewSummary from '../Review/ReviewSummary';
import { extractReviewConfig } from './reviewConfig';
import Breadcrumbs from '../Breadcrumbs';
import TableOfContents from './TableOfContents';
import ArticleBodyWithAds from './ArticleBodyWithAds';
import ArticleReactions, { type ContentType } from './ArticleReactions';
import TrackViewContent from '../TrackViewContent';
import GooglePreferredSource from '../GooglePreferredSource';
import GameMetaCard from '../GameMetaCard';
import Gta6MapCallout from '../gta6-map/Gta6MapCallout';
import { t } from '../../lib/i18n';

// SERVER component. The article shell, its body and its related links are all
// rendered at generation time. Only the pieces that genuinely need the browser
// stay client-side as small leaves: ads, reactions, the Meta Pixel signal.

/** Map the article's categories to a content type so reaction copy fits
 *  (a review never says "guide"). "Gaming" is the news/opinion catch-all. */
function detectContentType(
  categories: { name?: string }[] | undefined,
  isReview: boolean
): ContentType {
  if (isReview) return 'review';
  const names = (categories || []).map((c) => (c?.name || '').toLowerCase());
  const has = (s: string) => names.some((n) => n.includes(s));
  if (has('review')) return 'review';
  if (has('guide') || has('walkthrough')) return 'guide';
  if (has('interview')) return 'interview';
  if (has('tech')) return 'tech';
  if (has('movie') || has('tv') || has('cinema')) return 'entertainment';
  if (names.includes('top') || has('best of')) return 'list';
  return 'news';
}

// Define a more specific type for the article object
interface ArticleData {
  id?: string;
  slug?: string;
  title: string;
  content: string;
  excerpt?: string;
  date: string;
  modified?: string;
  author?: {
    node?: {
      id?: string;
      name?: string;
      slug?: string;
    };
  };
  featuredImage?: {
    node: {
      sourceUrl: string;
      thumb?: string | null;
      large?: string | null;
      big?: string | null;
      mediaDetails?: { width?: number | null; height?: number | null } | null;
    };
  };
  categories?: {
    nodes?: {
      id: string;
      name: string;
      slug?: string;
      parent?: { node?: { slug?: string } | null } | null;
    }[];
  };
  gameTags?: {
    nodes?: {
      name: string;
      slug: string;
      igdbId?: string | null;
      igdbData?: string | null;
    }[];
  };
}

interface ArticleContentProps {
  article: ArticleData;
  extras: ArticleExtras;
}

function plainText(html: string | undefined): string {
  return html ? html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

export default function ArticleContent({ article, extras }: ArticleContentProps) {
  const primaryCategory = article.categories?.nodes?.[0];
  const primaryGameTag = article.gameTags?.nodes?.[0];
  const currentSlug = article.slug;

  const gameArticles = extras.gameArticles;
  const articlesToShow = gameArticles.length ? gameArticles : extras.related;

  const publishedDate = formatDate(article.date);
  const updatedDate = article.modified ? formatDate(article.modified) : null;
  const showUpdatedTimestamp =
    article.modified && new Date(article.modified).getTime() !== new Date(article.date).getTime();
  const featuredImageSrc = normalizeWordPressImageSrc(article.featuredImage?.node.sourceUrl);
  // Cover in several widths so a laptop or tablet does not download the
  // 1920px original. WordPress returns the original URL for a size it never
  // generated (small source image), so duplicates are dropped.
  const cover = article.featuredImage?.node;
  // The 768px rendition is the default src; srcSet lets larger screens pick up more.
  const coverSrc = normalizeWordPressImageSrc(cover?.thumb || cover?.large || cover?.sourceUrl);
  const coverSrcSet = cover
    ? [
        [cover.thumb, 768],
        [cover.large, 1024],
        [cover.big, 1536],
        [cover.sourceUrl, cover.mediaDetails?.width || 1920],
      ]
        .map(([url, width]) => [normalizeWordPressImageSrc((url as string) || undefined), width] as const)
        .filter(([url], i, all) => url && all.findIndex(([u]) => u === url) === i)
        .map(([url, width]) => `${url} ${width}w`)
        .join(', ')
    : '';

  // Detect review category
  const isReview = Boolean(
    article.categories?.nodes?.some((c) => c?.slug === 'reviews'),
  );

  const { config: reviewConfig, cleaned } = extractReviewConfig(article.content);
  // Unique heading ids, set once on the whole article before the table of
  // contents, the health bar and the body sections read them.
  const contentCleaned = withUniqueHeadingIds(cleaned);

  // Make the in-article Kinguin link game-specific: a guide about <game> should
  // send readers to keys for THAT game (geo-agnostic, relevant to a global PC
  // audience), not the generic homepage. No-ops when the post has no game tag.
  const contentFinal = contextualizeKinguinLinks(contentCleaned, primaryGameTag?.name);

  // The health bar has one segment per main section of the article.
  const phases = Math.min(12, Math.max(1, articleHeadings(contentCleaned).filter((h) => h.level === 2).length));
  const bossName = primaryGameTag?.name || primaryCategory?.name || '';
  const minutes = Math.ceil(plainText(article.content).split(/\s+/).length / 200);
  const dek = plainText(article.excerpt);

  return (
    // overflow-x-clip (NOT hidden): hidden creates a scroll container and silently
    // disables position:sticky for all descendants (sidebar ads, health bar). clip
    // clips without breaking sticky — same pattern as body/#__content in layout.tsx.
    <div
      className="fb-article min-h-screen overflow-x-clip"
      style={{ '--phases': phases } as CSSProperties}
    >
      {/* Meta Pixel content-interest signal (article title + primary category) */}
      <TrackViewContent name={article.title} category={primaryCategory?.name} />

      <header className={`fb-lead${coverSrc ? ' fb-lead-art' : ''}`}>
        <div className="fb-wrap fb-lead-in">
          <Breadcrumbs
            items={[
              categoryHref(article.categories?.nodes),
              { label: article.title, href: currentSlug ? `/${currentSlug}` : undefined, current: true },
            ]}
          />
          <h1>{article.title}</h1>
          {dek && <p className="fb-dek">{dek}</p>}
          <div className="fb-byline">
            {article.author?.node?.name && (
              <Link prefetch={false} href={`/author/${article.author.node.slug || ''}`}>
                {article.author.node.name}
              </Link>
            )}
            <span>
              {minutes} {t('article.minRead')}
            </span>
            <time dateTime={showUpdatedTimestamp ? article.modified : article.date}>
              {showUpdatedTimestamp && updatedDate
                ? t('article.updatedOn', { date: updatedDate })
                : t('article.publishedOn', { date: publishedDate })}
            </time>
          </div>
        </div>
        {/* One cover for every screen. CSS puts it under the title slab on phones and
            behind the title from 640px (see boss.css). It comes after the title in the
            markup so the H1 stays the first thing a phone paints. */}
        {coverSrc && (
          <div className="fb-lead-bg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverSrc}
              srcSet={coverSrcSet || undefined}
              // Phones get the 768px rendition (plenty for a ~390px-wide block
              // on a 2-3x screen) instead of 1536px at high priority.
              sizes="(max-width: 639px) 50vw, 100vw"
              width={cover?.mediaDetails?.width || undefined}
              height={cover?.mediaDetails?.height || undefined}
              alt={article.title}
              fetchPriority="high"
              decoding="async"
            />
          </div>
        )}
      </header>

      {/* Reading progress as a boss health bar. Pure CSS (scroll-driven
          animation): no JavaScript, and a static full bar where unsupported. */}
      <div className="fb-fight" aria-hidden="true">
        <div className="fb-wrap fb-boss">
          {bossName && <span className="fb-boss-name">{bossName}</span>}
          <span className="fb-bar">
            <span className="fb-fill" />
          </span>
          <span className="fb-hp" />
        </div>
      </div>

      {/* Article Content */}
      <div className="relative z-10 px-5 sm:px-6">
        <div className="fb-cols">
          <nav className="fb-rail hidden xl:block" aria-label={t('article.tableOfContents')}>
            <div className="sticky top-32">
              <TableOfContents content={contentCleaned} minHeadings={4} variant="sidebar" />
            </div>
          </nav>

          {/* min-w-0 is critical in flex layouts: wide ad/embed children otherwise force the whole
              article column wider than the viewport on mobile. Keep clipping on the inner padding
              wrapper so the column can shrink without breaking responsive ad iframes. */}
          <div className="grow basis-0 min-w-0 max-w-3xl xl:max-w-[740px]">
            <div className="py-6 sm:py-7">
              <Gta6MapCallout slug={currentSlug} gameSlug={primaryGameTag?.slug} />

              <ArticleBodyWithAds
                content={contentFinal}
                articleTitle={article.title}
                categoryName={primaryCategory?.name || 'Gaming'}
              />

              {primaryGameTag && <GameMetaCard gameTag={primaryGameTag} />}

              {/* Conditional Review summary block at end of content.
                  Review JSON-LD is emitted once, server-side, in app/[slug]/page.tsx. */}
              {isReview && reviewConfig && (
                <ReviewSummary articleTitle={article.title} fallbackImage={featuredImageSrc} config={reviewConfig} />
              )}

              {/* End panel: the fight is over. Reactions + what to read next. */}
              <section className="fb-win not-prose">
                <h2>{t('article.bossCleared')}</h2>
                <p>{t('article.bossClearedSub')}</p>
                {currentSlug && (
                  <ArticleReactions
                    slug={currentSlug}
                    postId={article.id}
                    game={primaryGameTag?.name}
                    contentType={detectContentType(article.categories?.nodes, isReview)}
                  />
                )}
                <InlineRelatedLinks articles={articlesToShow.slice(0, 3)} />
              </section>

              <div className="fb-source">
                <GooglePreferredSource />
              </div>

              {/* Compact author byline at end of article */}
              <div className="fb-author">
                <Link prefetch={false} href={`/author/${article.author?.node?.slug || ''}`} className="fb-author-badge" aria-hidden="true" tabIndex={-1}>
                  {article.author?.node?.name?.charAt(0)}
                </Link>
                <div>
                  <Link prefetch={false} href={`/author/${article.author?.node?.slug || ''}`}>
                    {article.author?.node?.name}
                  </Link>
                  <div className="fb-author-dates">
                    {t('article.publishedOn', { date: publishedDate })}
                    {showUpdatedTimestamp && updatedDate && <span> · {t('article.updatedOn', { date: updatedDate })}</span>}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <aside className="fb-article-aside hidden xl:flex xl:flex-col">
            {articlesToShow.length > 0 && (
              <>
                <AdSlot
                  id="article-rail-top"
                  format="rail"
                  slot="content"
                  minWidth={1280}
                  sizes="d300x250"
                />
                <section className="fb-side">
                  <h2>{(gameArticles.length ? primaryGameTag?.name : primaryCategory?.name) || t('article.relatedTitle')}</h2>
                  {articlesToShow.slice(0, 4).map((post) => (
                    <Link prefetch={false} key={post.id} href={`/${post.slug}`}>
                      {post.title}
                    </Link>
                  ))}
                </section>
              </>
            )}
            <div className="fb-article-aside-sticky">
              <AdSlot
                id="article-rail-sticky"
                format="rail"
                slot="sidebar"
                minWidth={1280}
                sizes="d300x600,d300x250"
              />
            </div>
          </aside>
        </div>
      </div>

      {/* Non-intrusive end-of-article slot between the article end panel and related reading list */}
      <div className="max-w-4xl mx-auto px-5 sm:px-6">
        <AdSlot id="article-below-end" format="feed" />
      </div>

      <RelatedArticles
        articles={articlesToShow}
        sequentialPosts={{ newer: extras.newer, older: extras.older }}
        authorPosts={extras.authorPosts}
        sectionTitle={
          gameArticles.length && primaryGameTag
            ? t('article.relatedCategoryTitle', { category: primaryGameTag.name })
            : extras.related.length > 0 && primaryCategory
              ? t('article.relatedCategoryTitle', { category: primaryCategory.name })
              : t('article.relatedTitle')
        }
      />
    </div>
  );
}

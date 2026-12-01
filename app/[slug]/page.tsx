import { GET_POST_BY_SLUG, GET_POST_BY_SLUG_WITH_TAGS } from '../lib/queries/getPostBySlug';
import { gql } from '@apollo/client';
import client from '../lib/apolloClient';
import ArticleContent from '../components/Article/ArticleContent';
import { getArticleExtras } from '../lib/articleExtras';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { WEBSITE_ID, absoluteUrl, publisherRef } from '../lib/seo';
import { faqJsonLd } from '../lib/jsonld';
import { extractArticleFaq } from '../lib/extractFaq';
import { normalizeWordPressImageSrc } from '../lib/imageUrl';
import { decodeEntities } from '../lib/categoryHref';
import { extractReviewConfig } from '../components/Article/reviewConfig';
import siteConfig, { intlLocale } from '../lib/siteConfig';
import { cache } from 'react';

// Fallback-only query for gameTags — used when the backend's schema doesn't
// expose the taxonomy on `post` and the combined query is therefore rejected.
const GET_POST_GAME_TAGS = gql`
  query GetPostGameTags($id: ID!) {
    post(id: $id, idType: SLUG) {
      gameTags {
        nodes {
          name
          slug
          igdbId
          igdbData
        }
      }
    }
  }
`;

// Whether this backend's schema accepts `gameTags` on `post`. Starts optimistic:
// we try the single combined query, and only if the backend rejects the FIELD
// itself do we latch to false and use the two-query path for the rest of this
// lambda instance. So a supporting backend never pays the probe more than once,
// and a non-supporting one degrades to exactly the previous behaviour.
let backendSupportsGameTags = true;

// A GraphQL *validation* error about the gameTags field means "this schema
// doesn't have it" — permanent, so latch. Any other error (network, timeout,
// backend hiccup) is transient and must NOT disable the fast path.
function isGameTagsSchemaError(errors?: readonly { message: string }[]): boolean {
  if (!errors?.length) return false;
  return errors.some((e) => /gameTags/i.test(e.message) && /Cannot query field|Unknown field|not exist/i.test(e.message));
}

// Reject if a promise doesn't settle within `ms`. We deliberately DON'T use an
// AbortController signal in the fetch: passing a signal marks the underlying
// fetch uncacheable, which forces the whole route to render dynamically on every
// request (defeating `revalidate = 60`). With a plain timeout race, the fetch
// stays ISR-eligible, so a brief WordPress slowdown no longer forces a live
// round-trip — and no longer 404s every article at once.
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

// Deduplicate the post query between generateMetadata and the page component.
// React cache() ensures the same slug only fetches once per request lifecycle.
//
// IMPORTANT: this must throw on a fetch failure (network/timeout/GraphQL error)
// and only return null for a GENUINE "post does not exist". A thrown error
// renders the error boundary (HTTP 500, which Google retries), whereas a null
// triggers notFound() (HTTP 404). Swallowing failures into null was soft-404'ing
// valid articles whenever the backend hiccuped.
const getPost = cache(async (slug: string) => {
  let { data, errors } = await withTimeout(
    client.query({
      query: backendSupportsGameTags ? GET_POST_BY_SLUG_WITH_TAGS : GET_POST_BY_SLUG,
      variables: { id: slug },
    }),
    10000,
    `[getPost] "${slug}"`,
  );

  // Backend schema has no gameTags on post: latch it off and retry the base
  // query once, so this request still succeeds rather than 500-ing.
  if (backendSupportsGameTags && !data?.post && isGameTagsSchemaError(errors)) {
    backendSupportsGameTags = false;
    console.warn(`[getPost] backend has no post.gameTags — falling back to two-query path`);
    ({ data, errors } = await withTimeout(
      client.query({ query: GET_POST_BY_SLUG, variables: { id: slug } }),
      10000,
      `[getPost:fallback] "${slug}"`,
    ));
  }

  if (!data?.post) {
    if (errors && errors.length) {
      // errorPolicy:'all' returns GraphQL errors here instead of throwing.
      // An empty result caused by a backend error is NOT a real 404.
      throw new Error(
        `[getPost] GraphQL error for "${slug}": ${errors
          .map((e: { message: string }) => e.message)
          .join('; ')}`,
      );
    }
    return null; // genuine 404: query succeeded, no errors, no post
  }
  return data.post;
});

// gameTags is supplementary (the taxonomy may not exist on all backends), so a
// failure here degrades gracefully to null and must NEVER fail the page.
//
// Only reached on backends where the combined query isn't supported — when it
// is, the tags already came back on the post and this second round trip is
// skipped entirely.
const getPostGameTags = cache(async (slug: string) => {
  try {
    const { data } = await withTimeout(
      client.query({ query: GET_POST_GAME_TAGS, variables: { id: slug } }),
      5000,
      `[getPostGameTags] "${slug}"`,
    );
    return data?.post?.gameTags || null;
  } catch {
    return null;
  }
});

// Articles are effectively immutable after publish, and WordPress pushes an
// on-demand revalidation on publish/update (app/api/notifications/article-published),
// so freshness no longer depends on a short window. Matches the 3600 used by
// every other content route. At 60s this route was regenerating 6k+ articles
// once a minute against an uncached backend and dominated function duration.
export const revalidate = 86400; // 24h — freshness comes from the 5-min revalidate-recent cron purge, not this TTL; the long window mainly spares the WP backend from long-tail regeneration load

// REQUIRED for the revalidate above to do anything. Apollo's HttpLink issues a
// POST, which Next's Data Cache never caches; an uncached fetch opts the whole
// route out of the Full Route Cache, so Next was emitting
// `Cache-Control: private, no-cache, no-store` and every request — including
// every crawler hit across 6k+ articles — ran the function. `force-static` puts
// the route back under the Full Route Cache so ISR actually applies.
// `dynamicParams` stays true (the default): unknown slugs still render on demand.
export const dynamic = 'force-static';

interface PageProps {
  params: { slug: string };
}

function stripHtml(value: string | undefined): string {
  return value ? value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim() : '';
}

function cleanArticleTitle(value: string | undefined, fallback: string): string {
  const rawTitle = stripHtml(value || fallback);
  // "My WordPress" is the unset site name of a WordPress backend, which its SEO
  // plugin appends to every title.
  const withoutBrandSuffix = rawTitle
    .replace(/\s*(?:[-–—|:]\s*)(?:Final ?Boss(?:\.(?:io|fr))?|My WordPress)(?:\s*[-–—|:].*)?$/i, '')
    .trim();

  return withoutBrandSuffix || stripHtml(fallback);
}

function buildMetaDescription(value: string | undefined, fallback: string): string {
  const description = stripHtml(value || fallback);
  if (description.length <= 155) {
    return description;
  }

  return `${description.slice(0, 152).trimEnd()}...`;
}

// Built with RegExp(): the tsconfig target is es5, which rejects the u flag in a literal.
const WORD_CHARACTER = new RegExp('[\\p{L}\\p{N}]', 'u');

// Plain-text word count of the article body, for the structured data.
function countWords(html: string | undefined): number {
  const text = decodeEntities(
    (html || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' '),
  );
  return text.split(/\s+/).filter((word) => WORD_CHARACTER.test(word)).length;
}

// A social profile as a full URL. A bare handle is only meaningful for X, where
// the field often holds "@name" or "name"; anything else must already be a link.
function profileUrl(value: unknown, handleBase?: string): string | undefined {
  const v = typeof value === 'string' ? value.trim() : '';
  if (!v) return undefined;
  if (/^https?:\/\//i.test(v)) return v;
  if (handleBase && /^@?\w{1,30}$/.test(v)) return `${handleBase}${v.replace(/^@/, '')}`;
  if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+\//i.test(v)) return `https://${v}`;
  return undefined;
}

interface ArticleImageSource {
  featuredImage?: {
    node?: { sourceUrl?: string; mediaDetails?: { width?: number | null; height?: number | null } | null } | null;
  } | null;
}

// The default share image is a fixed file we control: 1792x1024.
const DEFAULT_OG_SIZE =
  siteConfig.ogImagePath === '/images/finalboss-og-image.jpg' ? { width: 1792, height: 1024 } : {};

// Discover requires og:image ≥1200px wide for hero cards. Fall back to the
// default OG image (which we control) when the featured image is missing or too
// narrow. Structured data uses the real featured image instead (see ldImage).
function resolveShareImage(article: ArticleImageSource): { url: string; width?: number; height?: number } {
  const node = article.featuredImage?.node;
  const width = node?.mediaDetails?.width;
  const height = node?.mediaDetails?.height;
  const featuredUrl = normalizeWordPressImageSrc(node?.sourceUrl);
  if (featuredUrl && typeof width === 'number' && width >= 1200) {
    return {
      url: absoluteUrl(featuredUrl),
      ...(typeof height === 'number' ? { width, height } : {}),
    };
  }
  return { url: absoluteUrl(siteConfig.ogImagePath), ...DEFAULT_OG_SIZE };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const baseUrl = siteConfig.url;
  const article = await getPost(params.slug);

  if (!article) {
    return {
      title: 'Article Not Found',
    };
  }

  const seo = article.seo;
  const seoTitle = cleanArticleTitle(seo?.title || article.title, article.title);
  const ogTitle = cleanArticleTitle(seo?.opengraphTitle || seoTitle, article.title);
  const description = buildMetaDescription(seo?.metaDesc || article.excerpt, article.title);
  const ogDescription = buildMetaDescription(seo?.opengraphDescription || description, article.title);
  const authorName = article.author?.node?.name;

  const shareImage = resolveShareImage(article);
  const imageUrl = shareImage.url;

  const ogImage: { url: string; secureUrl?: string; width?: number; height?: number } = { url: imageUrl };
  if (imageUrl.startsWith('https://')) ogImage.secureUrl = imageUrl;
  if (shareImage.width && shareImage.height) {
    ogImage.width = shareImage.width;
    ogImage.height = shareImage.height;
  }

  return {
    title: seoTitle,
    description: description || article.title,
    keywords: article.categories?.nodes?.map((c: { name: string }) => c.name),
    authors: authorName ? [{ name: authorName }] : undefined,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      siteName: siteConfig.siteName,
      images: [ogImage],
      url: `${baseUrl}/${article.slug}`,
      locale: intlLocale,
      type: 'article',
      publishedTime: article.date,
      modifiedTime: article.modified,
      section: article.categories?.nodes?.[0]?.name,
      tags: article.categories?.nodes?.map((c: { name: string }) => c.name),
      ...(authorName ? { authors: [authorName] } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      site: siteConfig.twitterHandle,
      title: ogTitle,
      description: ogDescription,
      images: [imageUrl],
    },
    alternates: {
      // An editor-set Yoast canonical (syndicated/duplicate content) wins over
      // the default self-referencing canonical.
      canonical: article.seo?.canonical?.trim() || `${baseUrl}/${article.slug}`,
    },
    other: {
      'article:content_tier': 'free',
    },
  };
}

export default async function ArticlePage({ params }: PageProps) {
  // Deduplicated with generateMetadata via React cache. On backends that support
  // it, gameTags arrived with the post — no second round trip.
  const article = await getPost(params.slug);

  if (!article) {
    notFound();
  }

  if (!article.gameTags) {
    const gameTags = await getPostGameTags(params.slug);
    if (gameTags) {
      article.gameTags = gameTags;
    }
  }

  // Related content, fetched here on the server so the links are in the HTML
  // (they used to be loaded by Apollo in the reader's browser). Never throws.
  const extras = await getArticleExtras({
    id: article.id,
    slug: article.slug,
    date: article.date,
    categoryId: article.categories?.nodes?.[0]?.databaseId,
    authorId: article.author?.node?.databaseId,
    gameSlug: article.gameTags?.nodes?.[0]?.slug,
  });

  // Category-aware structured data: Review (with a real rating) for reviews,
  // NewsArticle for news, Article otherwise — so Google treats each type correctly
  // and we only claim rich-result schema we actually back with on-page data.
  // Slugs, not names: the French site calls "reviews" "Tests".
  const categoryNodes: { name?: string; slug?: string }[] = article.categories?.nodes || [];
  const hasCategory = (slug: string) => categoryNodes.some((c) => c.slug === slug);
  // "gaming" is FinalBoss's de-facto news bucket (there is no "news" category).
  const isNews = hasCategory('gaming');
  const isReview = hasCategory('reviews');
  const primaryCategory = categoryNodes[0]?.name;

  const reviewedGame = article.gameTags?.nodes?.[0] as { name?: string; slug?: string } | undefined;
  // The verdict line as reviews actually write it: "Score: 8/10", "Verdict: 8/10",
  // "Launch verdict: 9/10" (EN), "Note : 7,5/10", "Ma note : 8/10",
  // "Note FinalBoss : 9/10" (FR). Only a labelled score counts, never a stray
  // "x/10" in the text, and only a value Google can accept (0-10).
  // Matched on the text without tags, so "<strong>Note :</strong> 8/10" and
  // "Note&nbsp;: 8/10" count too. A score declared in the review box
  // (data-score) is used when the text has no labelled score.
  const contentHtml = typeof article.content === 'string' ? article.content : '';
  const reviewConfig = isReview ? extractReviewConfig(contentHtml).config : undefined;
  const contentText = contentHtml
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ');
  const scoreMatch = contentText.match(
    /\b(?:Provisional\s+score|Score|(?:Launch\s+)?verdict|(?:Ma\s+)?note(?:\s+FinalBoss)?)\s*:?\s*(\d+(?:[.,]\d+)?)\s*\/\s*10\b/i,
  );
  const validScore = (value: number | undefined) =>
    typeof value === 'number' && value >= 0 && value <= 10 ? value : null;
  const reviewScore =
    validScore(scoreMatch ? Number(scoreMatch[1].replace(',', '.')) : undefined) ??
    validScore(reviewConfig?.score);

  // Structured data names the article's own image whenever it has one: Google
  // wants a representative image here, and any size from ~700px is valid. The
  // 1200px fallback to the brand image only applies to og:image (Discover cards).
  const featured = article.featuredImage?.node;
  const featuredUrl = normalizeWordPressImageSrc(featured?.sourceUrl);
  const shareImage = resolveShareImage(article);
  const ldImage = featuredUrl
    ? {
        '@type': 'ImageObject',
        url: absoluteUrl(featuredUrl),
        ...(featured?.mediaDetails?.width && featured?.mediaDetails?.height
          ? { width: featured.mediaDetails.width, height: featured.mediaDetails.height }
          : {}),
      }
    : {
        '@type': 'ImageObject',
        url: shareImage.url,
        ...(shareImage.width && shareImage.height ? { width: shareImage.width, height: shareImage.height } : {}),
      };

  // The author is a Person node with a stable @id, shared with the author page.
  const authorNode = article.author?.node;
  const authorUrl = authorNode?.slug ? `${siteConfig.url}/author/${authorNode.slug}` : undefined;
  const social = authorNode?.seo?.social;
  const authorSameAs = Array.from(
    new Set(
      [
        profileUrl(social?.twitter, 'https://x.com/'),
        profileUrl(social?.linkedIn),
        profileUrl(social?.facebook),
        profileUrl(social?.instagram),
        profileUrl(social?.youTube),
        profileUrl(social?.wikipedia),
      ].filter((url): url is string => Boolean(url)),
    ),
  );
  const authorDescription = stripHtml(authorNode?.description);
  const ldAuthor = authorNode?.name
    ? {
        '@type': 'Person',
        ...(authorUrl ? { '@id': `${authorUrl}#person`, url: authorUrl } : {}),
        name: authorNode.name,
        ...(authorDescription ? { description: authorDescription } : {}),
        ...(authorNode.avatar?.url ? { image: authorNode.avatar.url } : {}),
        ...(authorSameAs.length ? { sameAs: authorSameAs } : {}),
      }
    : // No named author: the publication itself stands behind the article.
      publisherRef;

  const ldDescription = (article.excerpt || article.title || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const ldPageId = `${siteConfig.url}/${article.slug}`;
  const ldCommon = {
    author: ldAuthor,
    publisher: publisherRef,
    isPartOf: { '@id': WEBSITE_ID },
    datePublished: article.date,
    dateModified: article.modified,
    image: ldImage,
    wordCount: countWords(article.content),
    inLanguage: siteConfig.lang,
    mainEntityOfPage: { '@type': 'WebPage', '@id': ldPageId },
  };

  // The pros and cons shown in the review summary, as the review's notes.
  const ldNotes = (items: unknown) => {
    const names = Array.isArray(items)
      ? items.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [];
    return names.length
      ? {
          '@type': 'ItemList',
          itemListElement: names.map((name, index) => ({ '@type': 'ListItem', position: index + 1, name })),
        }
      : undefined;
  };
  const positiveNotes = ldNotes(reviewConfig?.pros);
  const negativeNotes = ldNotes(reviewConfig?.cons);

  // A valid Review rich result requires a real on-page rating + the reviewed item.
  const postSchema =
    isReview && reviewScore != null && reviewedGame?.name
      ? {
          '@context': 'https://schema.org',
          '@type': 'Review',
          name: article.title,
          itemReviewed: {
            '@type': 'VideoGame',
            name: reviewedGame.name,
            ...(reviewedGame.slug ? { url: `${siteConfig.url}/game/${reviewedGame.slug}` } : {}),
          },
          reviewRating: { '@type': 'Rating', ratingValue: reviewScore, bestRating: 10, worstRating: 0 },
          ...(positiveNotes ? { positiveNotes } : {}),
          ...(negativeNotes ? { negativeNotes } : {}),
          reviewBody: ldDescription,
          ...ldCommon,
        }
      : {
          '@context': 'https://schema.org',
          // A review is never NewsArticle; news (gaming) is, everything else is Article.
          '@type': isNews && !isReview ? 'NewsArticle' : 'Article',
          ...(primaryCategory ? { articleSection: primaryCategory } : {}),
          headline: article.title,
          description: ldDescription,
          isAccessibleForFree: true,
          ...ldCommon,
          ...(article.gameTags?.nodes?.length
            ? {
                about: article.gameTags.nodes.map((tag: { name: string; slug: string }) => ({
                  '@type': 'VideoGame',
                  name: tag.name,
                  url: `${siteConfig.url}/game/${tag.slug}`,
                })),
              }
            : {}),
        };

  const faqItems = extractArticleFaq(contentHtml);
  const faqSchema = faqItems.length >= 2 ? faqJsonLd(faqItems) : null;

  return (
    <>
      <Header />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(postSchema).replace(/</g, '\\u003c'),
        }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(faqSchema).replace(/</g, '\\u003c'),
          }}
        />
      )}
      {/* The article's one BreadcrumbList is emitted by the visible breadcrumb (Breadcrumbs.tsx). */}
      <ArticleContent article={article} extras={extras} />
      <Footer />
    </>
  );
}

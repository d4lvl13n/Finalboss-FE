import { MetadataRoute } from 'next'
import { youtubeService } from './lib/youtube/service'
import { categoryTreeIds, fetchAllPosts, fetchWpCategories, WordPressPost } from './lib/fetchAllPosts'
import { fetchAllGameTags } from './lib/fetchAllGameTags'
import { localGameSlugs } from './lib/game-hub/provider'
import { languageAlternates } from './lib/seo'
import client from './lib/apolloClient'
import { GET_ALL_AUTHORS } from './lib/queries/getAuthor'
import { GET_GUIDE_CATEGORIES_AND_POSTS } from './lib/queries/getGuideCategories'
import siteConfig from './lib/siteConfig'
// Game slugs whose /game page redirects: never list them (shared with /games).
import { REDIRECTED_GAME_SLUGS } from './lib/redirectedGameSlugs'

// Regenerate the sitemap via ISR once a day, so it reflects new AND deleted
// posts without needing a manual rebuild (we rarely redeploy). One deploy
// activates this; after that the sitemap self-refreshes every 24h.
export const revalidate = 86400 // 24 hours
// Headroom for (re)generation: building the full sitemap fans out to WP/YouTube.
// Default serverless limit is too low and caused Googlebot 504s on cold regenerations.
export const maxDuration = 60

interface YouTubeVideo {
  id: string
  publishedAt: string
}

interface AuthorNode {
  slug: string
}


// Section pages and the WordPress category (slug) whose newest post drives their
// lastmod. Matches the category each section page queries (WP includes child
// categories, so e.g. /guides covers every game guide category).
const SECTION_CATEGORY_SLUGS = {
  gaming: 'gaming',
  reviews: 'reviews',
  technology: 'tech',
  guides: 'gaming-guide',
} as const

// hreflang alternates for a page that exists, translated, on both sites. Empty on
// non-production hosts (languageAlternates returns undefined there).
function languagesFor(path: string) {
  const languages = languageAlternates(path)
  return languages ? { alternates: { languages } } : {}
}

// Normalised ISO 8601; an absent or unparseable date yields no lastmod at all.
function lastModifiedField(iso: string | undefined) {
  const ms = iso ? Date.parse(iso) : Number.NaN
  return Number.isNaN(ms) ? {} : { lastModified: new Date(ms).toISOString() }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = siteConfig.url

  // Fetch dynamic content
  const [videos, { posts: allPosts }, authorsData, guidesData, gameTags, wpCategories] = await Promise.all([
    youtubeService.getChannelUploads(50).catch(() => ({ items: [] })),
    fetchAllPosts(),
    client.query({ query: GET_ALL_AUTHORS }).catch(() => ({ data: { users: { nodes: [] } } })),
    client
      .query({ query: GET_GUIDE_CATEGORIES_AND_POSTS, variables: { first: 1 }, fetchPolicy: 'no-cache' })
      .catch(() => ({ data: { categories: { nodes: [] } } })),
    fetchAllGameTags(),
    // One small REST call (a few dozen categories). null when WP is unreachable;
    // category-based lastmods are then simply left out.
    fetchWpCategories(),
  ])

  const authors: AuthorNode[] = authorsData?.data?.users?.nodes || []
  const guideCategories =
    guidesData?.data?.categories?.nodes?.[0]?.children?.nodes?.filter(
      // A game with no guide yet is an empty page: same rule as the /guides chips.
      (category: { slug?: string; posts?: { nodes?: unknown[] } }) =>
        category?.slug && (category.posts?.nodes?.length ?? 0) > 0
    ) || []

  // Deduplicate posts by slug
  const uniquePostsBySlug = new Map<string, WordPressPost>()
  for (const post of allPosts) {
    if (post && post.slug && !uniquePostsBySlug.has(post.slug)) {
      uniquePostsBySlug.set(post.slug, post)
    }
  }
  const uniquePosts = Array.from(uniquePostsBySlug.values())

  // Homepage lastmod: the newest post's date, not the sitemap regeneration time —
  // a synthetic daily-churning lastmod is a false freshness signal.
  const newestPostDate = uniquePosts.reduce<string | undefined>((newest, post) => {
    const candidate = post.modified || post.date
    if (!candidate) return newest
    return !newest || candidate > newest ? candidate : newest
  }, undefined)

  // lastmod for section / category pages = the newest PUBLISH date among the posts
  // already fetched above (each post now carries its category ids), never a
  // synthetic "now". A page with no known date gets no lastmod at all.
  let newestPublishedMs = Number.NEGATIVE_INFINITY
  const newestByCategoryMs = new Map<number, number>()
  for (const post of uniquePosts) {
    const publishedMs = post.date ? Date.parse(post.date) : Number.NaN
    if (Number.isNaN(publishedMs)) continue
    if (publishedMs > newestPublishedMs) newestPublishedMs = publishedMs
    for (const categoryId of post.categories ?? []) {
      if (publishedMs > (newestByCategoryMs.get(categoryId) ?? Number.NEGATIVE_INFINITY)) {
        newestByCategoryMs.set(categoryId, publishedMs)
      }
    }
  }
  const newestPublishedIso = Number.isFinite(newestPublishedMs) ? new Date(newestPublishedMs).toISOString() : undefined

  // Newest post in a category (children included, like the section pages' own queries).
  const newestInCategory = (categorySlug: string): string | undefined => {
    if (!wpCategories) return undefined
    let best = Number.NEGATIVE_INFINITY
    for (const id of Array.from(categoryTreeIds(wpCategories, categorySlug))) {
      const ms = newestByCategoryMs.get(id)
      if (ms !== undefined && ms > best) best = ms
    }
    return Number.isFinite(best) ? new Date(best).toISOString() : undefined
  }

  // Local blueprint hubs are listed in /game/sitemap.xml (app/game/sitemap.ts);
  // keep them out of this one so no URL appears in two sitemaps.
  const localHubSlugs = new Set(localGameSlugs())

  // Gather all URLs
  const urls: MetadataRoute.Sitemap = [
    // Static pages
    {
      url: `${baseUrl}/`,
      ...(newestPostDate ? { lastModified: new Date(newestPostDate).toISOString() } : {}),
      ...languagesFor('/'),
      changeFrequency: 'daily' as const,
      priority: 1.0,
    },
    {
      url: `${baseUrl}/videos`,
      ...languagesFor('/videos'),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/articles`,
      ...lastModifiedField(newestPublishedIso),
      ...languagesFor('/articles'),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/technology`,
      ...lastModifiedField(newestInCategory(SECTION_CATEGORY_SLUGS.technology)),
      ...languagesFor('/technology'),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/reviews`,
      ...lastModifiedField(newestInCategory(SECTION_CATEGORY_SLUGS.reviews)),
      ...languagesFor('/reviews'),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    },
    {
      url: `${baseUrl}/gaming`,
      ...lastModifiedField(newestInCategory(SECTION_CATEGORY_SLUGS.gaming)),
      ...languagesFor('/gaming'),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/guides`,
      ...lastModifiedField(newestInCategory(SECTION_CATEGORY_SLUGS.guides)),
      ...languagesFor('/guides'),
      changeFrequency: 'daily' as const,
      priority: 0.9,
    },
    {
      url: `${baseUrl}/games`,
      ...languagesFor('/games'),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/authors`,
      ...languagesFor('/authors'),
      changeFrequency: 'monthly' as const,
      priority: 0.7,
    },
    {
      url: `${baseUrl}/contact`,
      ...languagesFor('/contact'),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    },
    {
      url: `${baseUrl}/write-for-us`,
      ...languagesFor('/write-for-us'),
      changeFrequency: 'monthly' as const,
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      ...languagesFor('/privacy-policy'),
      changeFrequency: 'yearly' as const,
      priority: 0.2,
    },
    {
      url: `${baseUrl}/terms-of-service`,
      ...languagesFor('/terms-of-service'),
      changeFrequency: 'yearly' as const,
      priority: 0.2,
    },
    {
      url: `${baseUrl}/about`,
      ...languagesFor('/about'),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    },
    // Note: RSS feeds (/feeds/articles, /feeds/reviews) are intentionally excluded
    // from the sitemap as they are data feeds, not HTML pages for indexing.
    // They are linked in <head> via alternate links for feed discovery.
    
    // Dynamic videos
    ...(videos.items?.map((video: YouTubeVideo) => ({
      url: `${baseUrl}/videos/${video.id}`,
      lastModified: new Date(video.publishedAt).toISOString(),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })) || []),
    // Dynamic posts (deduplicated). Posts with no date at all get no lastmod
    // rather than a synthetic "now".
    ...uniquePosts.map((post: WordPressPost) => {
      const postDate = post.modified || post.date
      return {
        url: `${baseUrl}/${post.slug}`,
        ...(postDate ? { lastModified: new Date(postDate).toISOString() } : {}),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      }
    }),
    // /articles/page/N is intentionally NOT listed: pagination pages stay crawlable
    // through the HTML links on /articles and don't belong in the sitemap.
    // Author pages
    ...authors.map((author: AuthorNode) => ({
      url: `${baseUrl}/author/${author.slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
    // Game hub pages: only include hubs that have at least one related article,
    // never slugs that 301 to a canonical hub, and never local blueprint hubs
    // (those are in /game/sitemap.xml). lastmod = newest post carrying the tag.
    ...gameTags
      .filter((tag) => tag.hasPosts && !REDIRECTED_GAME_SLUGS.has(tag.slug) && !localHubSlugs.has(tag.slug))
      .map((tag) => ({
        url: `${baseUrl}/game/${tag.slug}`,
        ...lastModifiedField(tag.lastModified),
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      })),
    // Guide category pages (lastmod = newest post in that guide category)
    ...guideCategories.map((category: { slug: string }) => ({
      url: `${baseUrl}/guides/${category.slug}`,
      ...lastModifiedField(newestInCategory(category.slug)),
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    })),
  ]

  return urls
}

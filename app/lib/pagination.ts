import { cache } from 'react';
import siteConfig from './siteConfig';
import { decodeEntities } from './categoryHref';
import type { SectionPost } from './sectionQuery';

export const ARTICLE_PAGE_SIZE = 24;

// The newest ARTICLE_PAGE_SIZE posts of every section come from GraphQL; this
// file serves every page after the first. Both must agree on what "post #25"
// is, or a post is shown twice (or never) across the page 1 / page 2 seam.
//
// Uses the WP REST API rather than GraphQL: offset pagination on GraphQL
// required the WPGraphQL Offset Pagination plugin, which is no longer active
// on the backend (its removal silently emptied /articles and /articles/page/N
// — the query hard-errored and the pages fell back to []). REST paginates and
// reports totals (X-WP-Total) natively, with no plugin to disappear.

/** The largest page number we ever look up (24 posts x 9999 pages). */
const MAX_PAGE = 9999;

// Posts published in the same second have no defined order in SQL, and the two
// APIs break the tie in opposite directions (GraphQL: newest id first; REST:
// whatever MySQL returns). Guides are published in batches, so ties do happen
// right at the page 1 / page 2 seam. So we ask REST for a few extra posts on
// each side of the page, sort that window with GraphQL's rule (date, then id,
// both newest first) and cut the page out of it. Any tie group smaller than
// this many posts is ordered exactly as GraphQL orders it.
const WINDOW_PAD = 12;

/**
 * Page number from a URL segment. Only plain whole numbers count: "02", "1e1",
 * "2.0" and the like would be second addresses for a page that already has one.
 */
export function parsePageParam(param: string): number | null {
  if (!/^[1-9]\d{0,3}$/.test(param)) return null;
  const page = Number(param);
  return page <= MAX_PAGE ? page : null;
}

type WpPost = {
  id: number;
  slug: string;
  date?: string;
  categories?: number[];
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  _embedded?: {
    'wp:featuredmedia'?: Array<{
      source_url?: string;
      media_details?: { sizes?: { medium_large?: { source_url?: string } } };
    }>;
  };
};

export type WpTerm = { id: number; slug: string; name: string; parent?: number };

export type PaginatedArticle = SectionPost;

type PaginatedResponse = {
  articles: PaginatedArticle[];
  total: number;
};

async function restGet(path: string, timeoutMs = 15_000): Promise<Response> {
  return fetch(`${siteConfig.wordpressUrl}/wp-json/wp/v2/${path}`, { signal: AbortSignal.timeout(timeoutMs) });
}

/**
 * Categories by slug, in one request (the REST `slug` filter takes a list).
 * Returns [] when none exists; throws when WordPress itself fails, so an
 * outage is never cached as "this category does not exist".
 */
export const fetchCategoriesBySlug = cache(async (slugs: string): Promise<WpTerm[]> => {
  const res = await restGet(`categories?slug=${encodeURIComponent(slugs)}&per_page=100&_fields=id,slug,name,parent`);
  if (!res.ok) throw new Error(`WordPress categories lookup failed: ${res.status}`);
  const terms: WpTerm[] = await res.json();
  return terms.map((term) => ({ ...term, name: decodeEntities(term.name) }));
});

/** A top-level section category (gaming, reviews, tech, gaming-guide), or null. */
export async function fetchSectionCategory(slug: string): Promise<WpTerm | null> {
  const [term] = await fetchCategoriesBySlug(slug);
  return term ?? null;
}

/**
 * A per-game guide category (a child of gaming-guide), or null when the slug is
 * not one. Same rule as the /guides/[slug] page, which redirects any other slug.
 */
export async function fetchGuideGameCategory(slug: string): Promise<WpTerm | null> {
  const terms = await fetchCategoriesBySlug(`${slug},gaming-guide`);
  const root = terms.find((term) => term.slug === 'gaming-guide');
  const game = terms.find((term) => term.slug === slug && term.slug !== 'gaming-guide');
  return root && game && game.parent === root.id ? game : null;
}

// Category names for the "kind" label on each row (one small request per page).
async function categoryLabels(ids: number[]): Promise<Map<number, WpTerm>> {
  const unique = Array.from(new Set(ids)).slice(0, 100);
  const labels = new Map<number, WpTerm>();
  if (unique.length === 0) return labels;
  try {
    const res = await restGet(`categories?include=${unique.join(',')}&per_page=100&_fields=id,slug,name`);
    if (res.ok) {
      const terms: WpTerm[] = await res.json();
      terms.forEach((term) => labels.set(term.id, { ...term, name: decodeEntities(term.name) }));
    }
  } catch {
    // Labels are decoration: a row without its category name still reads fine.
  }
  return labels;
}

/**
 * One page (24 posts) of a section, or of every post when no category is given.
 * The category includes its child categories, exactly like the GraphQL
 * `categoryName` filter the first page of each section is built from.
 *
 * Throws when WordPress fails, so the page is not cached as empty. A page past
 * the end returns no articles (callers turn that into a 404).
 */
export const fetchPaginatedArticles = cache(
  async (pageNumber: number, categoryId?: number): Promise<PaginatedResponse> => {
    const page = Math.max(1, pageNumber);
    const offset = (page - 1) * ARTICLE_PAGE_SIZE;
    const start = Math.max(0, offset - WINDOW_PAD);
    const params = new URLSearchParams({
      per_page: String(offset - start + ARTICLE_PAGE_SIZE + WINDOW_PAD),
      offset: String(start),
      _embed: 'wp:featuredmedia',
      _fields: 'id,date,slug,title,excerpt,categories,_links,_embedded',
      status: 'publish',
    });
    if (categoryId) {
      params.set('categories[terms]', String(categoryId));
      params.set('categories[include_children]', 'true');
    }

    const res = await restGet(`posts?${params}`);
    if (!res.ok) throw new Error(`WordPress posts lookup failed: ${res.status}`);

    const total = Number(res.headers.get('X-WP-Total')) || 0;
    const batch: WpPost[] = await res.json();

    batch.sort((a, b) => {
      const byDate = (b.date ?? '').localeCompare(a.date ?? '');
      return byDate !== 0 ? byDate : b.id - a.id;
    });
    const posts = batch.slice(offset - start, offset - start + ARTICLE_PAGE_SIZE);

    const labels = await categoryLabels(posts.flatMap((post) => post.categories ?? []));

    const articles: PaginatedArticle[] = posts.map((post) => {
      const media = post._embedded?.['wp:featuredmedia']?.[0];
      const sourceUrl = media?.source_url;
      const nodes = (post.categories ?? [])
        .map((id) => labels.get(id))
        .filter((term): term is WpTerm => Boolean(term))
        .map((term) => ({ name: term.name, slug: term.slug }));
      return {
        id: String(post.id),
        title: decodeEntities(post.title?.rendered ?? ''),
        slug: post.slug,
        excerpt: post.excerpt?.rendered ?? '',
        date: post.date ?? '',
        featuredImage: sourceUrl
          ? { node: { sourceUrl, thumb: media?.media_details?.sizes?.medium_large?.source_url ?? null } }
          : undefined,
        categories: { nodes },
      };
    });

    return { articles, total };
  },
);

/** Total published posts, from the REST collection headers (1 tiny request). */
export const fetchTotalPosts = cache(async (): Promise<number> => {
  const res = await restGet('posts?per_page=1&_fields=id&status=publish', 10_000);
  return Number(res.headers.get('X-WP-Total')) || 0;
});

/** Pages needed for `total` posts (at least 1). */
export function totalPagesFor(total: number): number {
  return Math.max(1, Math.ceil(total / ARTICLE_PAGE_SIZE));
}

import { t } from './i18n';

// WordPress category -> the section page a reader can actually land on.
// Category slugs are identical on finalboss.io and finalboss.fr; only the names
// differ ("Tests" is slug `reviews`), so everything here keys on slugs.
//
// Most categories have no page of their own: linking to `/${slug}` sent readers
// to a 404 (guide sub-categories) or a redirect (`/tech`). Only the sections
// below exist, so everything else falls back to the all-articles list.

export interface ArticleCategory {
  name?: string;
  slug?: string;
  parent?: { node?: { slug?: string } | null } | null;
}

export interface SectionLink {
  label: string;
  href: string;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
};

// WPGraphQL returns term names HTML-encoded ("Mario &amp; Luigi").
export function decodeEntities(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (match, dec, hex, named) => {
    if (dec || hex) {
      const code = dec ? parseInt(dec, 10) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[String(named).toLowerCase()] ?? match;
  });
}

/** The single best section link for an article, given ALL of its categories.
 *  Priority: guide sub-category > guides > reviews > news/technology > all articles. */
export function categoryHref(categories: ArticleCategory[] | null | undefined): SectionLink {
  const list = (categories || []).filter((c): c is ArticleCategory => Boolean(c?.slug));
  const parentOf = (c: ArticleCategory) => c.parent?.node?.slug;

  // A per-game guide category is the most specific page: /guides/<category>.
  const guideChild = list.find((c) => parentOf(c) === 'gaming-guide');
  if (guideChild) {
    const name = decodeEntities(guideChild.name || '').trim();
    // Same rule as the /guides/[slug] page title: "Zelda Guide" -> "Zelda".
    const label = name.replace(/\s+guide$/i, '').trim() || name || guideChild.slug!;
    return { label, href: `/guides/${guideChild.slug}` };
  }

  const has = (slug: string) => list.some((c) => c.slug === slug);
  if (has('gaming-guide')) return { label: t('nav.guides'), href: '/guides' };
  if (has('reviews')) return { label: t('nav.reviews'), href: '/reviews' };

  // News and technology share a tier: the first one in the post's own order wins.
  const topic = list.find((c) => c.slug === 'gaming' || c.slug === 'tech' || parentOf(c) === 'tech');
  if (topic?.slug === 'gaming') return { label: t('nav.news'), href: '/gaming' };
  if (topic) return { label: t('nav.technology'), href: '/technology' };

  return { label: t('nav.allArticles'), href: '/articles' };
}

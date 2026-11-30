import siteConfig from './siteConfig';
import { t } from './i18n';

/** The listing pages built on SectionPage. */
export type SectionKey = 'articles' | 'gaming' | 'reviews' | 'guides' | 'technology';

const PATH: Record<SectionKey, string> = {
  articles: '/articles',
  gaming: '/gaming',
  reviews: '/reviews',
  guides: '/guides',
  technology: '/technology',
};

// WordPress category (slug) behind each section. The GraphQL `categoryName`
// filter and the REST category filter both include child categories, so these
// are the same sets of posts. null = every post.
const CATEGORY_SLUG: Record<SectionKey, string | null> = {
  articles: null,
  gaming: 'gaming',
  reviews: 'reviews',
  guides: 'gaming-guide',
  technology: 'tech',
};

// How each section is named in the menu (and so in breadcrumbs).
const LABEL_KEY: Record<SectionKey, string> = {
  articles: 'seoSections.articlesCrumb',
  gaming: 'nav.news',
  reviews: 'nav.reviews',
  guides: 'nav.guides',
  technology: 'nav.technology',
};

/** Address of page `page` of a listing: page 1 is the root itself. */
export function pagePath(basePath: string, page: number): string {
  return page <= 1 ? basePath : `${basePath}/page/${page}`;
}

/** Everything a listing page says about itself, in the site language. */
export function sectionInfo(key: SectionKey) {
  return {
    key,
    path: PATH[key],
    categorySlug: CATEGORY_SLUG[key],
    /** Short name, as in the menu */
    label: t(LABEL_KEY[key]),
    /** Search-result title and structured-data name */
    title: t(`seoSections.${key}Title`),
    description: t(`seoSections.${key}Description`, { name: siteConfig.name }),
  };
}

/** The per-game guide pages: "Elden Ring Guide" is listed as "Elden Ring". */
export function gameNameFromCategory(categoryName: string): string {
  return categoryName.replace(/\s+guide$/i, '').trim() || categoryName;
}

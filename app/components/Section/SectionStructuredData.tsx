import siteConfig from '../../lib/siteConfig';
import { absoluteUrl, WEBSITE_ID } from '../../lib/seo';
import { breadcrumbJsonLd } from '../../lib/jsonld';
import { t } from '../../lib/i18n';

export interface StructuredLink {
  name: string;
  path: string;
}

interface SectionStructuredDataProps {
  /** Name and description of this page, in the site language */
  name: string;
  description: string;
  /** Address of this page, e.g. "/reviews" or "/reviews/page/2" */
  path: string;
  /** Trail below Home, ending with this page: [{ Reviews, /reviews }] */
  crumbs: StructuredLink[];
  /** Posts listed on this page, newest first */
  posts: { title: string; slug: string }[];
  /** Category pages listed before the posts (e.g. one per game under Guides) */
  links?: StructuredLink[];
  /** Items listed on earlier pages, so positions keep counting across pages */
  offset?: number;
}

// "<" is escaped so a post title can never close the script tag early.
const json = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/**
 * What search engines read on a section listing: the page is a collection of
 * posts (and, for guides, of game pages), and it sits in a trail back home.
 * One shape for every section, so none of them can drift from the others.
 */
export default function SectionStructuredData({
  name,
  description,
  path,
  crumbs,
  posts,
  links = [],
  offset = 0,
}: SectionStructuredDataProps) {
  const items = [
    ...links.map((link) => ({ name: link.name, url: absoluteUrl(link.path) })),
    ...posts.map((post) => ({ name: post.title, url: absoluteUrl(`/${post.slug}`) })),
  ];

  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url: absoluteUrl(path),
    inLanguage: siteConfig.lang,
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((item, index) => ({
        '@type': 'ListItem',
        position: offset + index + 1,
        url: item.url,
        name: item.name,
      })),
    },
  };

  const breadcrumb = breadcrumbJsonLd([{ name: t('breadcrumb.home'), path: '/' }, ...crumbs]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json(collection) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json(breadcrumb) }} />
    </>
  );
}

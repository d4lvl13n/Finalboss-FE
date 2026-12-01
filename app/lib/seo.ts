import { Metadata } from 'next';
import siteConfig, { intlLocale } from './siteConfig';

const DEFAULT_OG_IMAGE = `${siteConfig.url}${siteConfig.ogImagePath}`;

// One identity for the whole site in structured data. Pages refer to the
// publisher and the website by these ids instead of re-describing them, so
// Google reads one organization, not one per page. Declared in app/layout.tsx.
export const ORGANIZATION_ID = `${siteConfig.url}/#organization`;
export const WEBSITE_ID = `${siteConfig.url}/#website`;
export const publisherRef = { '@id': ORGANIZATION_ID } as const;
export const FOUNDING_YEAR = '2016';

// Site-wide robots rules, declared in app/layout.tsx. Next.js replaces (does
// not merge) the layout's robots when a page sets its own, so buildPageMetadata
// re-applies these under any page-specific index/follow choice.
export const DEFAULT_ROBOTS = {
  index: true,
  follow: true,
  'max-image-preview': 'large',
  'max-snippet': -1,
  'max-video-preview': -1,
} as const;

// The English and French sites share their page addresses: /guides on
// finalboss.io is /guides on www.finalboss.fr, translated. hreflang links tell
// search engines which language each one serves. Only emitted on these two
// production hosts, never on previews or other tenants of this codebase.
const LANGUAGE_SITES = { en: 'https://finalboss.io', fr: 'https://www.finalboss.fr' } as const;

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

const isLanguagePair = Object.values(LANGUAGE_SITES).some(
  (origin) => hostnameOf(origin) === hostnameOf(siteConfig.url),
);

/** hreflang alternates for a path that exists, translated, on both sites. */
export function languageAlternates(path: string): Record<string, string> | undefined {
  if (!isLanguagePair) return undefined;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return {
    en: `${LANGUAGE_SITES.en}${clean}`,
    fr: `${LANGUAGE_SITES.fr}${clean}`,
    'x-default': `${LANGUAGE_SITES.en}${clean}`,
  };
}

// The root layout appends " | <site name>" to every page title. A title that
// already ends with the brand would show it twice in search results. Only the
// exact brand is removed: a video titled "Silksong – Final Boss" keeps its words.
const escapedSiteName = siteConfig.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BRAND_SUFFIX = new RegExp(`\\s*[|\\-–—]\\s*(?:FinalBoss\\.(?:io|fr)|${escapedSiteName})\\s*$`, 'i');

export function stripBrandSuffix(title: string): string {
  return title.replace(BRAND_SUFFIX, '').trim() || title;
}

export function absoluteUrl(path: string | undefined): string {
  if (!path) return siteConfig.url;
  if (path.startsWith('http')) return path;
  return `${siteConfig.url}${path.startsWith('/') ? path : `/${path}`}`;
}

type PageMetadataOptions = {
  title: string;
  description: string;
  path?: string;
  image?: string;
  imageWidth?: number;
  imageHeight?: number;
  type?: 'website' | 'article' | 'video.other';
  publishedTime?: string;
  modifiedTime?: string;
  keywords?: string[];
  robots?: Metadata['robots'];
  /** Set when the same path exists, translated, on the other language site. */
  translated?: boolean;
};

export function buildPageMetadata({
  title: rawTitle,
  description,
  path = '/',
  image = DEFAULT_OG_IMAGE,
  imageWidth,
  imageHeight,
  type = 'website',
  publishedTime,
  modifiedTime,
  keywords,
  robots,
  translated = false,
}: PageMetadataOptions): Metadata {
  const title = stripBrandSuffix(rawTitle);
  const url = absoluteUrl(path);
  const imageUrl = absoluteUrl(image);
  const languages = translated ? languageAlternates(path) : undefined;
  const ogImage: { url: string; secureUrl?: string; width?: number; height?: number } = { url: imageUrl };
  if (imageUrl.startsWith('https://')) ogImage.secureUrl = imageUrl;
  if (imageWidth) ogImage.width = imageWidth;
  if (imageHeight) ogImage.height = imageHeight;
  // The default OG image has known dimensions — always declare them so
  // Discover/social scrapers get an explicit large-image signal.
  if (!imageWidth && !imageHeight && imageUrl === DEFAULT_OG_IMAGE) {
    ogImage.width = 1792;
    ogImage.height = 1024;
  }
  return {
    title,
    description,
    alternates: {
      canonical: url,
      ...(languages ? { languages } : {}),
    },
    ...(keywords?.length ? { keywords } : {}),
    ...(robots
      ? { robots: typeof robots === 'string' ? robots : { ...DEFAULT_ROBOTS, ...robots } }
      : {}),
    openGraph: {
      title,
      description,
      url,
      siteName: siteConfig.siteName,
      locale: intlLocale,
      type,
      images: [ogImage],
      ...(publishedTime && { publishedTime }),
      ...(modifiedTime && { modifiedTime }),
    },
    twitter: {
      card: 'summary_large_image',
      site: siteConfig.twitterHandle,
      title,
      description,
      images: [imageUrl],
    },
  };
}

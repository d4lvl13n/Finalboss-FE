import './globals.css';
import './styles/site.css';
import { Dela_Gothic_One, Instrument_Sans } from 'next/font/google';
import { ReactNode } from 'react';
import type { Metadata } from 'next';
import Script from 'next/script';
import RouteLoader from './components/RouteLoader';
import { Analytics } from '@vercel/analytics/next';
import { SearchProvider } from './components/Search/SearchContext';
import SearchOverlayLazy from './components/Search/SearchOverlayLazy';
import LeadCaptureManager from './components/LeadCapture/LeadCaptureManager';
import AdScriptLoader from './components/AdSense/AdScriptLoader';
import { ENABLE_AUTO_ADS } from './lib/adsConfig';
import BackToTop from './components/BackToTop';
import GAPageviews from './components/GAPageviews';
import MetaPixel from './components/MetaPixel';
import siteConfig, { intlLocale } from './lib/siteConfig';
import { FOUNDING_YEAR, ORGANIZATION_ID, WEBSITE_ID, publisherRef } from './lib/seo';

// Two families for the whole site, self-hosted by next/font (no request to
// Google at runtime). Body text is the variable Instrument Sans; display is
// Dela Gothic One, used for page and section titles only.
// Do NOT add Pixelify Sans via next/font/google: Google serves it from
// extension-less "kit" URLs and the production build fails in the font loader.
const bodyFont = Instrument_Sans({
  subsets: ['latin'],
  display: 'swap',
  preload: true,
  variable: '--font-body',
});

const headingFont = Dela_Gothic_One({
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
  preload: true,
  variable: '--font-heading',
});

// The site's identity, declared once. Every other page refers to these by @id
// (publisherRef in lib/seo) rather than re-describing the organization.
const websiteStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: siteConfig.name,
  url: siteConfig.url,
  inLanguage: siteConfig.lang,
  publisher: publisherRef,
  potentialAction: {
    '@type': 'SearchAction',
    target: `${siteConfig.url}/search?q={search_term_string}`,
    'query-input': 'required name=search_term_string',
  },
};

const organizationStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'NewsMediaOrganization',
  '@id': ORGANIZATION_ID,
  name: siteConfig.name,
  url: siteConfig.url,
  foundingDate: FOUNDING_YEAR,
  // Square and above Google's 112px minimum (the header logo is 272x90).
  logo: {
    '@type': 'ImageObject',
    url: `${siteConfig.url}/images/finalboss-logo-512.png`,
    width: 512,
    height: 512,
  },
  sameAs: [
    siteConfig.socialLinks.twitter,
    siteConfig.socialLinks.facebook,
    siteConfig.socialLinks.instagram,
    siteConfig.socialLinks.youtube,
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} - ${siteConfig.tagline}`,
    template: siteConfig.titleTemplate,
  },
  description: siteConfig.description,
  openGraph: {
    type: 'website',
    siteName: siteConfig.siteName,
    locale: intlLocale,
  },
  twitter: {
    card: 'summary_large_image',
  },
  robots: {
    index: true,
    follow: true,
    'max-image-preview': 'large',
    'max-snippet': -1,
    'max-video-preview': -1,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={siteConfig.lang} className={`${bodyFont.variable} ${headingFont.variable}`}>
      <head>
        {/* Preconnects for third-parties to reduce connection latency */}
        <link rel="preconnect" href={siteConfig.wordpressUrl} crossOrigin="anonymous" />
        <link rel="preconnect" href="https://www.googletagmanager.com" />
        <link rel="preconnect" href="https://scripts.scriptwrapper.com" crossOrigin="anonymous" />
        {/* Mediavine's ad exchange: Lighthouse measured ~90 ms saved on LCP. The
            unused hints removed here (googleapis, googlesyndication, ytimg,
            google-analytics) each opened a connection no page was using. */}
        <link rel="preconnect" href="https://exchange.journeymv.com" crossOrigin="anonymous" />
        <link rel="alternate" type="application/rss+xml" title={`${siteConfig.name} Articles`} href={`${siteConfig.url}/feeds/articles`} />
        <link rel="alternate" type="application/rss+xml" title={`${siteConfig.name} Reviews`} href={`${siteConfig.url}/feeds/reviews`} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteStructuredData) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationStructuredData) }}
        />
        {/* Mediavine script wrapper — must stay a plain async <script> in <head>,
            verbatim per Mediavine install instructions (incl. data-noptimize/data-cfasync). */}
        <script
          type="text/javascript"
          async
          data-noptimize="1"
          data-cfasync="false"
          src="https://scripts.scriptwrapper.com/tags/1fed7165-e8a7-4e1b-903f-79a0bbece5f6.js"
        />

        {siteConfig.siteVerification && (
          <meta name="google-site-verification" content={siteConfig.siteVerification} />
        )}

        {/* Google Analytics (gtag.js).
            The initial pageview fires here via gtag's default send_page_view,
            capturing the FULL page_location (query string intact) + document.referrer,
            so organic/paid source attribution is preserved. Do NOT set page_path here:
            overriding it with window.location.pathname drops the query string (utm/gclid)
            and collapses attribution to (direct). SPA route-change pageviews are sent by
            the GAPageviews component below. */}
        {siteConfig.analyticsId && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${siteConfig.analyticsId}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){window.dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${siteConfig.analyticsId}', { transport_type: 'beacon' });
            `}
            </Script>
          </>
        )}

      </head>
      <body className="font-body overflow-x-clip w-full">
        <div id="__content" className="overflow-x-clip w-full">
          <span id="top" />
          <SearchProvider>
            <RouteLoader />
            <LeadCaptureManager />
            {children}
            <SearchOverlayLazy />
            <BackToTop />
          </SearchProvider>
        </div>
        <AdScriptLoader enableAutoAds={ENABLE_AUTO_ADS} />
        {siteConfig.analyticsId && <GAPageviews gaId={siteConfig.analyticsId} />}
        {siteConfig.metaPixelId && <MetaPixel pixelId={siteConfig.metaPixelId} />}
        <Analytics />
      </body>
    </html>
  );
}

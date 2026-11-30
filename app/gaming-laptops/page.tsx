// Gaming Laptops — section index. Lists every family from the dataset.
// Brand/category/"best" hubs come next; this is the navigable root + the
// breadcrumb target for product pages. Static + ISR.

import { Metadata } from 'next';
import Link from 'next/link';
import Header from '@/app/components/Header';
import { t } from '../lib/i18n';
import Footer from '@/app/components/Footer';
import { buildPageMetadata, absoluteUrl, WEBSITE_ID } from '@/app/lib/seo';
import { breadcrumbJsonLd } from '@/app/lib/jsonld';
import LaptopCard from '@/app/components/laptops/LaptopCard';
import { getAllFamilies, allBrands } from '@/app/lib/laptops/queries';
import { listSpecCategories, listCollections, categoryChipLabel } from '@/app/lib/laptops/categories';

export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: 'Gaming Laptops 2026: Specs, Prices & Reviews',
  description:
    'Every 2026 gaming laptop in one place — RTX 5050 to RTX 5090, with specs, configurations, reliability notes and pricing. Compiled from manufacturer specs and independent reviews.',
  path: '/gaming-laptops',
});

export default function GamingLaptopsIndex() {
  const families = getAllFamilies()
    .slice()
    .sort((a, b) => a.manufacturer.localeCompare(b.manufacturer) || a.name.localeCompare(b.name));
  const brands = allBrands();
  const specCats = listSpecCategories();
  const collections = listCollections();

  // The section as a collection of product pages, and its place in the site.
  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t('boss.laptopsTitle'),
    url: absoluteUrl('/gaming-laptops'),
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: families.length,
      itemListElement: families.map((item, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: item.name,
        url: absoluteUrl(`/gaming-laptops/${item.slug}`),
      })),
    },
  };
  const breadcrumb = breadcrumbJsonLd([
    { name: t('breadcrumb.home'), path: '/' },
    { name: t('boss.laptopsTitle'), path: '/gaming-laptops' },
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <Header />
      <main className="min-h-screen bg-gray-950 text-gray-100">
        <div className="mx-auto max-w-6xl px-4 pb-12 pt-24">
          <header className="fb-hero-inline">
            <h1>{t('boss.laptopsTitle')}</h1>
            <p>
              {families.length} laptop families with full specs, configurations, reliability notes and
              where-to-buy links — from budget RTX 5050 machines to RTX 5090 flagships.
            </p>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <Link href="/gaming-laptops/guides" className="font-semibold text-amber-400 hover:text-amber-300">
                Buying guides →
              </Link>
              <Link href="/gaming-laptops/glossary" className="font-semibold text-amber-400 hover:text-amber-300">
                Glossary →
              </Link>
              <Link href="/gaming-laptops/methodology" className="text-gray-400 hover:text-gray-300">
                How we research →
              </Link>
            </div>
          </header>

          {/* Browse by category */}
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Browse by category</h2>
            <div className="flex flex-wrap gap-2">
              {specCats.map((c) => (
                <Link
                  key={c.slug}
                  href={`/gaming-laptops/best/${c.slug}`}
                  className="rounded-full border border-gray-700 bg-gray-900 px-3 py-1.5 text-sm text-gray-300 hover:border-gray-600 hover:text-white"
                >
                  {categoryChipLabel(c.title)} <span className="text-gray-500">({c.count})</span>
                </Link>
              ))}
            </div>
          </section>

          {/* Browse by need */}
          <section className="mb-8">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Browse by need</h2>
            <div className="flex flex-wrap gap-2">
              {collections.map((c) => (
                <Link
                  key={c.slug}
                  href={`/gaming-laptops/best/${c.slug}`}
                  className="rounded-full border border-gray-700 bg-gray-900 px-3 py-1.5 text-sm text-gray-300 hover:border-gray-600 hover:text-white"
                >
                  {categoryChipLabel(c.title)} <span className="text-gray-500">({c.count})</span>
                </Link>
              ))}
            </div>
          </section>

          {/* Browse by brand */}
          <section className="mb-10">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Browse by brand</h2>
            <div className="flex flex-wrap gap-2">
              {brands.map((b) => (
                <Link
                  key={b.slug}
                  href={`/gaming-laptops/brands/${b.slug}`}
                  className="rounded-full border border-gray-700 bg-gray-900 px-3 py-1.5 text-sm text-gray-300 hover:border-gray-600 hover:text-white"
                >
                  {b.name} <span className="text-gray-500">({b.count})</span>
                </Link>
              ))}
            </div>
          </section>

          <h2 className="mb-4 text-xl font-bold text-white">All models</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {families.map((f) => (
              <LaptopCard key={f.slug} family={f} />
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}

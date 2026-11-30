import Header from '../components/Header';
import Footer from '../components/Footer';
import { Suspense } from 'react';
import SearchPageClient from '../components/Search/SearchPageClient';
import { buildPageMetadata } from '../lib/seo';
import siteConfig from '../lib/siteConfig';
import { t } from '../lib/i18n';

type SearchPageProps = {
  searchParams: {
    q?: string;
  };
};

export async function generateMetadata({ searchParams }: SearchPageProps) {
  const query = searchParams.q?.trim();
  const title = query ? t('search.pageTitle', { query }) : t('search.title');
  const description = query
    ? t('seoPeople.search.resultsDescription', { query, name: siteConfig.name })
    : t('seoPeople.search.description', { name: siteConfig.name });

  return buildPageMetadata({
    title,
    description,
    path: '/search',
    robots: {
      index: false,
      follow: true,
    },
  });
}

export default function SearchResultsPage() {
  return (
    <>
      <Header />
      <Suspense fallback={<div className="text-center text-gray-400 mt-12">{t('search.searching')}</div>}>
        <SearchPageClient />
      </Suspense>
      <Footer />
    </>
  );
} 
 

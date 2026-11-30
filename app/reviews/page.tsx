import SectionPage from '../components/Section/SectionPage';
import ReviewsStructuredData from '../components/Reviews/ReviewsStructuredData';
import { fetchSectionPosts } from '../lib/sectionPosts';
import { buildPageMetadata } from '../lib/seo';
import siteConfig from '../lib/siteConfig';
import { t } from '../lib/i18n';
import { sectionInfo } from '../lib/sections';

export const revalidate = 3600;

export async function generateMetadata() {
  const section = sectionInfo('reviews');
  return buildPageMetadata({
    title: section.title,
    description: section.description,
    path: section.path,
    translated: true,
  });
}

export default async function ReviewsPage() {
  const section = sectionInfo('reviews');
  // Throws on a backend failure: an error (retried by crawlers) is better than
  // caching an empty reviews page for an hour.
  const data = await fetchSectionPosts('Reviews');

  return (
    <SectionPage
      title={t('review.title')}
      description={t('review.description', { name: siteConfig.name })}
      data={data}
      categoryName="Reviews"
      olderHref={data.hasNextPage ? `${section.path}/page/2` : undefined}
      olderLabel={t('boss.older')}
    >
      <ReviewsStructuredData reviews={data.posts} />
    </SectionPage>
  );
}

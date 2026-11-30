import { buildPageMetadata } from '../lib/seo';
import { t } from '../lib/i18n';
import { sectionInfo } from '../lib/sections';
import SectionPage from '../components/Section/SectionPage';
import SectionStructuredData from '../components/Section/SectionStructuredData';
import { fetchSectionPosts } from '../lib/sectionPosts';

// The publish/update cron invalidates this listing every five minutes when needed.
// An hourly fallback avoids rebuilding it every minute just because it is visited.
export const revalidate = 3600;

export async function generateMetadata() {
  const section = sectionInfo('articles');
  return buildPageMetadata({
    title: section.title,
    description: section.description,
    path: section.path,
    translated: true,
  });
}

export default async function AllArticlesPage() {
  const section = sectionInfo('articles');
  // Throws on a backend failure: an error (retried by crawlers) is better than
  // caching an empty listing for an hour.
  const data = await fetchSectionPosts(null);

  return (
    <SectionPage
      title={t('nav.allArticles')}
      description={t('boss.newsIntro')}
      data={data}
      categoryName={null}
      olderHref={data.hasNextPage ? `${section.path}/page/2` : undefined}
      olderLabel={t('boss.older')}
    >
      <SectionStructuredData
        name={section.title}
        description={section.description}
        path={section.path}
        crumbs={[{ name: section.label, path: section.path }]}
        posts={data.posts}
      />
    </SectionPage>
  );
}

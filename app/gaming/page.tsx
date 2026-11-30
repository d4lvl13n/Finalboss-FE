import SectionPage from '../components/Section/SectionPage';
import SectionStructuredData from '../components/Section/SectionStructuredData';
import { fetchSectionPosts } from '../lib/sectionPosts';
import { buildPageMetadata } from '../lib/seo';
import { t } from '../lib/i18n';
import { sectionInfo } from '../lib/sections';

export const revalidate = 3600;

export async function generateMetadata() {
  const section = sectionInfo('gaming');
  return buildPageMetadata({
    title: section.title,
    description: section.description,
    path: section.path,
    translated: true,
  });
}

export default async function GamingPage() {
  const section = sectionInfo('gaming');
  const data = await fetchSectionPosts('Gaming');
  return (
    <SectionPage
      title={t('nav.news')}
      description={t('boss.newsIntro')}
      data={data}
      categoryName="Gaming"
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

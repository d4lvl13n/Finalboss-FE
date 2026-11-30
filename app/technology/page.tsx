import SectionPage from '../components/Section/SectionPage';
import TechnologyStructuredData from '../components/TechnologyStructuredData';
import { fetchSectionPosts } from '../lib/sectionPosts';
import { buildPageMetadata } from '../lib/seo';
import { t } from '../lib/i18n';
import { sectionInfo } from '../lib/sections';

export const revalidate = 3600;

export async function generateMetadata() {
  const section = sectionInfo('technology');
  return buildPageMetadata({
    title: section.title,
    description: section.description,
    path: section.path,
    translated: true,
  });
}

export default async function TechnologyPage() {
  const section = sectionInfo('technology');
  const data = await fetchSectionPosts('Tech');

  return (
    <SectionPage
      title={t('tech.title')}
      description={t('tech.description')}
      data={data}
      categoryName="Tech"
      olderHref={data.hasNextPage ? `${section.path}/page/2` : undefined}
      olderLabel={t('boss.older')}
    >
      <TechnologyStructuredData articles={data.posts} />
    </SectionPage>
  );
}

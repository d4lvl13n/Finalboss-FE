import SectionPage from '../components/Section/SectionPage';
import GuidesStructuredData from '../components/Guides/GuidesStructuredData';
import { GET_GUIDE_CATEGORIES_AND_POSTS } from '../lib/queries/getGuideCategories';
import client from '../lib/apolloClient';
import { fetchSectionPosts } from '../lib/sectionPosts';
import { buildPageMetadata } from '../lib/seo';
import { t } from '../lib/i18n';
import { decodeEntities } from '../lib/categoryHref';
import { gameNameFromCategory, sectionInfo } from '../lib/sections';

export const revalidate = 3600;

export async function generateMetadata() {
  const section = sectionInfo('guides');
  return buildPageMetadata({
    title: section.title,
    description: section.description,
    path: section.path,
    translated: true,
  });
}

interface GuideCategory {
  id: string;
  name: string;
  slug: string;
  posts?: { nodes?: unknown[] };
}

// The category tree is the heavy part of this query on the WordPress side (it
// has crashed PHP at high post counts). Ask it for a single post: the guides
// themselves come from the shared section query. A failure here only hides the
// "by game" links, it never fails the page.
async function getGuideCategories(): Promise<GuideCategory[]> {
  try {
    const { data } = await client.query({
      query: GET_GUIDE_CATEGORIES_AND_POSTS,
      variables: { first: 1, after: null },
      fetchPolicy: 'no-cache',
    });
    const children: GuideCategory[] = data?.categories?.nodes?.[0]?.children?.nodes ?? [];
    // A game with no guide yet is an empty page: do not link to it.
    return children.filter((category) => (category.posts?.nodes?.length ?? 0) > 0);
  } catch {
    return [];
  }
}

export default async function GuidesPage() {
  const section = sectionInfo('guides');
  const [data, subcategories] = await Promise.all([fetchSectionPosts('gaming-guide'), getGuideCategories()]);

  return (
    <SectionPage
      title={t('guide.title')}
      description={t('guide.description')}
      data={data}
      categoryName="gaming-guide"
      chips={subcategories.map((c) => ({
        name: gameNameFromCategory(decodeEntities(c.name)),
        href: `${section.path}/${c.slug}`,
      }))}
      chipsLabel={t('boss.guidesByGame')}
      olderHref={data.hasNextPage ? `${section.path}/page/2` : undefined}
      olderLabel={t('boss.older')}
    >
      <GuidesStructuredData categories={subcategories} guides={data.posts} />
    </SectionPage>
  );
}

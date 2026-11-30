import SectionPage from '../../components/Section/SectionPage';
import SectionStructuredData from '../../components/Section/SectionStructuredData';
import type { SectionPost } from '../../lib/sectionQuery';
import client from '../../lib/apolloClient';
import { GET_SUBCATEGORY_ARTICLES } from '../../lib/queries/getSubcategoryArticles';
import { buildPageMetadata } from '../../lib/seo';
import { t } from '../../lib/i18n';
import { decodeEntities } from '../../lib/categoryHref';
import { gameNameFromCategory, sectionInfo } from '../../lib/sections';
import { cache } from 'react';
import { permanentRedirect } from 'next/navigation';

interface GuideCategoryProps {
  params: { slug: string };
}

const getCategory = cache(async (slug: string) => {
  const { data, errors } = await client.query({
    query: GET_SUBCATEGORY_ARTICLES,
    variables: { categorySlug: slug, first: 24, after: null },
    fetchPolicy: 'no-cache',
  });
  if (errors?.length || !data?.posts || !data?.categories) throw new Error('Failed to fetch guide category');
  const category = data.categories.nodes[0];
  // Resolve the category before streaming metadata. Old /guides/article-slug
  // addresses still receive an HTTP redirect to their canonical article URL.
  if (!category || category.parent?.node?.slug !== 'gaming-guide') permanentRedirect(`/${slug}`);
  return { title: gameNameFromCategory(decodeEntities(category.name)), posts: data.posts };
});

export async function generateMetadata({ params }: GuideCategoryProps) {
  const { title: game } = await getCategory(params.slug);
  // Not marked as translated: the set of games differs between the two sites,
  // so /guides/<game> has no counterpart to point at.
  return buildPageMetadata({
    title: t('seoSections.guideGameTitle', { game }),
    description: t('seoSections.guideGameDescription', { game }),
    path: `/guides/${params.slug}`,
    // No robots override: the site default is already "index, follow" and also
    // carries max-image-preview:large, which an override would drop.
  });
}

export const revalidate = 3600;
export const dynamic = 'force-static';

export default async function GuideCategoryPage({ params }: GuideCategoryProps) {
  const section = sectionInfo('guides');
  const { title: game, posts } = await getCategory(params.slug);
  const initialArticles: SectionPost[] = posts.nodes;
  const path = `${section.path}/${params.slug}`;
  const hasNextPage = Boolean(posts.pageInfo?.hasNextPage);
  const pageTitle = t('seoSections.guideGameTitle', { game });

  return (
    <SectionPage
      title={`${t('nav.guides')}: ${game}`}
      description={t('guide.description')}
      data={{
        posts: initialArticles,
        hasNextPage,
        endCursor: posts.pageInfo?.endCursor ?? null,
      }}
      // WordPress accepts the category slug here, so "load more" stays inside this game
      categoryName={params.slug}
      chips={[{ name: t('guide.allGuides'), href: section.path }]}
      olderHref={hasNextPage ? `${path}/page/2` : undefined}
      olderLabel={t('boss.older')}
    >
      <SectionStructuredData
        name={pageTitle}
        description={t('seoSections.guideGameDescription', { game })}
        path={path}
        crumbs={[
          { name: section.label, path: section.path },
          { name: pageTitle, path },
        ]}
        posts={initialArticles}
      />
    </SectionPage>
  );
}

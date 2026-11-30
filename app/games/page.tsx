import { Suspense } from 'react';
import PageHero from '../components/PageHero';
import { t } from '../lib/i18n';
import Header from '../components/Header';
import Footer from '../components/Footer';
import { GameSearch } from '../components/GameSearch';
import GamesIndexClient from '../components/GamesIndexClient';
import UpcomingGamesCalendar from '../components/UpcomingGamesCalendar';
import SectionStructuredData from '../components/Section/SectionStructuredData';
import { buildPageMetadata } from '../lib/seo';
import client from '../lib/apolloClient';
import { GET_GAME_TAGS_FOR_INDEX } from '../lib/queries/gameQueries';
import { REDIRECTED_GAME_SLUGS } from '../lib/redirectedGameSlugs';
import TotkBuildsBanner from '../components/totk-builds/TotkBuildsBanner';
import TotkRecipesBanner from '../components/totk-recipes/TotkRecipesBanner';

const GAME_INDEX_LIMIT = 60;

export async function generateMetadata() {
  return buildPageMetadata({
    title: t('seoSections.gamesTitle'),
    description: t('seoSections.gamesDescription'),
    path: '/games',
    translated: true,
  });
}

export const revalidate = 3600;

async function fetchGameTagsForIndex() {
  try {
    // The query only returns tags that have at least one article. Ask for a few
    // more than we show: the redirecting slugs are dropped below, and the list
    // should still hold about GAME_INDEX_LIMIT games.
    const { data } = await client.query({
      query: GET_GAME_TAGS_FOR_INDEX,
      variables: { first: GAME_INDEX_LIMIT + REDIRECTED_GAME_SLUGS.size, after: null },
      fetchPolicy: 'no-cache',
    });
    const nodes: { name: string; slug: string; igdbData?: string | null }[] = data?.gameTags?.nodes ?? [];
    return {
      nodes: nodes.filter((tag) => !REDIRECTED_GAME_SLUGS.has(tag.slug)),
      pageInfo: data?.gameTags?.pageInfo ?? { hasNextPage: false, endCursor: null },
    };
  } catch (error) {
    console.error('Failed to fetch game tags for index:', error);
    return {
      nodes: [],
      pageInfo: { hasNextPage: false, endCursor: null },
    };
  }
}

export default async function GamesPage() {
  const { nodes: gameTags, pageInfo } = await fetchGameTagsForIndex();
  return (
    <>
      <Header />
      <main className="min-h-screen bg-gray-900 pb-24">
        <PageHero title={t('boss.gamesTitle')} />
        <div className="container mx-auto px-4 pt-10">
          <Suspense
            fallback={
              <div className="h-48 bg-gray-800 rounded-2xl animate-pulse" />
            }
          >
            <GameSearch />
          </Suspense>

          <Suspense
            fallback={<div className="mt-16 h-[640px] rounded-3xl bg-gray-800/60 animate-pulse" />}
          >
            <UpcomingGamesCalendar
              limit={14}
              title="Release Calendar"
              description="An editorial-style release board built from IGDB, ordered by the next upcoming ship date so major launches are easy to scan."
            />
          </Suspense>

          <div className="my-12 space-y-5"><TotkBuildsBanner /><TotkRecipesBanner /></div>

          <GamesIndexClient
            initialTags={gameTags}
            initialPageInfo={pageInfo}
            pageSize={GAME_INDEX_LIMIT}
          />
        </div>
      </main>
      <SectionStructuredData
        name={t('seoSections.gamesTitle')}
        description={t('seoSections.gamesDescription')}
        path="/games"
        crumbs={[{ name: t('boss.gamesTitle'), path: '/games' }]}
        links={gameTags.map((tag) => ({ name: tag.name, path: `/game/${tag.slug}` }))}
        posts={[]}
      />
      <Footer />
    </>
  );
}

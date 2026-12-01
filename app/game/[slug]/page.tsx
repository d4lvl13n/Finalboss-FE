import { getGameDetails as igdbGetGameDetails } from '@/app/lib/igdb-server';
import { GameDetails } from '@/app/components/GameDetails';
import Header from '@/app/components/Header';
import Footer from '@/app/components/Footer';
import { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import client from '@/app/lib/apolloClient';
import { CREATE_GAME_TAG_WITH_META, GET_GAME_TAG_BY_SLUG, GET_GAME_TAG_WITH_POSTS } from '@/app/lib/queries/gameQueries';
import { absoluteUrl, buildPageMetadata } from '@/app/lib/seo';
import { IGDBGame } from '@/app/types/igdb';
import { fetchAllGameTags } from '@/app/lib/fetchAllGameTags';
import siteConfig from '@/app/lib/siteConfig';
import { breadcrumbJsonLd } from '@/app/lib/jsonld';
import { t } from '@/app/lib/i18n';
import { getGameHub, localGameSlugs, getLocalGameData } from '@/app/lib/game-hub/provider';
import GameplayHub, { buildGameplayJsonLd } from '@/app/components/game-hub/GameplayHub';
import Gta6Hub, { gta6HubCopy } from '@/app/components/game-hub/Gta6Hub';
import { fetchReadNextArticles, type HubArticle } from '@/app/lib/game-hub/related-articles';
import { igdbImage, getGamePage } from '@/app/lib/knowledge/client';
import TotkBuildsBanner from '@/app/components/totk-builds/TotkBuildsBanner';
import TotkRecipesBanner from '@/app/components/totk-recipes/TotkRecipesBanner';
import { TOTK_GAME_SLUG } from '@/app/lib/totk-builds/types';
import TotkGuideExplorer from '@/app/components/totk-guides/TotkGuideExplorer';
import OotGuideExplorer from '@/app/components/oot-guides/OotGuideExplorer';
import { OOT_GAME_SLUG, OOT_GUIDE_CATEGORY, OOT_IGDB_ID } from '@/app/lib/oot-guides/types';
import { TOTK_GUIDE_CATEGORY } from '@/app/lib/totk-guides/types';
import WanderingSwordGuideExplorer from '@/app/components/wandering-sword-guides/WanderingSwordGuideExplorer';
import { WANDERING_GAME_SLUG, WANDERING_GUIDE_CATEGORY } from '@/app/lib/wandering-sword-guides/types';
import type { GameArticle } from '@/app/components/GameArticles';

interface Props {
  params: {
    slug: string;
  };
}

const baseUrl = siteConfig.url;

export const revalidate = 86400; // 24h — hub data is registry (refreshed on deploy) + Knowledge API; a day of staleness is fine and spares the WP backend long-tail regeneration load
const POSTS_PAGE_SIZE = 12;
const isGta6Hub = (slug: string) => slug === 'gta-6';

export async function generateStaticParams() {
  const gameTags = await fetchAllGameTags();
  const tagSlugs = gameTags.filter((tag) => tag.hasPosts).map((tag) => tag.slug);
  // Local blueprint hubs must prebuild even if nobody has searched them yet.
  const all = [...localGameSlugs(), ...tagSlugs];
  const seen = new Set<string>();
  return all.filter((slug) => (seen.has(slug) ? false : (seen.add(slug), true))).map((slug) => ({ slug }));
}

function slugifyGameTitle(title: string, igdbId?: number): string {
  if (igdbId === OOT_IGDB_ID) return OOT_GAME_SLUG;
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 200);
}

/**
 * Get a large OG image for a game. Prefers first screenshot at 1080p (1920px wide),
 * falls back to cover_url.
 */
function getGameOgImage(data: Record<string, unknown>): string | undefined {
  // Try first screenshot at 1080p size
  const screenshotsRaw = (data as { screenshots?: unknown }).screenshots;
  if (Array.isArray(screenshotsRaw) && screenshotsRaw.length > 0) {
    const first = screenshotsRaw[0];
    if (first && typeof first === 'object') {
      const imageId = (first as { image_id?: string }).image_id;
      if (typeof imageId === 'string') {
        return buildIgdbImageUrl(imageId, '1080p');
      }
    }
    // Already a URL string
    if (typeof first === 'string') return first;
  }
  // Fallback to cover
  const coverImageId = (data as { cover?: { image_id?: string } }).cover?.image_id;
  if (typeof coverImageId === 'string') {
    return buildIgdbImageUrl(coverImageId, '1080p');
  }
  return typeof data.cover_url === 'string' ? data.cover_url : undefined;
}

function stripHtml(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function hasRelatedPosts(gameTag: { posts?: { nodes?: unknown[] } }) {
  return Boolean(gameTag.posts?.nodes?.length);
}

function buildDescription(value: string | undefined): string {
  const cleaned = stripHtml(value);
  if (!cleaned) return '';
  return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
}

function buildVideoGameJsonLd(game: IGDBGame, canonicalUrl: string) {
  const platforms = game.platforms
    ?.map((platform) => (typeof platform === 'string' ? platform : platform.name))
    .filter(Boolean);

  return {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: game.name,
    ...(game.description ? { description: buildDescription(game.description) } : {}),
    ...(game.cover_url ? { image: absoluteUrl(game.cover_url) } : {}),
    url: canonicalUrl,
    inLanguage: siteConfig.lang,
    ...(game.release_date ? { datePublished: game.release_date } : {}),
    ...(platforms?.length ? { gamePlatform: platforms } : {}),
    ...(game.genres?.length ? { genre: game.genres } : {}),
    ...(typeof game.rating === 'number' && typeof game.rating_count === 'number' && game.rating_count > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Math.round(game.rating * 10) / 10,
            bestRating: 100,
            worstRating: 0,
            ratingCount: game.rating_count,
          },
        }
      : {}),
  };
}

/** Home > Games > this game, for every kind of page served from this route. */
function gameBreadcrumbJsonLd(name: string, slug: string) {
  return breadcrumbJsonLd([
    { name: t('breadcrumb.home'), path: '/' },
    { name: t('nav.games'), path: '/games' },
    { name, path: `/game/${slug}` },
  ]);
}

/**
 * The local hub builds its own two-step breadcrumb (Games > name, English only)
 * inside its graph. Swap it for the full, localized one so the page carries a
 * single BreadcrumbList.
 */
function localHubJsonLd(hub: NonNullable<Awaited<ReturnType<typeof getGameHub>>>, slug: string) {
  const ld = buildGameplayJsonLd(hub, slug) as Record<string, unknown>;
  const nodes = Array.isArray(ld['@graph']) ? (ld['@graph'] as Array<Record<string, unknown>>) : [];
  const crumb = Object.fromEntries(
    Object.entries(gameBreadcrumbJsonLd(hub.entity.canonicalName, slug)).filter(([key]) => key !== '@context'),
  );
  return { ...ld, '@graph': [...nodes.filter((node) => node['@type'] !== 'BreadcrumbList'), crumb] };
}

function parseIgdbData(raw: unknown): unknown | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function buildIgdbImageUrl(imageId: string, size: 'cover_big' | 'screenshot_big' | '1080p') {
  return `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;
}

function extractNamedList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (typeof entry === 'string') {
        return entry;
      }
      if (entry && typeof entry === 'object') {
        const name = (entry as { name?: string }).name;
        return typeof name === 'string' ? name : null;
      }
      return null;
    })
    .filter((entry): entry is string => Boolean(entry));
}

function extractCompanyNames(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => {
      if (typeof entry === 'string') {
        return entry;
      }
      if (entry && typeof entry === 'object') {
        const companyName = (entry as { company?: { name?: string } }).company?.name;
        if (typeof companyName === 'string') {
          return companyName;
        }
        const name = (entry as { name?: string }).name;
        return typeof name === 'string' ? name : null;
      }
      return null;
    })
    .filter((entry): entry is string => Boolean(entry));
}

function normalizeIgdbData(
  raw: unknown,
  fallbackName: string,
  fallbackDescription?: string | null,
  fallbackIgdbId?: string | null
): IGDBGame | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const data = raw as Record<string, unknown>;
  const name = typeof data.name === 'string' ? data.name : fallbackName;
  if (!name) {
    return null;
  }

  const coverImageId = (data as { cover?: { image_id?: string } }).cover?.image_id;
  const coverUrl = typeof data.cover_url === 'string'
    ? data.cover_url
    : typeof coverImageId === 'string'
      ? buildIgdbImageUrl(coverImageId, 'cover_big')
      : undefined;

  const screenshotsRaw = (data as { screenshots?: unknown }).screenshots;
  const screenshots = Array.isArray(screenshotsRaw)
    ? screenshotsRaw
        .map((screenshot) => {
          if (typeof screenshot === 'string') {
            return screenshot;
          }
          if (screenshot && typeof screenshot === 'object') {
            const imageId = (screenshot as { image_id?: string }).image_id;
            if (typeof imageId === 'string') {
              return buildIgdbImageUrl(imageId, 'screenshot_big');
            }
          }
          return null;
        })
        .filter((screenshot): screenshot is string => Boolean(screenshot))
    : undefined;

  const videosRaw = (data as { videos?: unknown }).videos;
  const videos = Array.isArray(videosRaw)
    ? videosRaw
        .map((video) => {
          if (!video || typeof video !== 'object') {
            return null;
          }
          const videoId = (video as { video_id?: string }).video_id;
          if (typeof videoId !== 'string') {
            return null;
          }
          const id = (video as { id?: number }).id ?? 0;
          const videoName = (video as { name?: string }).name ?? 'Trailer';
          return {
            id: typeof id === 'number' ? id : 0,
            name: typeof videoName === 'string' ? videoName : 'Trailer',
            video_id: videoId,
          };
        })
        .filter((video): video is { id: number; name: string; video_id: string } => Boolean(video))
    : undefined;

  const platformsRaw = (data as { platforms?: unknown }).platforms;
  const platforms = Array.isArray(platformsRaw)
    ? platformsRaw
        .map((platform) => {
          if (!platform || typeof platform !== 'object') {
            return null;
          }
          const id = (platform as { id?: number }).id;
          const platformName = (platform as { name?: string }).name;
          if (typeof id !== 'number' || typeof platformName !== 'string') {
            return null;
          }
          return { id, name: platformName };
        })
        .filter((platform): platform is { id: number; name: string } => Boolean(platform))
    : undefined;

  const genres = extractNamedList((data as { genres?: unknown }).genres);
  const themes = extractNamedList((data as { themes?: unknown }).themes);
  const gameModes = extractNamedList((data as { game_modes?: unknown }).game_modes);
  const playerPerspectives = extractNamedList((data as { player_perspectives?: unknown }).player_perspectives);
  const franchises = extractNamedList((data as { franchises?: unknown }).franchises);
  const collections = extractNamedList((data as { collections?: unknown }).collections);
  const companies = extractCompanyNames(
    (data as { involved_companies?: unknown }).involved_companies ??
      (data as { companies?: unknown }).companies
  );

  const description = typeof data.description === 'string'
    ? data.description
    : typeof (data as { summary?: string }).summary === 'string'
      ? (data as { summary?: string }).summary
      : fallbackDescription || fallbackName;

  const release_date =
    typeof data.release_date === 'string'
      ? data.release_date
      : (() => {
          const releaseDates = (data as { release_dates?: unknown }).release_dates;
          if (Array.isArray(releaseDates)) {
            let earliestTimestamp: number | null = null;
            let earliestYear: number | null = null;

            releaseDates.forEach((releaseDate) => {
              if (!releaseDate || typeof releaseDate !== 'object') {
                return;
              }
              const timestamp = (releaseDate as { date?: number }).date;
              if (typeof timestamp === 'number') {
                if (earliestTimestamp === null || timestamp < earliestTimestamp) {
                  earliestTimestamp = timestamp;
                }
                return;
              }
              const year = (releaseDate as { y?: number }).y;
              if (typeof year === 'number') {
                if (earliestYear === null || year < earliestYear) {
                  earliestYear = year;
                }
              }
            });

            if (earliestTimestamp !== null) {
              return new Date(earliestTimestamp * 1000).toISOString();
            }
            if (earliestYear !== null) {
              return new Date(Date.UTC(earliestYear, 0, 1)).toISOString();
            }
          }

          const fallbackTimestamp = (data as { first_release_date?: number }).first_release_date;
          if (typeof fallbackTimestamp === 'number') {
            return new Date(fallbackTimestamp * 1000).toISOString();
          }

          return undefined;
        })();

  const aggregatedRating = typeof data.aggregated_rating === 'number'
    ? data.aggregated_rating
    : undefined;
  const rating = typeof data.rating === 'number' ? data.rating : aggregatedRating;
  const ratingCount = typeof data.rating_count === 'number'
    ? data.rating_count
    : typeof data.aggregated_rating_count === 'number'
      ? data.aggregated_rating_count
      : undefined;

  const websitesRaw = (data as { websites?: unknown }).websites;
  const websites = Array.isArray(websitesRaw)
    ? websitesRaw
        .map((website) => {
          if (!website || typeof website !== 'object') {
            return null;
          }
          const url = (website as { url?: string }).url;
          const category = (website as { category?: string }).category ?? '';
          if (typeof url !== 'string') {
            return null;
          }
          return {
            url,
            category: typeof category === 'string' ? category : '',
          };
        })
        .filter((website): website is { url: string; category: string } => Boolean(website))
    : undefined;

  const idFromData = typeof data.id === 'number' ? data.id : undefined;
  const idFromTag = fallbackIgdbId ? Number(fallbackIgdbId) : undefined;

  return {
    id: idFromData ?? idFromTag,
    name,
    cover_url: coverUrl,
    description,
    release_date,
    rating,
    rating_count: ratingCount,
    platforms: platforms?.length ? platforms : undefined,
    genres: genres.length ? genres : undefined,
    themes: themes.length ? themes : undefined,
    game_modes: gameModes.length ? gameModes : undefined,
    player_perspectives: playerPerspectives.length ? playerPerspectives : undefined,
    franchises: franchises.length ? franchises : undefined,
    collections: collections.length ? collections : undefined,
    companies: companies.length ? companies : undefined,
    screenshots: screenshots?.length ? screenshots : undefined,
    videos: videos?.length ? videos : undefined,
    websites: websites?.length ? websites : undefined,
  };
}

function buildGameFromTag(tag: {
  name: string;
  description?: string | null;
  igdbData?: string | null;
  igdbId?: string | null;
}): IGDBGame & { og_image_url?: string } {
  const parsed = parseIgdbData(tag.igdbData);
  const ogImage = parsed && typeof parsed === 'object' ? getGameOgImage(parsed as Record<string, unknown>) : undefined;
  const normalized = normalizeIgdbData(parsed, tag.name, tag.description, tag.igdbId);
  if (normalized) {
    return {
      ...normalized,
      name: normalized.name || tag.name,
      description: normalized.description || tag.description || normalized.name,
      og_image_url: ogImage,
    };
  }

  return {
    id: tag.igdbId ? Number(tag.igdbId) : undefined,
    name: tag.name,
    description: tag.description || tag.name,
    og_image_url: ogImage,
  };
}

async function getGameTagBySlug(slug: string) {
  try {
    const { data } = await client.query({
      query: GET_GAME_TAG_BY_SLUG,
      variables: { slug },
      fetchPolicy: 'no-cache',
    });
    return data?.gameTag || null;
  } catch (error) {
    console.error('Error fetching game tag:', error);
    return null;
  }
}

function gameGuideCategory(slug: string): string | undefined {
  if (slug === TOTK_GAME_SLUG) return TOTK_GUIDE_CATEGORY;
  if (slug === OOT_GAME_SLUG) return OOT_GUIDE_CATEGORY;
  if (slug === WANDERING_GAME_SLUG) return WANDERING_GUIDE_CATEGORY;
  return undefined;
}

async function getGameTagWithPosts(slug: string) {
  const getAllPosts = Boolean(gameGuideCategory(slug)) || isGta6Hub(slug);
  try {
    const { data, errors } = await client.query({
      query: GET_GAME_TAG_WITH_POSTS,
      variables: { slug, first: getAllPosts ? 40 : POSTS_PAGE_SIZE, after: null },
      fetchPolicy: 'no-cache',
    });
    if (errors?.length) throw new Error('Game articles query failed');
    const tag = data?.gameTag;
    if (!tag || !getAllPosts) return tag || null;
    const nodes: GameArticle[] = [...(tag.posts?.nodes || [])];
    let pageInfo = tag.posts?.pageInfo;
    const cursors = new Set<string>();
    while (pageInfo?.hasNextPage) {
      if (!pageInfo.endCursor || cursors.has(pageInfo.endCursor) || cursors.size >= 20) throw new Error('Game articles pagination did not complete');
      cursors.add(pageInfo.endCursor);
      const result = await client.query({ query: GET_GAME_TAG_WITH_POSTS, variables: { slug, first: 40, after: pageInfo.endCursor }, fetchPolicy: 'no-cache' });
      if (result.errors?.length || !result.data?.gameTag?.posts) throw new Error('Game articles page failed');
      nodes.push(...result.data.gameTag.posts.nodes);
      pageInfo = result.data.gameTag.posts.pageInfo;
    }
    const seen = new Set<string>();
    return { ...tag, posts: { nodes: nodes.filter((post) => !seen.has(post.id) && Boolean(seen.add(post.id))), pageInfo: { hasNextPage: false, endCursor: pageInfo?.endCursor || null } } };
  } catch (error) {
    console.error('Error fetching game tag posts:', error);
    if (getAllPosts) throw error;
    return null;
  }
}

async function createGameTagFromIgdb(game: IGDBGame): Promise<string | null> {
  try {
    const slug = slugifyGameTitle(game.name, game.id);
    const description = buildDescription(game.description) || game.name;

    const input: Record<string, unknown> = {
      name: game.name,
      slug,
      description,
    };

    if (game.id != null) {
      input.igdbId = String(game.id);
    }
    input.igdbData = JSON.stringify({ ...game, igdb_id: game.id });

    const { data } = await client.mutate({
      mutation: CREATE_GAME_TAG_WITH_META,
      variables: {
        input,
      },
    });

    return data?.createGameTagWithMeta?.slug || null;
  } catch (error) {
    console.error('Error creating game tag from IGDB:', error);
    return null;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    // Local blueprint hub takes precedence (rich structured page).
    if (getLocalGameData(params.slug)) {
      const hub = await getGameHub(params.slug);
      if (hub) {
        const e = hub.entity;
        // Prefer a 1920x1080 screenshot for og:image — Discover and social cards
        // need >=1200px; the t_cover_big cover (264x374) is far too small.
        const screenshotId = e.attributes?.screenshots?.[0];
        const screenshotImage = screenshotId ? igdbImage(screenshotId, 't_1080p') : null;
        const image = screenshotImage || e.imageUrl || igdbImage(e.attributes?.cover_image_id) || undefined;
        return buildPageMetadata({
          title: isGta6Hub(params.slug)
            ? gta6HubCopy[siteConfig.locale].title
            : t('seoPeople.game.hubTitle', { name: e.canonicalName }),
          description: isGta6Hub(params.slug)
            ? gta6HubCopy[siteConfig.locale].description
            : (e.description || t('seoPeople.game.hubDescription', { name: e.canonicalName })).slice(0, 200),
          path: `/game/${params.slug}`,
          image,
          ...(screenshotImage ? { imageWidth: 1920, imageHeight: 1080 } : {}),
          type: 'website',
          // The GTA 6 hub is the one game hub that exists, translated, on both sites.
          translated: isGta6Hub(params.slug),
        });
      }
    }

    const canonicalPath = `/game/${params.slug}`;
    const gameTag = await getGameTagBySlug(params.slug);

    if (gameTag) {
      const gameData = buildGameFromTag(gameTag);
      const description = buildDescription(gameTag.description || gameData.description || gameData.name);
      const hasArticleContext = hasRelatedPosts(gameTag);
      return buildPageMetadata({
        title: t('seoPeople.game.detailsTitle', { name: gameData.name }),
        description: description || gameData.name,
        path: canonicalPath,
        image: gameData.og_image_url || gameData.cover_url || undefined,
        type: 'website',
        robots: {
          index: hasArticleContext,
          follow: true,
        },
      });
    }

    // Fallback to IGDB if it's an ID
    const igdbId = parseInt(params.slug);
    if (!isNaN(igdbId)) {
      const gameData = await igdbGetGameDetails(igdbId);
      const resolvedSlug = slugifyGameTitle(gameData.name, gameData.id);
      const resolvedPath = `/game/${resolvedSlug}`;

      const description = buildDescription(gameData.description) || gameData.name;
      return buildPageMetadata({
        title: t('seoPeople.game.detailsTitle', { name: gameData.name }),
        description,
        path: resolvedPath,
        image: gameData.screenshots?.[0] || gameData.cover_url || undefined,
        type: 'website',
        // Numeric-ID URLs always redirect to the slug URL or 404 — never index.
        robots: {
          index: false,
          follow: true,
        },
      });
    }

    return {
      title: t('seoPeople.game.notFound')
    };
  } catch (error) {
    console.error('Error generating metadata:', error);
    return {
      title: t('seoPeople.game.error')
    };
  }
}

export default async function GamePage({ params }: Props) {
  // The remake shares its display title with the N64 original, but has its
  // own canonical hub. Keep this redirect outside the data-error boundary.
  if (params.slug === String(OOT_IGDB_ID)) permanentRedirect(`/game/${OOT_GAME_SLUG}`);
  try {
    // Local blueprint hub (e.g. Crystal of Atlan) renders the structured hub as
    // the top of this page. Related articles use the original game-tag posts
    // (6 shown + load more), falling back to the curated list when there's no tag.
    const localData = getLocalGameData(params.slug);
    if (localData) {
      const hub = await getGameHub(params.slug);
      if (hub && hub.gameplay) {
        if (isGta6Hub(params.slug)) {
          const tag = await getGameTagWithPosts(params.slug);
          return (
            <>
              <Header />
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(gameBreadcrumbJsonLd('GTA 6', params.slug)) }}
              />
              <Gta6Hub hub={hub} articles={tag?.posts?.nodes || []} locale={siteConfig.locale} />
              <Footer />
            </>
          );
        }
        // KG news is keyed on the Knowledge-API entity, which may differ from
        // the SEO URL slug (e.g. /game/gta-6 → KG entity `grand-theft-auto-vi`).
        const kgSlug = localData.knowledgeSlug ?? params.slug;
        const [localTag, kg] = await Promise.all([
          getGameTagWithPosts(params.slug).catch(() => null),
          getGamePage(kgSlug).catch(() => null),
        ]);
        const tagPosts = (localTag?.posts?.nodes as HubArticle[] | undefined) || [];
        const readNext = tagPosts.length ? tagPosts : await fetchReadNextArticles(hub.gameplay.articles);
        const news = kg
          ? { coverage: kg.coverage, latestTopicSnapshot: kg.latestTopicSnapshot, content: kg.content }
          : null;
        return (
          <>
            <Header />
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(localHubJsonLd(hub, params.slug)) }}
            />
            <GameplayHub hub={hub} slug={params.slug} readNext={readNext} news={news} />
            <Footer />
          </>
        );
      }
    }

    const canonicalUrl = `${baseUrl}/game/${params.slug}`;
    const gameTag = await getGameTagWithPosts(params.slug);

    if (gameTag) {
      let gameData = buildGameFromTag(gameTag);
      const allArticles: GameArticle[] = gameTag.posts?.nodes || [];
      const isTotk = params.slug === TOTK_GAME_SLUG;
      const isOot = params.slug === OOT_GAME_SLUG;
      const isWanderingSword = params.slug === WANDERING_GAME_SLUG;
      const guideCategory = gameGuideCategory(params.slug);
      const guideArticles = guideCategory ? allArticles.filter((article) => article.categories?.nodes?.some((category) => category.slug === guideCategory)) : [];
      const relatedArticles = guideCategory ? allArticles.filter((article) => !article.categories?.nodes?.some((category) => category.slug === 'gaming-guide' || category.slug === guideCategory)) : allArticles;

      const needsIgdbRefresh =
        (!gameData.screenshots || gameData.screenshots.length === 0) ||
        (!gameData.videos || gameData.videos.length === 0);

      const igdbId = gameTag.igdbId ?? (gameData.id ? String(gameData.id) : null);

      if (needsIgdbRefresh && igdbId) {
        try {
          const freshData = await igdbGetGameDetails(Number(igdbId));
          if (freshData) {
            gameData = freshData;
          }
        } catch (error) {
          console.error('Error refreshing IGDB data:', error);
        }
      }

      return (
        <>
          <Header />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(buildVideoGameJsonLd(gameData, canonicalUrl)) }}
          />
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(gameBreadcrumbJsonLd(gameData.name, params.slug)) }}
          />
          <GameDetails
            game={gameData}
            relatedArticles={relatedArticles}
            gameSlug={params.slug}
            articlesPageInfo={gameTag.posts?.pageInfo}
            guidesContent={isTotk ? <TotkGuideExplorer guides={guideArticles} /> : isOot ? <OotGuideExplorer guides={guideArticles} /> : isWanderingSword ? <WanderingSwordGuideExplorer guides={guideArticles} /> : undefined}
            featuredContent={isTotk ? <div className="space-y-5">
              <TotkBuildsBanner /><TotkRecipesBanner />
            </div> : undefined}
          />
          <Footer />
        </>
      );
    }

    // Fallback to IGDB if it's an ID
    const igdbId = parseInt(params.slug);
    if (!isNaN(igdbId)) {
      const igdbGame = await igdbGetGameDetails(igdbId);

      const resolvedSlug = slugifyGameTitle(igdbGame.name, igdbGame.id);
      const existingTag = await getGameTagBySlug(resolvedSlug);
      if (existingTag?.slug) {
        permanentRedirect(`/game/${resolvedSlug}`);
      }

      const createdSlug = await createGameTagFromIgdb(igdbGame);
      if (createdSlug) {
        permanentRedirect(`/game/${createdSlug}`);
      }

      // Tag creation failed: 404 rather than serving an indexable 200 at the
      // numeric URL whose canonical points at the (nonexistent) slug URL.
      return notFound();
    }

    return notFound();
  } catch (error) {
    console.error('Error loading game details:', error);
    if (gameGuideCategory(params.slug)) throw error;
    return notFound();
  }
} 

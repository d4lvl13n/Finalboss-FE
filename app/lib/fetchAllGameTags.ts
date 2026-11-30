import { ApolloQueryResult, gql } from '@apollo/client';
import client from './apolloClient';

// Same shape and cost as GET_ALL_GAME_TAGS (one post per tag), but explicitly the
// NEWEST post and with its UTC date, so the sitemap can give each game hub a real
// lastmod. dateGmt is WordPress UTC time without a trailing "Z".
const GET_ALL_GAME_TAGS_WITH_DATES = gql`
  query GetAllGameTagsWithDates($first: Int!, $after: String) {
    gameTags(first: $first, after: $after) {
      nodes {
        slug
        posts(first: 1, where: { orderby: { field: DATE, order: DESC } }) {
          nodes {
            id
            dateGmt
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export interface GameTagNode {
  slug: string;
  hasPosts?: boolean;
  /** ISO 8601 UTC date of the newest published post carrying this game tag. */
  lastModified?: string;
  posts?: {
    nodes?: { id: string; dateGmt?: string | null }[];
  };
}

interface GameTagsQueryResult {
  gameTags: {
    nodes: GameTagNode[];
    pageInfo: {
      hasNextPage: boolean;
      endCursor: string | null;
    };
  };
}

const DEFAULT_BATCH_SIZE = 200;
const MAX_BATCHES = 200;

export async function fetchAllGameTags(
  batchSize = DEFAULT_BATCH_SIZE
): Promise<GameTagNode[]> {
  const tags: GameTagNode[] = [];
  let after: string | null = null;
  let hasNextPage = true;
  let batchCount = 0;

  while (hasNextPage && batchCount < MAX_BATCHES) {
    let data: GameTagsQueryResult | null = null;

    try {
      const response: ApolloQueryResult<GameTagsQueryResult> = await client.query({
        query: GET_ALL_GAME_TAGS_WITH_DATES,
        variables: { first: batchSize, after },
        fetchPolicy: 'no-cache',
      });
      data = response.data;
    } catch (error) {
      console.error('Failed to fetch game tags for sitemap:', error);
      break;
    }

    const nodes = data?.gameTags?.nodes ?? [];
    tags.push(
      ...nodes.map((node) => {
        const newestGmt = node.posts?.nodes?.[0]?.dateGmt;
        return {
          slug: node.slug,
          hasPosts: Boolean(node.posts?.nodes?.length),
          ...(newestGmt ? { lastModified: `${newestGmt}Z` } : {}),
        };
      })
    );

    hasNextPage = Boolean(data?.gameTags?.pageInfo?.hasNextPage);
    after = data?.gameTags?.pageInfo?.endCursor ?? null;
    batchCount += 1;

    if (!hasNextPage || !after) {
      break;
    }
  }

  return tags;
}

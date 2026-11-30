import { gql } from '@apollo/client';

export const CREATE_GAME_TAG_WITH_META = gql`
  mutation CreateGameTagWithMeta($input: CreateGameTagWithMetaInput!) {
    createGameTagWithMeta(input: $input) {
      termId
      slug
    }
  }
`;

export const GET_GAME_TAG_BY_SLUG = gql`
  query GetGameTagBySlug($slug: ID!) {
    gameTag(id: $slug, idType: SLUG) {
      databaseId
      name
      slug
      description
      igdbId
      igdbData
      posts(first: 1) {
        nodes {
          id
        }
      }
    }
  }
`;

export const GET_GAME_TAG_WITH_POSTS = gql`
  query GetGameTagWithPosts($slug: ID!, $first: Int!, $after: String) {
    gameTag(id: $slug, idType: SLUG) {
      databaseId
      name
      slug
      description
      igdbId
      igdbData
      posts(first: $first, after: $after, where: { orderby: { field: DATE, order: DESC } }) {
        nodes {
          id
          title
          slug
          excerpt
          date
          featuredImage {
            node {
              sourceUrl
              thumb: sourceUrl(size: MEDIUM_LARGE)
            }
          }
          categories {
            nodes {
              name
              slug
            }
          }
          tags { nodes { slug } }
          author {
            node {
              name
            }
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`;

export const GET_ALL_GAME_TAGS = gql`
  query GetAllGameTags($first: Int!, $after: String) {
    gameTags(first: $first, after: $after) {
      nodes {
        slug
        posts(first: 1) {
          nodes {
            id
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

// hideEmpty drops game tags with no article: their /game pages are noindex, and
// an index page should not hand out links to pages that ask not to be indexed.
// (WordPress keeps the post count per tag; it matched "has a post" for all
// 2,589 tags on finalboss.io and all 34 on finalboss.fr when checked.)
export const GET_GAME_TAGS_FOR_INDEX = gql`
  query GetGameTagsForIndex($first: Int!, $after: String) {
    gameTags(first: $first, after: $after, where: { hideEmpty: true }) {
      nodes {
        name
        slug
        igdbId
        igdbData
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

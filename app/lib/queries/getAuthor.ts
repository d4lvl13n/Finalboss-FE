// SERVER ONLY (imports Apollo). Browser code must import the plain query text
// from ./authorPostsQuery instead.
import { cache } from 'react';
import { gql } from '@apollo/client';
import client from '../apolloClient';
import { AUTHOR_POSTS_QUERY, AUTHOR_PAGE_SIZE } from './authorPostsQuery';
import type { SectionPage } from '../sectionQuery';

// Social profile links entered on the WordPress user (Yoast "seo.social").
// Empty strings when nothing is filled in.
export interface AuthorSocial {
  twitter?: string | null;
  linkedIn?: string | null;
  facebook?: string | null;
  instagram?: string | null;
  youTube?: string | null;
  wikipedia?: string | null;
}

export const GET_AUTHOR_BY_SLUG = gql`
  query GetAuthorBySlug($slug: ID!) {
    user(id: $slug, idType: SLUG) {
      id
      databaseId
      name
      slug
      description
      avatar {
        url
      }
      seo {
        social {
          twitter
          linkedIn
          facebook
          instagram
          youTube
          wikipedia
        }
      }
    }
  }
`;

// Same query without the SEO plugin field, for a backend that does not have it.
const GET_AUTHOR_BY_SLUG_BASIC = gql`
  query GetAuthorBySlugBasic($slug: ID!) {
    user(id: $slug, idType: SLUG) {
      id
      databaseId
      name
      slug
      description
      avatar {
        url
      }
    }
  }
`;

export const GET_AUTHOR_POSTS = gql(AUTHOR_POSTS_QUERY);

export const GET_ALL_AUTHORS = gql`
  query GetAllAuthors {
    users(first: 100, where: { hasPublishedPosts: POST }) {
      nodes {
        id
        slug
        name
        description
        avatar {
          url
        }
      }
    }
  }
`;

export interface Author {
  id: string;
  databaseId: number;
  name: string;
  slug: string;
  description?: string;
  avatar?: {
    url: string;
  };
  seo?: {
    social?: AuthorSocial | null;
  } | null;
}

/**
 * One author by slug, or null when there is none. Cached per request so the
 * page and its metadata share a single backend call. Network failures throw,
 * so a backend blip is never turned into a cached 404.
 */
export const getAuthorBySlug = cache(async (slug: string): Promise<Author | null> => {
  const result = await client.query({
    query: GET_AUTHOR_BY_SLUG,
    variables: { slug },
    fetchPolicy: 'no-cache',
  });
  if (result.data?.user) return result.data.user;
  // The client reports GraphQL errors instead of throwing. If this backend
  // lacks the `seo` field the whole query fails: ask again without it.
  if (!result.errors?.length) return null;
  const basic = await client.query({
    query: GET_AUTHOR_BY_SLUG_BASIC,
    variables: { slug },
    fetchPolicy: 'no-cache',
  });
  return basic.data?.user ?? null;
});

/**
 * First page of an author's articles, newest first. Throws on backend failure,
 * so an empty list is never cached for an hour: the last good page stays up.
 */
export async function fetchAuthorPosts(authorId: number): Promise<SectionPage> {
  const { data, errors } = await client.query({
    query: GET_AUTHOR_POSTS,
    variables: { authorId, first: AUTHOR_PAGE_SIZE, after: null },
    fetchPolicy: 'no-cache',
  });
  if (!data?.posts) throw new Error(`Author articles query failed${errors?.length ? `: ${errors[0].message}` : ''}`);
  return {
    posts: data?.posts?.nodes ?? [],
    hasNextPage: Boolean(data?.posts?.pageInfo?.hasNextPage),
    endCursor: data?.posts?.pageInfo?.endCursor ?? null,
  };
}

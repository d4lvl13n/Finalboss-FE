// lib/queries/getLatestPosts.ts
import { gql } from '@apollo/client';

export const GET_LATEST_POSTS = gql`
  query GetLatestPostsQuery($first: Int = 20) {
    posts(first: $first, where: { orderby: { field: DATE, order: DESC } }) {
      nodes {
        id
        title
        excerpt
        slug
        date
        featuredImage {
          node {
            sourceUrl
            # Renditions WordPress already generates, for the responsive hero
            thumb: sourceUrl(size: MEDIUM_LARGE)
            large: sourceUrl(size: LARGE)
            big: sourceUrl(size: _1536X1536)
            mediaDetails {
              width
              height
            }
          }
        }
        categories {
          nodes {
            name
            slug
          }
        }
        author {
          node {
            name
          }
        }
      }
    }
  }
`;
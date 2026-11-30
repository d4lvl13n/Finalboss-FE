// Query text for an author's articles. This file must stay free of imports:
// the browser-side "load more" button imports it, and anything pulled in here
// (Apollo in particular) would ship to every reader of an author page.
// Same shape as SectionPost, so the section PostRow renders it as is.

export const AUTHOR_POSTS_QUERY = `
  query AuthorPosts($authorId: Int!, $first: Int!, $after: String) {
    posts(first: $first, after: $after, where: { author: $authorId, orderby: { field: DATE, order: DESC } }) {
      nodes {
        id
        title
        slug
        excerpt
        date
        featuredImage { node { sourceUrl thumb: sourceUrl(size: MEDIUM_LARGE) } }
        categories { nodes { name slug } }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

export const AUTHOR_PAGE_SIZE = 24;

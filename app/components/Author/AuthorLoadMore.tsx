'use client';

import { useState } from 'react';
import siteConfig from '../../lib/siteConfig';
import { t } from '../../lib/i18n';
import { AUTHOR_POSTS_QUERY, AUTHOR_PAGE_SIZE } from '../../lib/queries/authorPostsQuery';
import type { SectionPost } from '../../lib/sectionQuery';
import PostRow from '../Section/PostRow';

// Same-origin proxy in development (CORS); the WordPress endpoint directly in production.
const ENDPOINT = process.env.NODE_ENV === 'development' ? '/api/wordpress-proxy' : `${siteConfig.wordpressUrl}/graphql`;

interface AuthorLoadMoreProps {
  authorId: number;
  endCursor: string | null;
}

/** Appends the next pages of an author's articles. Uses fetch, not Apollo, to stay small. */
export default function AuthorLoadMore({ authorId, endCursor }: AuthorLoadMoreProps) {
  const [posts, setPosts] = useState<SectionPost[]>([]);
  const [cursor, setCursor] = useState<string | null>(endCursor);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  async function load() {
    setState('loading');
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: AUTHOR_POSTS_QUERY, variables: { authorId, first: AUTHOR_PAGE_SIZE, after: cursor } }),
      });
      const json = await res.json();
      const page = json?.data?.posts;
      if (!res.ok || !page) throw new Error();
      setPosts((prev) => [...prev, ...page.nodes]);
      setCursor(page.pageInfo?.hasNextPage ? page.pageInfo.endCursor : null);
      setState('idle');
    } catch {
      setState('error');
    }
  }

  return (
    <>
      {posts.map((post) => (
        <PostRow key={post.id} post={post} />
      ))}
      {cursor && (
        <div className="fb-more-btn">
          <button type="button" className="fb-btn" onClick={load} disabled={state === 'loading'}>
            {state === 'loading' ? t('common.loadingMore') : t('common.loadMore')}
          </button>
          {state === 'error' && <p role="alert">{t('common.tryAgain')}</p>}
        </div>
      )}
    </>
  );
}

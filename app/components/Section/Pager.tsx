import Link from 'next/link';
import { t } from '../../lib/i18n';
import { pagePath } from '../../lib/sections';

// Page numbers worth a link: the ends and a few pages around the current one.
// A section can have 160 pages; with only "previous" and "next" a crawler would
// need 160 hops to reach the last one.
function visiblePages(page: number, totalPages: number): number[] {
  const wanted = new Set([1, totalPages, page - 2, page - 1, page, page + 1, page + 2]);
  return Array.from(wanted)
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);
}

/**
 * Plain-link pagination for the archive pages: works with no JavaScript.
 * `basePath` is the listing's own address ("/reviews"); page 1 is that address.
 */
export default function Pager({ basePath, page, totalPages }: { basePath: string; page: number; totalPages: number }) {
  const numbers = visiblePages(page, totalPages);

  return (
    <nav className="fb-pager" aria-label={t('seoSections.pagerLabel')}>
      {page > 1 ? (
        <Link prefetch={false} href={pagePath(basePath, page - 1)} rel="prev" className="fb-btn">
          {t('boss.prevPage')}
        </Link>
      ) : (
        <span />
      )}
      {totalPages > 1 && (
        <ol className="fb-pager-pages">
          {numbers.map((n, i) => (
            <li key={n}>
              {i > 0 && n - numbers[i - 1] > 1 && <span aria-hidden="true">…</span>}
              {n === page ? (
                <span aria-current="page">{n}</span>
              ) : (
                <Link prefetch={false} href={pagePath(basePath, n)} aria-label={t('seoSections.pageCrumb', { page: n })}>
                  {n}
                </Link>
              )}
            </li>
          ))}
        </ol>
      )}
      {page < totalPages ? (
        <Link prefetch={false} href={pagePath(basePath, page + 1)} rel="next" className="fb-btn">
          {t('boss.nextPage')}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

import SectionArchive, { archiveMetadata } from '../../../components/Section/SectionArchive';

interface PageProps {
  params: { page: string };
}

// Hourly like every content route. Without this the page was cached until the
// next deploy: the publish cron purges /articles, never /articles/page/N.
export const revalidate = 3600;
// Required for the hour of caching to apply: the WordPress REST fetch carries a
// timeout signal, which otherwise makes Next render this page on every request
// (same reason as app/[slug]/page.tsx). Unknown pages still render on demand.
export const dynamic = 'force-static';

export function generateMetadata({ params }: PageProps) {
  return archiveMetadata({ section: 'articles', rawPage: params.page });
}

export default function PaginatedArticlesPage({ params }: PageProps) {
  return <SectionArchive section="articles" rawPage={params.page} />;
}

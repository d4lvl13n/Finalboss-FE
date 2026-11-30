import SectionArchive, { archiveMetadata } from '../../../../components/Section/SectionArchive';

interface PageProps {
  params: { slug: string; page: string };
}

// Hourly like every content route; the publish cron purges the first page of
// each game's guides, deeper pages catch up within the hour.
export const revalidate = 3600;
// Required for the hour of caching to apply: the WordPress REST fetch carries a
// timeout signal, which otherwise makes Next render this page on every request
// (same reason as app/[slug]/page.tsx). Unknown pages still render on demand.
export const dynamic = 'force-static';

export function generateMetadata({ params }: PageProps) {
  return archiveMetadata({ section: 'guides', rawPage: params.page, gameSlug: params.slug });
}

export default function Page({ params }: PageProps) {
  return <SectionArchive section="guides" rawPage={params.page} gameSlug={params.slug} />;
}

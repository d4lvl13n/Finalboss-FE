import { notFound } from 'next/navigation';

import Footer from '@/app/components/Footer';
import Gta6MapExplorer from '@/app/components/gta6-map/Gta6MapExplorer';
import { getMapLocations, gta6MapPath, mapLabels } from '@/app/lib/gta6-map';
import { buildPageMetadata } from '@/app/lib/seo';
import siteConfig from '@/app/lib/siteConfig';
import styles from '@/app/components/gta6-map/gta6-map.module.css';

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ slug: 'gta-6' }];
}

export function generateMetadata() {
  const { title, description } = mapLabels[siteConfig.locale];
  return buildPageMetadata({ title, description, path: gta6MapPath });
}

export default function Gta6MapPage({ params }: { params: { slug: string } }) {
  if (params.slug !== 'gta-6') notFound();
  const locale = siteConfig.locale;
  return (
    <>
      <main className={styles.page}>
        <div id="mediavine-settings" data-blocklist-universal-player-desktop="1" data-blocklist-universal-player-mobile="1" />
        <Gta6MapExplorer locale={locale} locations={getMapLocations(locale)} />
      </main>
      <Footer />
    </>
  );
}

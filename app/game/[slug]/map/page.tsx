import { notFound } from 'next/navigation';

import MapPageShell from '@/app/components/gta6-map/MapPageShell';
import { mapMetadata } from '@/app/lib/gta6-map-metadata';

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ slug: 'gta-6' }];
}

export function generateMetadata() {
  return mapMetadata();
}

export default function Gta6MapPage({ params }: { params: { slug: string } }) {
  if (params.slug !== 'gta-6') notFound();
  return <MapPageShell />;
}

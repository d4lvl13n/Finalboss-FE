import { notFound } from 'next/navigation';

import MapPageShell from '@/app/components/gta6-map/MapPageShell';
import { mapMetadata } from '@/app/lib/gta6-map-metadata';
import { mapCategoryPages, mapPageCategories } from '@/app/lib/gta6-map-paths';
import siteConfig from '@/app/lib/siteConfig';

type Params = { slug: string; category: string };

export const dynamicParams = false;

export function generateStaticParams(): Params[] {
  // Each language has its own address for the same category.
  return mapPageCategories.map(key => ({ slug: 'gta-6', category: mapCategoryPages[key][siteConfig.locale] }));
}

const find = (params: Params) => params.slug === 'gta-6'
  ? mapPageCategories.find(key => mapCategoryPages[key][siteConfig.locale] === params.category)
  : undefined;

export function generateMetadata({ params }: { params: Params }) {
  const category = find(params);
  return category ? mapMetadata(category) : {};
}

export default function Gta6CategoryMapPage({ params }: { params: Params }) {
  const category = find(params);
  if (!category) notFound();
  return <MapPageShell category={category} />;
}

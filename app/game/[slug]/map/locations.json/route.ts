// The map's data, built once and downloaded by the browser after the page is on
// screen, so it is not repeated inside every map page.
import { getMapLocations } from '@/app/lib/gta6-map';
import siteConfig from '@/app/lib/siteConfig';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ slug: 'gta-6' }];
}

export function GET() {
  return Response.json(getMapLocations(siteConfig.locale), {
    // Crawlers may read it to draw the map; it is not a page for search results.
    headers: { 'X-Robots-Tag': 'noindex' },
  });
}

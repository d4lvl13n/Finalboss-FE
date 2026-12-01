// Google News sitemap, served at /news-sitemap.xml.
//
// Lists the news-like posts published in the last 48 hours (Google News ignores
// anything older, and caps a file at 1,000 URLs). Guides and top-lists are left
// out: this file is a promise to Google that these URLs are news articles.
//
// Runs per request (force-dynamic) rather than as a static/ISR route on purpose:
// a static route would cache whatever it returned, including a 503 during a
// WordPress outage. Freshness and WordPress load are handled by the fetch data
// cache (successful 200 responses only) plus Cache-Control on the response.
// Only fetch/Response/URL are used, so it runs the same on Vercel and on
// OpenNext/Cloudflare Workers.

import siteConfig from '@/app/lib/siteConfig';
import { categoryTreeIds, fetchWpCategories } from '@/app/lib/fetchAllPosts';

export const dynamic = 'force-dynamic';

const WINDOW_MS = 48 * 60 * 60 * 1000;
const MAX_URLS = 1000; // Google News sitemap limit
const PER_PAGE = 100; // WP REST hard cap
const MAX_PAGES = MAX_URLS / PER_PAGE;
const DATA_REVALIDATE_SECONDS = 300; // WP data cache (posts + categories)
const BUCKET_MS = 10 * 60 * 1000; // `after` is rounded down to this, so the WP URL (the cache key) is stable
const RETRY_AFTER_SECONDS = 300;
const FETCH_TIMEOUT_MS = 10_000;

const XML_HEADERS = {
  'Content-Type': 'application/xml; charset=utf-8',
  // ~10 minutes at the CDN, then serve stale briefly while refreshing.
  'Cache-Control': 'public, max-age=0, s-maxage=600, stale-while-revalidate=300',
};

interface WpNewsPost {
  slug?: string;
  title?: { rendered?: string };
  date_gmt?: string;
  categories?: number[];
}

class WordPressUnavailableError extends Error {}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', sbquo: '‚',
  ldquo: '“', rdquo: '”', bdquo: '„', laquo: '«', raquo: '»',
  hellip: '…', trade: '™', copy: '©', reg: '®', times: '×',
  deg: '°', euro: '€', pound: '£', middot: '·', bull: '•',
  agrave: 'à', aacute: 'á', acirc: 'â', auml: 'ä', ccedil: 'ç', egrave: 'è', eacute: 'é',
  ecirc: 'ê', euml: 'ë', igrave: 'ì', iacute: 'í', icirc: 'î', iuml: 'ï', ntilde: 'ñ',
  ograve: 'ò', oacute: 'ó', ocirc: 'ô', ouml: 'ö', oelig: 'œ', ugrave: 'ù', uacute: 'ú',
  ucirc: 'û', uuml: 'ü', Agrave: 'À', Acirc: 'Â', Ccedil: 'Ç', Egrave: 'È', Eacute: 'É',
  Ecirc: 'Ê', Icirc: 'Î', Ocirc: 'Ô', OElig: 'Œ', Ugrave: 'Ù', Ucirc: 'Û',
};

function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === '#') {
      const isHex = body[1] === 'x' || body[1] === 'X';
      const codePoint = parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      const valid = Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff && !(codePoint >= 0xd800 && codePoint <= 0xdfff);
      return valid ? String.fromCodePoint(codePoint) : '';
    }
    return NAMED_ENTITIES[body] ?? match;
  });
}

function escapeXml(text: string): string {
  return text
    // Characters XML 1.0 forbids outright.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// WP "rendered" titles hold HTML (entities such as &#8217; and &amp;, occasionally tags).
function plainTitle(rendered: string): string {
  return decodeHtmlEntities(rendered.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
}

async function fetchJsonPage<T>(url: string): Promise<{ rows: T[]; totalPages: number }> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(url, {
        next: { revalidate: DATA_REVALIDATE_SECONDS },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`WP REST HTTP ${res.status}`);
      const rows = (await res.json()) as T[];
      if (!Array.isArray(rows)) throw new Error('WP REST: unexpected payload');
      return { rows, totalPages: Number(res.headers.get('x-wp-totalpages') || '1') || 1 };
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
  throw new WordPressUnavailableError(String(lastError));
}

async function fetchRecentPosts(nowMs: number): Promise<WpNewsPost[]> {
  const afterMs = Math.floor((nowMs - WINDOW_MS) / BUCKET_MS) * BUCKET_MS;
  const after = new Date(afterMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const pageUrl = (page: number) =>
    `${siteConfig.wordpressUrl}/wp-json/wp/v2/posts?after=${encodeURIComponent(after)}` +
    `&per_page=${PER_PAGE}&page=${page}&orderby=date&order=desc&status=publish` +
    `&_fields=slug,title,date_gmt,categories`;

  const first = await fetchJsonPage<WpNewsPost>(pageUrl(1));
  const posts = [...first.rows];
  const lastPage = Math.min(first.totalPages, MAX_PAGES);
  if (lastPage > 1) {
    const rest = await Promise.all(
      Array.from({ length: lastPage - 1 }, (_, i) => fetchJsonPage<WpNewsPost>(pageUrl(i + 2))),
    );
    for (const page of rest) posts.push(...page.rows);
  }
  return posts;
}

function unavailable(): Response {
  return new Response('Service temporarily unavailable', {
    status: 503,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Retry-After': String(RETRY_AFTER_SECONDS),
      'Cache-Control': 'no-store',
    },
  });
}

export async function GET() {
  const nowMs = Date.now();
  const cutoffMs = nowMs - WINDOW_MS;

  let posts: WpNewsPost[];
  try {
    const [categories, recent] = await Promise.all([
      fetchWpCategories(DATA_REVALIDATE_SECONDS),
      fetchRecentPosts(nowMs),
    ]);
    // Without categories we cannot tell guides from news; never publish unfiltered.
    if (!categories) return unavailable();

    const nonNewsIds = new Set<number>([
      ...Array.from(categoryTreeIds(categories, 'gaming-guide')),
      ...Array.from(categoryTreeIds(categories, 'top-list')),
    ]);
    // News-like unless EVERY category is a guide / top-list category.
    const isNewsLike = (post: WpNewsPost) => {
      const ids = post.categories ?? [];
      return !(ids.length > 0 && ids.every((id) => nonNewsIds.has(id)));
    };
    posts = recent.filter(isNewsLike);
  } catch (error) {
    if (error instanceof WordPressUnavailableError) {
      console.error('news-sitemap: WordPress unavailable:', error.message);
      return unavailable();
    }
    throw error;
  }

  const seen = new Set<string>();
  const items: string[] = [];
  for (const post of posts) {
    if (items.length >= MAX_URLS) break;
    const slug = post.slug;
    const rendered = post.title?.rendered;
    const publishedMs = post.date_gmt ? Date.parse(`${post.date_gmt}Z`) : Number.NaN;
    // Skip rows that cannot form a valid entry rather than emit a broken one.
    if (!slug || !rendered || Number.isNaN(publishedMs) || seen.has(slug)) continue;
    // Exact 48h cut (the WP request is rounded out to a 10 minute boundary), and
    // never a date in the future.
    if (publishedMs < cutoffMs || publishedMs > nowMs) continue;
    const title = plainTitle(rendered);
    if (!title) continue;
    seen.add(slug);
    items.push(
      '  <url>\n' +
        `    <loc>${escapeXml(`${siteConfig.url}/${slug}`)}</loc>\n` +
        '    <news:news>\n' +
        '      <news:publication>\n' +
        `        <news:name>${escapeXml(siteConfig.name)}</news:name>\n` +
        `        <news:language>${escapeXml(siteConfig.lang)}</news:language>\n` +
        '      </news:publication>\n' +
        `      <news:publication_date>${new Date(publishedMs).toISOString().replace(/\.\d{3}Z$/, 'Z')}</news:publication_date>\n` +
        `      <news:title>${escapeXml(title)}</news:title>\n` +
        '    </news:news>\n' +
        '  </url>\n',
    );
  }

  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n' +
    items.join('') +
    '</urlset>\n';

  return new Response(xml, { headers: XML_HEADERS });
}

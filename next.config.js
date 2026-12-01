/** @type {import('next').NextConfig} */
// eslint-disable-next-line @typescript-eslint/no-var-requires
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
});

// Derive hostnames from env vars for dynamic domain support
const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://finalboss.io';
const wpUrl = process.env.NEXT_PUBLIC_WORDPRESS_URL || 'https://backend.finalboss.io';
const baseHostname = new URL(baseUrl).hostname;
const wpHostname = new URL(wpUrl).hostname;
const imagesHostname = `images.${baseHostname}`;
const legacyExternalImageHosts = require('./cloudflare/image-hosts.json');

const nextConfig = {
  reactStrictMode: true,
  images: {
    // Never invoke a runtime image optimizer, including Cloudflare Images.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: imagesHostname,
        pathname: '/wp-content/uploads/**',
      },
      {
        protocol: 'https',
        hostname: wpHostname,
        pathname: '/wp-content/uploads/**',
      },
      {
        protocol: 'https',
        hostname: 'images.igdb.com',
        pathname: '/igdb/image/upload/**',
      },
      {
        protocol: 'https',
        hostname: baseHostname,
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'i.ytimg.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'secure.gravatar.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.gravatar.com',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        pathname: '/**',
      },
      ...legacyExternalImageHosts.map((hostname) => ({
        protocol: 'https',
        hostname,
        pathname: '/**',
      })),
    ],
    // Optimized for mobile-first performance
    deviceSizes: [320, 420, 640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],

  },
  experimental: {
    scrollRestoration: true,
    // SSG worker count. The default (one per core) fans ~10 parallel streams
    // of GraphQL queries at the WordPress backend during `next build`. Keep
    // this modest so builds don't stress the CMS.
    cpus: 3,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production',
  },
  async headers() {
    return [
      ...['q', 'method', 'ingredient', 'ingredients', 'effect'].map((key) => ({
        source: '/game/the-legend-of-zelda-tears-of-the-kingdom/recipes/:path*',
        has: [{ type: 'query', key }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }],
      })),
      // Internal search and facets have indexable category/page alternatives.
      ...['q', 'tag', 'budget', 'tested', 'sort', 'category', 'page'].map((key) => ({
        source: '/game/the-legend-of-zelda-tears-of-the-kingdom/builds/:path*',
        has: [{ type: 'query', key }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, follow' }],
      })),
      // Map tiles never change in place: a new map gets a new version folder.
      // (Cloudflare serves static files itself and reads public/_headers.)
      {
        source: '/gta-6-map/tiles/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              // Mediavine header bidding loads scripts/frames/beacons from dozens
              // of rotating partner domains — an allowlist silently drops bidders
              // (and blocked scriptwrapper.com entirely, so no ads served). With
              // 'unsafe-inline'/'unsafe-eval' already required, the allowlist adds
              // little; open ad-facing directives to https: and keep the rest.
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https: blob:",
              "style-src 'self' 'unsafe-inline' https:",
              "font-src 'self' https: data:",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https: wss: localhost:3000",
              "media-src 'self' blob: https:",
              "worker-src 'self' blob:",
              "frame-src 'self' https:",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },
  webpack: (config) => {
    config.module.rules.push({
      test: /\.(js|mjs|jsx|ts|tsx)$/,
      include: [/node_modules\/framer-motion/],
      use: 'next-swc-loader',
    });
    return config;
  },
  async redirects() {
    return [
      // Page 1 of an archive is the section itself. Declared here, not only in
      // the page: on OpenNext a cached redirect from an ISR page is replayed
      // without its Location header (see cloudflare/guide-redirects.ts).
      { source: '/:section(articles|gaming|reviews|guides|technology)/page/1', destination: '/:section', permanent: true },
      { source: '/guides/:slug/page/1', destination: '/guides/:slug', permanent: true },
      { source: '/game/the-legend-of-zelda-tears-of-the-kingdom/recipes/page/1', destination: '/game/the-legend-of-zelda-tears-of-the-kingdom/recipes', permanent: true },
      { source: '/game/the-legend-of-zelda-tears-of-the-kingdom/recipes/effect/:effect/page/1', destination: '/game/the-legend-of-zelda-tears-of-the-kingdom/recipes/effect/:effect', permanent: true },
      // Emit a real HTTP Location header for the first listing page. Static
      // App Router redirect pages alone can lose that header in Next 14 output.
      {
        source: '/game/the-legend-of-zelda-tears-of-the-kingdom/builds/page/1',
        destination: '/game/the-legend-of-zelda-tears-of-the-kingdom/builds',
        permanent: true,
      },
      {
        source: '/game/the-legend-of-zelda-tears-of-the-kingdom/builds/category/:category/page/1',
        destination: '/game/the-legend-of-zelda-tears-of-the-kingdom/builds/category/:category',
        permanent: true,
      },
      // www → apex. Historically served by Vercel; on Cloudflare Workers the
      // www custom domain hits this app directly, so the app must own the 301.
      // Skipped on Vercel (VERCEL is set at build time): its domain settings own
      // the apex/www redirect, and finalboss.fr redirects apex → www there, so
      // this rule would send visitors in an endless loop.
      ...(process.env.VERCEL
        ? []
        : [
            {
              source: '/:path*',
              has: [{ type: 'host', value: `www.${baseHostname}` }],
              destination: `${baseUrl}/:path*`,
              permanent: true,
            },
          ]),
      // Mediavine (Journey) hosted ads.txt — 301 so it stays auto-updated as
      // exchanges change. Redirects run before /public, superseding the old
      // static AdSense ads.txt (removed).
      {
        source: '/ads.txt',
        destination:
          'https://adstxt.journeymv.com/sites/1fed7165-e8a7-4e1b-903f-79a0bbece5f6/ads.txt',
        permanent: true,
      },
      // Duplicate-content consolidations (2026-07-01): collapse near-identical
      // dupes onto the canonical keeper so ranking signals concentrate on one URL.
      //
      // Game-hub slug consolidation (2026-07-15): the KG hubs must live on the
      // slug Google already ranks (gta-6, diablo-4), not the IGDB-canonical name.
      // Redirect the IGDB-name slug (also what the search bar auto-creates) and
      // all its entity sub-pages onto the equity slug.
      {
        source: '/game/grand-theft-auto-vi',
        destination: '/game/gta-6',
        permanent: true,
      },
      {
        source: '/game/grand-theft-auto-vi/:path*',
        destination: '/game/gta-6/:path*',
        permanent: true,
      },
      {
        source: '/game/diablo-iv',
        destination: '/game/diablo-4',
        permanent: true,
      },
      {
        source: '/game/diablo-iv/:path*',
        destination: '/game/diablo-4/:path*',
        permanent: true,
      },
      {
        source: '/crimson-desert-how-to-get-the-baby-wyvern',
        destination: '/crimson-desert-how-to-get-the-baby-wyvern-2',
        permanent: true,
      },
      {
        source: '/diablo-4-frost-juggernaut-paladin-build-for-endgame',
        destination: '/diablo-4-how-to-build-frost-juggernaut-paladin',
        permanent: true,
      },
      // 404 cleanup (2026-08-12, see ANALYTICS/404_DIAGNOSTIC): a truncated
      // link, a wrong-case link, and doubled-URL links circulate with real
      // traffic — send each to its live page instead of a 404.
      {
        source: '/cell-survivor-best-weapon-builds-by-spawn-satelli',
        destination: '/cell-survivor-best-weapon-builds-by-spawn-satellite',
        permanent: true,
      },
      {
        source: '/Skull-and-bones-guide',
        destination: '/skull-and-bones-review',
        permanent: true,
      },
      {
        source: '/https\\:/finalboss.io/:path*',
        destination: '/:path*',
        permanent: true,
      },
      // Onimusha cluster consolidation 2026-09-15 (duplicates merged into winners)
      {
        source: '/onimusha-way-of-the-sword-boss-order-rematch-route-guide',
        destination: '/onimusha-way-of-the-sword-all-bosses-in-story-order',
        permanent: true,
      },
      {
        source: '/onimusha-way-of-the-sword-on-switch-2-which-mode-should-you-use',
        destination: '/onimusha-way-of-the-sword-switch-2-tech-guide-30fps-vs-unlocked-mode',
        permanent: true,
      },
      {
        source: '/onimusha-way-of-the-sword-on-switch-2-best-settings-and-performance',
        destination: '/onimusha-way-of-the-sword-switch-2-tech-guide-30fps-vs-unlocked-mode',
        permanent: true,
      },
      {
        source: '/onimusha-way-of-the-sword-how-to-beat-sasaki-ganryu-and-gioh-form',
        destination: '/onimusha-way-of-the-sword-how-to-beat-sasaki-ganryu-and-gioh',
        permanent: true,
      },
      {
        source: '/onimusha-way-of-the-sword\\:-defense,-blaze,-and-issen-guide',
        destination: '/onimusha-way-of-the-sword-defense-blaze-and-issen-guide',
        permanent: true,
      },
      // Content audit consolidation 2026-12-01 (GTA 6 & OOT duplicates retired into canonical guides)
      {
        source: '/grand-theft-auto-vi-missables-checklist-for-chapters-1-5',
        destination: '/gta-6-missables',
        permanent: true,
      },
      {
        source: '/grand-theft-auto-vi-how-to-find-all-20-kitty-litter-labs',
        destination: '/gta-6-kitty-litter-labs',
        permanent: true,
      },
      {
        source: '/the-legend-of-zelda-ocarina-of-time-remake-all-10-magic-bean-locations',
        destination: '/zelda-oot-switch-2-magic-beans-soft-soil',
        permanent: true,
      },
      {
        source: '/the-legend-of-zelda-ocarina-of-time-how-to-find-all-10-big-poes',
        destination: '/zelda-oot-switch-2-big-poe-bottle',
        permanent: true,
      },
      {
        source: '/the-legend-of-zelda-ocarina-of-time-how-to-get-all-bag-upgrades',
        destination: '/zelda-oot-switch-2-bomb-bag-bullet-bag-capacity-upgrades',
        permanent: true,
      },
      {
        source: '/the-legend-of-zelda-ocarina-of-time-how-to-beat-both-shooting-galleries',
        destination: '/zelda-oot-switch-2-horseback-archery-shooting-galleries',
        permanent: true,
      },
      {
        source: '/the-legend-of-zelda-ocarina-of-time-remake-get-the-biggoron-sword-all-trades',
        destination: '/zelda-oot-switch-2-biggoron-sword-trading-sequence',
        permanent: true,
      },
      {
        source: '/the-legend-of-zelda-ocarina-of-time-great-deku-tree-walkthrough',
        destination: '/zelda-oot-switch-2-deku-tree-walkthrough',
        permanent: true,
      },
      // Content audit consolidation 2026-10-21 (duplicates retired into keepers)
      {
        source: '/gears-of-war-e-day-review-great-shooting-too-much-downtime',
        destination: '/gears-of-war-e-day-review-buy-for-the-gunplay-and-horde-siege',
        permanent: true,
      },
      {
        source: '/warframe-the-old-peace-choose-atlas-wukong-or-ivara-by-mission',
        destination: '/warframe-how-to-pick-atlas-wukong-or-ivara-for-each-mission',
        permanent: true,
      },
      {
        source: '/the-blood-of-dawnwalker-how-to-find-sword-shards-and-solve-blasphemy',
        destination: '/the-blood-of-dawnwalker-how-to-find-forge-it-anew-sword-shards',
        permanent: true,
      },
      {
        source: '/world-of-warcraft-forever-class-guide-druid-warlock-and-priest',
        destination: '/world-of-warcraft-forever-priest-warrior-build-prep-guide',
        permanent: true,
      },
      {
        source: '/the-blood-of-dawnwalker-arbiter-set-route-and-ravenous-bear-guide',
        destination: '/the-blood-of-dawnwalker-how-to-get-the-legendary-arbiter-set',
        permanent: true,
      },
      {
        source: '/articles/:slug',
        destination: '/:slug',
        permanent: true,
      },
      {
        source: '/gaming/:slug',
        destination: '/:slug',
        permanent: true,
      },
      // /guides/[slug] resolves real guide categories. Its server-side category
      // lookup redirects legacy article URLs; a blanket rule swallowed every
      // game archive before Next could render it.
      {
        source: '/reviews/:slug',
        destination: '/:slug',
        permanent: true,
      },
      {
        source: '/technology/:slug',
        destination: '/:slug',
        permanent: true,
      },
      {
        source: '/:year(\\d{4})/:month(\\d{2})/:day(\\d{2})/:slug',
        destination: '/:slug',
        permanent: true,
      },
      {
        source: '/tech',
        destination: '/technology',
        permanent: true,
      },
      {
        source: '/guide',
        destination: '/guides',
        permanent: true,
      },
      {
        source: '/gaming-gear-guide',
        destination: '/guides',
        permanent: true,
      },
      {
        source: '/zelda-tears-of-the-kingdom-guide',
        destination: '/guides',
        permanent: true,
      },
      {
        source: "/editor's pick",
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/category/honest-reviews',
        destination: '/reviews',
        permanent: true,
      },
      {
        source: '/category/gaming-guide',
        destination: '/guides',
        permanent: true,
      },
      {
        source: '/category/gaming',
        destination: '/gaming',
        permanent: true,
      },
      {
        source: '/category/movies',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/category/tv',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/category/TV',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/movies',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/cinema',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/tv shows',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/thg-movie',
        destination: '/articles',
        permanent: true,
      },
      // /features was a hardcoded mock page (soft 404). Redirect it straight to
      // /articles, and keep every redirect above pointing there directly (no chains).
      {
        source: '/features',
        destination: '/articles',
        permanent: true,
      },
      {
        source: '/thg-gaming',
        destination: '/gaming',
        permanent: true,
      },
      {
        source: '/gaming-blogs',
        destination: '/gaming',
        permanent: true,
      },
      {
        source: '/web3',
        destination: '/technology',
        permanent: true,
      },
      {
        source: '/game/roblox',
        destination: '/games',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/wp-content/uploads/:path*',
        destination: `https://${wpHostname}/wp-content/uploads/:path*`,
      },
    ];
  },
};

// Optimize production builds
if (process.env.NODE_ENV === 'production') {
  nextConfig.compiler = {
    ...nextConfig.compiler,
    removeConsole: true,
  };
}

module.exports = withBundleAnalyzer(nextConfig);

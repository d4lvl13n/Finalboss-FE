# FinalBoss.io - Gaming News Platform

## Overview

FinalBoss.io is a gaming news and reviews website built with Next.js 14 (App Router) that fetches content from a headless WordPress backend via GraphQL. It integrates with IGDB (Internet Game Database) for comprehensive game data.

## Tech Stack

- **Framework**: Next.js 14 with App Router, React 18, TypeScript
- **Styling**: Tailwind CSS 3 with the brand palette remapped in `tailwind.config.js`; shared site styles in `app/styles/site.css` (shell, home, section pages) and `app/styles/boss.css` (article). Fonts: Dela Gothic One (titles) + Instrument Sans (text) via `next/font`. Framer Motion survives only in on-demand chunks (search overlay, desktop lead capture, interactive 404) — keep it out of first load.
- **Data**: Apollo Client (GraphQL) for WordPress on the SERVER only; browser code must use `fetch` (see `app/lib/sectionQuery.ts`) so Apollo never ships in first-load JS. REST API for IGDB
- **Deployment**: finalboss.io on Cloudflare Workers via OpenNext, deployed from a local machine (build, `node scripts/populate-r2-cache-resumable.mjs`, then `OPEN_NEXT_DEPLOY=true npx wrangler deploy`). finalboss.fr is a Vercel project that auto-deploys on every push to `main`.
- **Design rule**: pages are server-rendered HTML first; any interaction must work, or degrade cleanly, without JavaScript. The pre-redesign frontend is archived at git tag `legacy-frontend-2026-11-09`.
- **Backend**: Headless WordPress at `backend.finalboss.io`

## Project Structure

```
/app
├── api/                    # Next.js API routes
│   ├── extension/          # Chrome extension API endpoints
│   │   ├── search/         # GET /api/extension/search?q={query}
│   │   └── game/[id]/      # GET /api/extension/game/{id}
│   ├── games/create/       # Create game tags in WordPress
│   └── wordpress-proxy/    # WordPress proxy
├── components/             # React components
├── lib/                    # Utilities and clients
│   ├── apolloClient.ts     # GraphQL client config
│   ├── igdb-client.ts      # IGDB API wrapper
│   ├── queries/            # GraphQL queries
│   └── seo.ts              # SEO utilities
├── types/                  # TypeScript types
│   └── igdb.ts             # IGDB data types
├── game/[slug]/            # Dynamic game detail pages
├── games/                  # Games listing page
└── ...                     # Other pages (gaming, guides, reviews, etc.)

/chrome-extension           # Browser extension (see below)
/public                     # Static assets
```

## Key Integrations

### IGDB API
- Proxied through WordPress at `backend.finalboss.io/wp-json/igdb/v1/*`
- Client: `app/lib/igdb-client.ts`
- Endpoints: `/search`, `/game/{id}`, `/popular`
- Rate limit: 4 req/s (handled by WordPress proxy)

### WordPress (Headless CMS)
- GraphQL endpoint: `backend.finalboss.io/graphql`
- Content types: Posts, Game Tags, Authors, Categories
- Game metadata stored as JSON in `igdbData` field

## Chrome Extension

Located in `/chrome-extension/`. A browser extension that lets users look up game information from any webpage.

### Features
- Right-click any selected text → "Search on FinalBoss.io"
- Popup with game details: cover, rating, platforms, genres, screenshots
- Search history (last 5 searches)
- Share to Twitter/Reddit or copy link
- Keyboard shortcut: Ctrl+Shift+G (Cmd+Shift+G on Mac)

### Extension Files
```
/chrome-extension
├── manifest.json           # Manifest V3 config
├── background.js           # Service worker
├── popup.html/js/css       # Popup UI
├── icons/                  # Extension icons (16, 48, 128 PNG)
└── README.md               # Installation instructions
```

### Extension API Endpoints
The extension uses these Next.js API routes:
- `GET /api/extension/search?q={query}&limit=5` - Search games
- `GET /api/extension/game/{id}` - Get game details with finalboss.io URL

### Publishing
ZIP file for Chrome Web Store: `chrome-extension/finalboss-extension.zip`
Privacy policy: `/privacy-policy#chrome-extension`

## Commands

```bash
npm run dev       # Start development server
npm run build     # Production build
npm run start     # Start production server
npm run lint      # Run ESLint
npm run codegen   # Generate GraphQL types
```

## Environment Variables

```
NEXT_PUBLIC_WORDPRESS_URL=https://backend.finalboss.io
NEXT_PUBLIC_BASE_URL=https://finalboss.io
```

## URL Structure

- `/` - Homepage
- `/game/{slug}` - Game detail page (accepts slug or IGDB ID)
- `/games` - All games listing
- `/gaming` - Gaming news category
- `/guides` - Guides section
- `/reviews` - Reviews section
- `/{slug}` - Individual article pages

## Game Hub Slug Policy (one game = one `/game/*` URL)

**Hard rule when adding a local game hub to `app/lib/game-hub/registry.ts`.** A game
must have exactly ONE indexable `/game/{slug}` URL. Never mint a new slug for a game
that already has a page — that splits SEO equity across duplicate URLs (this bit us
with GTA VI `grand-theft-auto-vi` vs the ranked `gta-6`, and Diablo IV `diablo-iv` vs
`diablo-4`; both fixed in `21421f7`).

Before choosing a slug:
1. **Check Search Console** for existing `/game/*` pages for that game — IGDB
   auto-creates a slug whenever someone searches it in the site's game bar, so a page
   may already exist and rank. Query GSC by page-regex on the game's name.
2. **Use the slug that already holds equity** (clicks/impressions) as the URL slug —
   set both `game.slug` and the `registry.ts` key to it. Do NOT default to the
   IGDB-canonical name just because it's "correct."
3. **If the Knowledge-API entity is keyed on a different slug**, set
   `GameData.knowledgeSlug` to the KG key. URL identity (SEO) is decoupled from
   Knowledge-API identity — never bend the URL to match the KG.
4. **When superseding an old slug**, add a permanent redirect in `next.config.js` for
   both `/game/<old>` and `/game/<old>/:path*` → the canonical. This also intercepts
   the IGDB search-bar auto-create path so the duplicate can't respawn.

## Caching Strategy

- ISR (Incremental Static Regeneration): 1-hour revalidate on **all** content
  routes, including `/[slug]`. Do not lower this — the article route carries ~94%
  of site traffic across 6k+ posts, and at `revalidate = 60` it alone accounted
  for the majority of the project's Vercel function-duration bill.
- Freshness comes from **on-demand revalidation**, not a short window. Two paths,
  both calling `revalidatePath()`:
  1. `GET /api/cron/revalidate-recent` — Vercel Cron, every 5 min. Polls WP for
     posts `modified_after` the last 15 min and purges them plus `/` and
     `/articles`. This is the **primary** mechanism: it needs nothing from
     WordPress, and the overlapping lookback window means a failed run
     self-corrects. Widen temporarily with `REVALIDATE_LOOKBACK_MINUTES` to
     backfill after an incident.
  2. `POST /api/notifications/article-published` — optional push from WordPress
     for instant purges. Currently inert: `MOBILE_NOTIFICATIONS_WEBHOOK_SECRET`
     is not set in production, so it 401s. The cron covers this case.
- **Caching a route also caches its 404s.** If a URL is requested before its
  article is live, the 404 sticks until purged — which is exactly why the cron
  above is not optional. Do not enable route caching here without it.
- GraphQL: cache-first client-side, `no-cache` server-side (ISR is the server
  cache layer). Article + gameTags are fetched in ONE combined query
  (`GET_POST_BY_SLUG_WITH_TAGS`), with an automatic fallback to two queries on
  backends whose schema lacks `post.gameTags`.
- IGDB responses: 1-hour server-side cache
- Images: 30-day minimum cache TTL, WebP only (no AVIF)
- Functions: 1024 MB (`vercel.json`) — these are I/O-bound on WordPress, not
  CPU-bound

## Code Patterns

### IGDB Data Flow
1. Raw IGDB response from WordPress proxy
2. Transform via `IGDBClient.transformGameData()`
3. Normalized `IGDBGame` interface
4. Stored in WordPress as JSON (for persistence)

### Game Page Logic (`app/game/[slug]/page.tsx`)
1. Try WordPress game tag lookup by slug
2. If not found and slug is numeric, fetch from IGDB
3. Auto-create WordPress game tag if needed
4. Redirect to canonical slug URL

### SEO
- Dynamic metadata generation per page
- JSON-LD structured data (VideoGame schema)
- Canonical URLs
- Open Graph tags

## Ad Monetization Follow-Up (Review Dec 10–15, 2026)

Deployed on Dec 1, 2026 (`c201a45` — site-wide Mediavine Journey upgrades: 300px article right rail with `article-rail-top` + sticky `article-rail-sticky` via `data-slot="sidebar"`, end-of-article/related slots, homepage sticky rail + 3 band slots, GTA 6 map ultrawide rails + below-map leaderboard, Game Hubs & Hardware `/gaming-laptops` + `/handhelds` slots; plus Journey dashboard: Desktop PageSpeed OFF, Mobile Header Offset `64px`).

**Baseline (Oct 31 – Nov 29, 2026):**
- Total: 26,593 views · $115.34 dashboard ($106.34 page-level CSV) · $4.00–$4.34 RPM · $0.45 CPM (90.6% US)
- Ad Units split: Adhesion $53.01 (46%), Content $43.40 (37.6%), Video $18.93 (16.4%), **Sidebar $0.00 (0%)**
- Under-monetized baselines: `/` ($0.20 RPM), `/game/gta-6/map` ($0.72 RPM), short articles `<12 imp/pv` ($1.83 RPM)

**Checklist for Dec 10–15, 2026:**
1. **Verify `Sidebar` unit revenue** in Mediavine Journey → Analytics → Ad Units (confirm `#sidebar_wrapper` via `data-slot="sidebar"` is earning and reporting properly; keep `Sidebar Selector` empty unless we decide to migrate off `data-slot="sidebar"`).
2. **Compare RPM lift** vs Nov baseline on articles, `/` homepage, `/game/gta-6/map`, game hubs, and `/gaming-laptops` + `/handhelds`.
3. **Check Google MCM status** (`window.$adManagementConfig.web.model.google` / `mcmStatusApproved` — was `false` on Dec 1, holding US CPM at ~$0.45). Follow up with Journey support if still `false`.
4. **Verify GA4 connection & 2FA** in Mediavine Journey (`Devices (by revenue)` and `Sessions` were empty on Dec 1).
5. **Check `finalboss.fr` monetization** if ready to register a separate Journey site UUID for the French domain (currently `app/layout.tsx` uses the `finalboss.io` UUID).


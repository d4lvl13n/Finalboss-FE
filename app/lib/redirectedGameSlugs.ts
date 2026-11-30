// Game slugs whose /game/<slug> page permanently redirects (see redirects() in
// next.config.js). WordPress creates a tag for them whenever someone searches
// the game in the site's game bar, so they show up in tag lists. Never link to
// them: a link to a redirect splits ranking between two addresses.
// No imports on purpose: the games index (browser code) uses this too.
export const REDIRECTED_GAME_SLUGS: ReadonlySet<string> = new Set(['grand-theft-auto-vi', 'diablo-iv', 'roblox']);

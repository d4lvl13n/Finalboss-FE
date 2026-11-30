// Cuts Rockstar's printable Leonida map into the tiles used by the interactive map.
//
// Get the source: rockstargames.com/VI/media/artwork-wallpapers
//   → "Leonida Map & Cover Art Poster" → "Leonida Map - Printable" → unzip.
//
//   node scripts/build-gta6-map-tiles.mjs <path/to/Leonida_Map_Poster_Printable.jpg>
//
// The output is committed. Run this again only when Rockstar publishes a new map,
// and bump VERSION so browsers do not keep the old tiles.
import assert from 'node:assert/strict';
import { mkdir, rm, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

const VERSION = 'v1';
// Pin positions are stored in this pixel space (see app/lib/gta6-map.ts).
const WIDTH = 5775;
const HEIGHT = 7900;
const TILE = 512;
const MAX_LEVEL = 4; // level 4 is full size; each level below halves it
const OVERVIEW_WIDTH = 1080;
const QUALITY = 80;
// Preview picture for search results and social networks: Vice City, in full-size pixels.
const SHARE_CROP = { left: 2300, top: 3150, width: 3200, height: 1680 };

const source = process.argv[2];
assert.ok(source, 'Usage: node scripts/build-gta6-map-tiles.mjs <Leonida_Map_Poster_Printable.jpg>');

const meta = await sharp(source).metadata();
assert.deepEqual(
  [meta.width, meta.height], [WIDTH, HEIGHT],
  `Expected a ${WIDTH}x${HEIGHT} map, got ${meta.width}x${meta.height}. Pins would be misplaced.`,
);

const output = resolve(import.meta.dirname, '../public/gta-6-map');
const tiles = resolve(output, 'tiles', VERSION);
await rm(tiles, { recursive: true, force: true });

// The printable file is CMYK. sharp converts it through its embedded profile.
const base = await sharp(source).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
const raw = { width: base.info.width, height: base.info.height, channels: base.info.channels };

let count = 0;
for (let level = MAX_LEVEL; level >= 0; level -= 1) {
  const scale = 2 ** (level - MAX_LEVEL);
  const width = Math.ceil(WIDTH * scale);
  const height = Math.ceil(HEIGHT * scale);
  const image = await sharp(base.data, { raw }).resize(width, height, { fit: 'fill' }).raw().toBuffer();
  const levelRaw = { width, height, channels: raw.channels };

  for (let x = 0; x * TILE < width; x += 1) {
    const folder = resolve(tiles, String(level), String(x));
    await mkdir(folder, { recursive: true });
    for (let y = 0; y * TILE < height; y += 1) {
      const tileWidth = Math.min(TILE, width - x * TILE);
      const tileHeight = Math.min(TILE, height - y * TILE);
      // Edge tiles are padded with transparency so every file has the same size.
      await sharp(image, { raw: levelRaw })
        .extract({ left: x * TILE, top: y * TILE, width: tileWidth, height: tileHeight })
        .ensureAlpha()
        .extend({ right: TILE - tileWidth, bottom: TILE - tileHeight, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: QUALITY })
        .toFile(resolve(folder, `${y}.webp`));
      count += 1;
    }
  }
}

// Shown before the interactive map starts, and to readers without JavaScript.
await sharp(base.data, { raw }).resize({ width: OVERVIEW_WIDTH }).webp({ quality: 72 })
  .toFile(resolve(output, 'leonida-overview.webp'));
await sharp(base.data, { raw }).extract(SHARE_CROP).resize(1200, 630).jpeg({ quality: 82, mozjpeg: true })
  .toFile(resolve(output, 'og.jpg'));

const overview = await stat(resolve(output, 'leonida-overview.webp'));
const share = await stat(resolve(output, 'og.jpg'));
console.log(`${count} tiles written to public/gta-6-map/tiles/${VERSION}; overview ${Math.round(overview.size / 1024)} KB; share image ${Math.round(share.size / 1024)} KB.`);

// Tells Bing (and the other IndexNow engines) that the GTA 6 map pages changed,
// so they are crawled within hours instead of weeks. Run after a release that
// changes the map, once it is live on both sites:
//
//   node scripts/indexnow-map.mjs
//
// The key is public by design: the engines read it back from /<key>.txt to
// check that the sender controls the site.
const key = 'b6ed725423d11657bdd1167c65e3513c';
const sites = {
  'finalboss.io': ['/game/gta-6/map', '/game/gta-6/map/collectible-cards', '/game/gta-6/map/stunt-jumps', '/game/gta-6/map/waink-scans'],
  'www.finalboss.fr': ['/game/gta-6/map', '/game/gta-6/map/cartes-a-collectionner', '/game/gta-6/map/sauts-uniques', '/game/gta-6/map/scans-waink'],
};

for (const [host, paths] of Object.entries(sites)) {
  const urlList = paths.map(path => `https://${host}${path}`);
  // Refuse to announce pages that are not really there.
  for (const url of [`https://${host}/${key}.txt`, ...urlList]) {
    const response = await fetch(url, { redirect: 'manual' });
    if (response.status !== 200) throw new Error(`${url} answers ${response.status}: publish first.`);
  }
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList }),
  });
  if (!response.ok) throw new Error(`IndexNow refused ${host}: ${response.status} ${await response.text()}`);
  console.log(`${host}: ${urlList.length} pages announced (${response.status}).`);
}

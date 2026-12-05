// Re-download the saved Champaign–Urbana restaurant list from OpenStreetMap.
// Run from the server folder:  node scripts/refresh-restaurants.mjs
import { writeFileSync } from 'node:fs';

const CENTER = { lat: 40.1106, lng: -88.2073 };
const RADIUS_KM = 40;
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const KEEP = new Set(['name', 'amenity', 'cuisine', 'opening_hours', 'addr:housenumber', 'addr:street', 'addr:city', 'website', 'contact:website', 'brand', 'brand:wikidata', 'description']);
const query = `[out:json][timeout:50];nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["name"](around:${RADIUS_KM * 1000},${CENTER.lat},${CENTER.lng});out center tags;`;

let elements;
for (let attempt = 0; attempt < 5 && !elements; attempt += 1) {
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': 'PickleClassDemo/1.0 (university class project)', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(60000),
      });
      const text = await res.text();
      if (res.ok && text.startsWith('{')) {
        elements = JSON.parse(text).elements;
        console.log(`Got ${elements.length} places from ${url}`);
        break;
      }
      console.log(`${url} is busy (${res.status}), trying the next one…`);
    } catch (err) {
      console.log(`${url} failed: ${err.message}`);
    }
  }
  if (!elements) await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
}
if (!elements) {
  console.error('All map servers were busy. Try again in a few minutes.');
  process.exit(1);
}

const out = elements
  .map((e) => ({
    type: e.type,
    id: e.id,
    lat: e.lat ?? e.center?.lat,
    lon: e.lon ?? e.center?.lon,
    tags: Object.fromEntries(Object.entries(e.tags).filter(([k]) => KEEP.has(k) || k.startsWith('diet:'))),
  }))
  .filter((e) => e.lat != null);

writeFileSync(
  new URL('../src/data/champaign-urbana-restaurants.json', import.meta.url),
  JSON.stringify({
    _about: 'Restaurants, cafes and fast food within 40 km of Champaign, IL, from OpenStreetMap (© OpenStreetMap contributors, ODbL). Refresh with: node scripts/refresh-restaurants.mjs',
    fetched: new Date().toISOString().slice(0, 10),
    center: CENTER,
    radiusKm: RADIUS_KM,
    elements: out,
  }),
);
console.log(`Saved ${out.length} places.`);

// "Watch out": cinemas near the group, from OpenStreetMap's free Nominatim
// search (no key). Nominatim asks for at most one request per second, a real
// User-Agent and caching, so requests are queued and results are kept for hours.

const UA = 'PickleClassDemo/1.0 (university class project)';
const BASE = 'https://nominatim.openstreetmap.org/search';
const TTL = 12 * 60 * 60 * 1000;

// Champaign–Urbana, used when the host gives no location (the class demo city).
export const DEFAULT_PLACE = { label: 'Champaign–Urbana, IL', lat: 40.1106, lng: -88.2073 };

const cache = new Map();
let queue = Promise.resolve();
let last = 0;

/** Run requests one at a time, at least 1.1 s apart. */
function politely(fn) {
  const run = queue.then(async () => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    try {
      return await fn();
    } finally {
      last = Date.now();
    }
  });
  queue = run.catch(() => {});
  return run;
}

async function nominatim(params) {
  const key = JSON.stringify(params);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const data = await politely(async () => {
    const url = new URL(BASE);
    for (const [k, v] of Object.entries({ format: 'jsonv2', addressdetails: '1', ...params })) url.searchParams.set(k, v);
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`OpenStreetMap responded ${res.status}`);
    return res.json();
  });
  cache.set(key, { at: Date.now(), data });
  return data;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** Turn the host's input into a point: their coordinates, a typed place, or the demo city. */
export async function resolvePlace({ location, lat, lng }) {
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { label: location || 'Your location', lat, lng };
  if (location) {
    const [hit] = await nominatim({ q: location, limit: '1' });
    if (hit) return { label: hit.name || location, lat: Number(hit.lat), lng: Number(hit.lon) };
  }
  return DEFAULT_PLACE;
}

/** Cinemas within radiusKm of a point, nearest first. */
export async function theatresNear({ lat, lng }, radiusKm = 16) {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  const results = await nominatim({
    q: 'cinema',
    limit: '20',
    bounded: '1',
    viewbox: [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map((n) => n.toFixed(4)).join(','),
  });
  const seen = new Set();
  return results
    .filter((r) => r.name && !seen.has(r.name) && seen.add(r.name))
    .map((r) => {
      const a = r.address || {};
      const street = [a.house_number, a.road].filter(Boolean).join(' ');
      const town = a.city || a.town || a.village || '';
      return {
        name: r.name,
        address: [street, town].filter(Boolean).join(', '),
        distanceKm: Math.round(haversineKm(lat, lng, Number(r.lat), Number(r.lon)) * 10) / 10,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([r.name, street, town].filter(Boolean).join(' '))}`,
      };
    })
    .filter((t) => t.distanceKm <= radiusKm * 1.2)
    .sort((x, y) => x.distanceKm - y.distanceKm)
    .slice(0, 8);
}

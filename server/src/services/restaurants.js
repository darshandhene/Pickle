import { config } from '../config.js';
// Real restaurants near the group, from OpenStreetMap through the free Overpass
// API (no key). OpenStreetMap has names,
// cuisines, addresses, opening hours, websites and diet tags, but no ratings,
// prices or photos, so cards use a photo of the cuisine instead.

import { readFileSync, readdirSync } from 'node:fs';

// A saved copy of every place around Champaign–Urbana (the demo city), so the
// demo works instantly even when the free map servers are busy.
const SNAPSHOT = JSON.parse(readFileSync(new URL('../data/champaign-urbana-restaurants.json', import.meta.url), 'utf8'));

// Pickle only offers places in Champaign, Urbana and (when picked) Savoy.
const STADIUM = { lat: 40.0992, lng: -88.236 };
const TOWNS = new Set(['champaign', 'urbana', 'savoy']);
function townOf(el) {
  const city = (el.tags['addr:city'] || '').trim().toLowerCase();
  if (city) return TOWNS.has(city) ? city : null;
  // No town on the map: keep it only if it's in town and open to the public
  // (not a student dining hall or a stadium food stand).
  if (/dining hall/i.test(el.tags.name)) return null;
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (!(lat > 40.04 && lat < 40.18 && lng > -88.32 && lng < -88.15)) return null;
  if (haversineKm(lat, lng, STADIUM.lat, STADIUM.lng) < 0.25) return null;
  if (lat < 40.075) return 'savoy';
  return lng < -88.229 ? 'champaign' : 'urbana'; // Wright Street is the city line
}

function localPlaces(elements) {
  return elements.flatMap((element) => {
    if (!element.tags?.name) return [];
    const town = townOf(element);
    return town ? [{ ...element, town }] : [];
  });
}

const CU_PLACES = localPlaces(SNAPSHOT.elements);

const UA = 'PickleClassDemo/1.0 (university class project)';
const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const TTL = 12 * 60 * 60 * 1000;
const RADII_KM = [3, 8, 16, 40]; // fetch the next size up and filter locally, so the slider doesn't refetch
// Several dish photos per cuisine, for places without a photo of their own.
const GALLERY = JSON.parse(readFileSync(new URL('../data/cuisine-photos.json', import.meta.url), 'utf8'));

// OpenStreetMap cuisine values -> the wizard's cuisine chips.
const CUISINE_MAP = {
  American: ['american', 'steak_house', 'barbecue', 'bbq', 'southern', 'chicken', 'wings', 'breakfast', 'diner', 'sandwich', 'seafood', 'brunch', 'soul_food', 'cajun'],
  Burgers: ['burger'],
  Cafe: ['coffee_shop', 'cafe', 'donut', 'bubble_tea', 'tea', 'juice', 'bakery', 'crepe', 'dessert'],
  Chinese: ['chinese', 'hot_pot', 'dumpling', 'dim_sum', 'szechuan', 'sichuan', 'cantonese', 'taiwanese', 'malatang', 'yunnan'],
  Indian: ['indian', 'nepalese', 'himalayan', 'pakistani', 'bangladeshi'],
  Italian: ['italian', 'pasta'],
  Japanese: ['japanese', 'sushi', 'ramen', 'udon'],
  Korean: ['korean'],
  Mediterranean: ['mediterranean', 'greek'],
  Mexican: ['mexican', 'tex-mex', 'latin_american', 'burrito', 'tacos'],
  'Middle Eastern': ['middle_eastern', 'lebanese', 'turkish', 'kebab', 'falafel', 'shawarma', 'arab', 'persian'],
  Pizza: ['pizza', 'calzone'],
  Thai: ['thai', 'lao'],
  Vegan: ['vegan', 'vegetarian'],
  Vietnamese: ['vietnamese', 'pho'],
};
const CHIP_FOR = Object.fromEntries(Object.entries(CUISINE_MAP).flatMap(([chip, keys]) => keys.map((k) => [k, chip])));
const PRICEY = new Set(['steak_house', 'fine_dining']);

// Photos saved in server/restaurant-photos, named after the restaurant (siam-terrace.jpg).
const PHOTO_DIR = new URL('../../restaurant-photos/', import.meta.url);
export const photoSlug = (name) =>
  name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’`]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function savedPhotos() {
  try {
    return new Map(
      readdirSync(PHOTO_DIR)
        .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
        .map((f) => [f.replace(/\.[^.]+$/, '').toLowerCase(), f]),
    );
  } catch {
    return new Map();
  }
}

const cache = new Map();
let queue = Promise.resolve();

const pretty = (s) => s.replace(/_/g, ' ').split(' ').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

// --- Opening hours -------------------------------------------------------------
// Understands the common forms ("Mo-Fr 11:00-22:00; Sa,Su 10:00-23:00", "24/7",
// "Mo off", split shifts, past midnight). Anything fancier counts as unknown.

const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function expandDays(spec) {
  const out = new Set();
  for (const part of spec.split(',')) {
    const [a, b] = part.split('-');
    const i = DAYS.indexOf(a);
    const j = b ? DAYS.indexOf(b) : i;
    if (i < 0 || j < 0) return null;
    for (let d = i; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === j) break;
    }
  }
  return out;
}

/** Returns { 0..6: [[startMin, endMin], ...] } or null when unreadable. */
export function parseHours(text) {
  if (!text) return null;
  const s = text.trim();
  if (s === '24/7') return Object.fromEntries(DAYS.map((_, d) => [d, [[0, 1440]]]));
  const week = {};
  for (const raw of s.split(';')) {
    const rule = raw.trim();
    if (!rule) continue;
    if (/^(PH|SH)\b/.test(rule)) continue; // holidays: ignore
    const m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)?\s*(.*)$/);
    if (!m) return null;
    const days = m[1] ? expandDays(m[1].replace(/,$/, '')) : new Set([0, 1, 2, 3, 4, 5, 6]);
    if (!days) return null;
    const times = m[2].trim();
    if (/^(off|closed)$/i.test(times)) {
      for (const d of days) week[d] = [];
      continue;
    }
    const spans = [];
    for (const t of times.split(',')) {
      const tm = t.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\+?$/);
      if (!tm) return null;
      const start = Number(tm[1]) * 60 + Number(tm[2]);
      let end = Number(tm[3]) * 60 + Number(tm[4]);
      if (end <= start) end += 1440; // closes after midnight
      spans.push([start, end]);
    }
    for (const d of days) week[d] = spans; // later rules override earlier ones, as in OSM
  }
  return Object.keys(week).length ? week : null;
}

function isOpenAt(week, date) {
  const d = date.getDay();
  const min = date.getHours() * 60 + date.getMinutes();
  const today = week[d] || [];
  const yesterday = week[(d + 6) % 7] || [];
  return today.some(([a, b]) => min >= a && min < b) || yesterday.some(([, b]) => b > 1440 && min < b - 1440);
}

const clock = (m) => {
  const h = Math.floor(m / 60) % 24;
  const mm = m % 60;
  const label = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${label}${mm ? `:${String(mm).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};

function todayLabel(week, date) {
  if (!week) return undefined;
  const spans = week[date.getDay()];
  if (!spans) return undefined;
  if (!spans.length) return 'Closed today';
  if (spans.length === 1 && spans[0][0] === 0 && spans[0][1] === 1440) return 'Open 24 hours';
  return `Today ${spans.map(([a, b]) => `${clock(a)} – ${clock(b)}`).join(', ')}`;
}

// --- Overpass ----------------------------------------------------------------

async function overpass(query) {
  let lastErr;
  for (const url of SERVERS) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`Overpass responded ${res.status}`);
      const text = await res.text();
      if (!text.startsWith('{')) throw new Error('Overpass sent an error page (busy)');
      return JSON.parse(text).elements || [];
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

/** Every named restaurant, cafe and local fast-food spot around a point (cached, one request at a time). */
function placesAround(lat, lng, radiusKm) {
  const c = SNAPSHOT.center;
  if (config.discoveryOffline || haversineKm(lat, lng, c.lat, c.lng) + radiusKm <= SNAPSHOT.radiusKm) return Promise.resolve(CU_PLACES);
  const r = RADII_KM.find((x) => x >= radiusKm) || RADII_KM.at(-1);
  const key = `${lat.toFixed(3)},${lng.toFixed(3)},${r}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.data;
  const data = (queue = queue.catch(() => {}).then(() =>
    overpass(`[out:json][timeout:25];nwr["amenity"~"^(restaurant|fast_food|cafe)$"]["name"](around:${r * 1000},${lat},${lng});out center tags 2000;`).then(localPlaces),
  ));
  cache.set(key, { at: Date.now(), data });
  data.catch(() => cache.delete(key));
  return data;
}

const cuisinesOf = (t) => (t.cuisine || '').toLowerCase().split(/[;,]/).map((s) => s.trim()).filter(Boolean);
const chipOf = (t) => cuisinesOf(t).map((c) => CHIP_FOR[c]).find(Boolean) || (t.amenity === 'cafe' ? 'Cafe' : '');
const galleryOf = (t) => GALLERY[chipOf(t)] || (cuisinesOf(t).includes('ethiopian') ? GALLERY.Ethiopian : GALLERY.Restaurant);

// Give each place its own stand-in photo: places sharing a gallery take turns through it,
// so eight Indian restaurants show eight different dishes. Fixed per place, so it never changes.
const STAND_IN = new Map();
{
  const turns = new Map();
  for (const el of [...CU_PLACES].sort((a, b) => a.id - b.id)) {
    const list = galleryOf(el.tags);
    const i = turns.get(list) || 0;
    turns.set(list, i + 1);
    STAND_IN.set(`${el.type}${el.id}`, list[i % list.length]);
  }
}

function toOption(el, origin, now, photos) {
  const t = el.tags;
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  const raw = cuisinesOf(t);
  const chip = chipOf(t);
  const diet = (k) => ['yes', 'only'].includes(t[`diet:${k}`]);
  const tags = [];
  if (diet('vegetarian') || diet('vegan') || raw.includes('vegan') || raw.includes('vegetarian')) tags.push('vegetarian');
  if (diet('vegan') || raw.includes('vegan')) tags.push('vegan');
  if (diet('gluten_free')) tags.push('gluten-free');
  if (diet('halal')) tags.push('halal');
  const week = parseHours(t.opening_hours);
  const street = [t['addr:housenumber'], t['addr:street']].filter(Boolean).join(' ');
  const address = [street, t['addr:city']].filter(Boolean).join(', ');
  const site = [t.website, t['contact:website']].find((u) => /^https?:\/\//.test(u || ''));
  return {
    id: `osm_${el.type[0]}${el.id}`,
    title: t.name,
    subtitle: raw.length ? raw.slice(0, 2).map(pretty).join(' · ') : t.amenity === 'cafe' ? 'Cafe' : 'Restaurant',
    cuisine: chip,
    emoji: '🍽️',
    image: photos.has(photoSlug(t.name)) ? `/api/restaurant-photos/${encodeURIComponent(photos.get(photoSlug(t.name)))}` : STAND_IN.get(`${el.type}${el.id}`) || galleryOf(t)[0],
    ownPhoto: photos.has(photoSlug(t.name)),
    distanceKm: lat != null ? Math.round(haversineKm(origin.lat, origin.lng, lat, lng) * 10) / 10 : undefined,
    openNow: week ? isOpenAt(week, now) : undefined,
    hours: todayLabel(week, now),
    address: address || undefined,
    overview: t.description,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([t.name, address].filter(Boolean).join(' '))}`,
    menuUrl: site,
    tags,
    town: el.town,
    // A rough price guess, used only for the budget filter (OpenStreetMap has no prices).
    priceGuess: t.amenity === 'restaurant' ? (raw.some((c) => PRICEY.has(c)) ? 3 : 2) : 1,
    chain: Boolean(t.brand || t['brand:wikidata']),
    amenity: t.amenity,
  };
}

/** Real places that fit the filters, nearest-ish first. */
export async function osmRestaurants(origin, f) {
  const now = new Date();
  const elements = await placesAround(origin.lat, origin.lng, f.radiusKm);
  const photos = savedPhotos();
  const seen = new Set();
  return elements
    .map((el) => toOption(el, origin, now, photos))
    .filter(
      (o) =>
        !(o.amenity === 'fast_food' && o.chain) && // skip national fast-food chains
        (!origin.cities || origin.cities.includes(o.town)) &&
        (o.town !== 'savoy' || origin.savoy) &&
        !seen.has(o.title) && seen.add(o.title) &&
        (o.distanceKm == null || o.distanceKm <= f.radiusKm) &&
        o.priceGuess <= Math.max(f.priceMax, 1) &&
        (!f.cuisine || o.cuisine === f.cuisine) &&
        f.dietary.every((d) => o.tags.includes(d)) &&
        (!f.openNow || o.openNow === true),
    )
    .map(({ priceGuess, chain, amenity, cuisine, town, ...o }) => o);
}

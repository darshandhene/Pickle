// The places a group can pick instead of typing a location. Keep the ids and
// labels in sync with client/src/lib/constants.js (AREAS).
//
// "city" areas only show places in that city; the others are neighbourhoods,
// used as the point distances are measured from.

export const AREAS = {
  champaign: { label: 'Champaign', lat: 40.1164, lng: -88.2434, city: 'champaign' },
  urbana: { label: 'Urbana', lat: 40.1118, lng: -88.2077, city: 'urbana' },
  campustown: { label: 'Campustown', lat: 40.1101, lng: -88.229 }, // Green & Wright
  'downtown-champaign': { label: 'Downtown Champaign', lat: 40.1164, lng: -88.2434 }, // Neil & Main
  'downtown-urbana': { label: 'Downtown Urbana', lat: 40.1118, lng: -88.2077 }, // Main & Race
  'uiuc-campus': { label: 'UIUC Campus', lat: 40.1075, lng: -88.2272 }, // Main Quad
  savoy: { label: 'Savoy', lat: 40.0548, lng: -88.2517, city: 'savoy' },
};

export const DEFAULT_AREA = 'champaign';
const CAMPUS = AREAS['uiuc-campus'];

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const a = Math.sin(toRad(lat2 - lat1) / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(toRad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** True when a point is in or right around Champaign–Urbana–Savoy. */
export const inTown = (lat, lng) => haversineKm(lat, lng, CAMPUS.lat, CAMPUS.lng) < 15;

const coords = (raw) => {
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  return raw.lat != null && raw.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && inTown(lat, lng) ? { lat, lng } : null;
};

/** Whitelist the area fields from the create-room form. */
export function sanitizeArea(raw = {}) {
  const here = coords(raw);
  const from = Array.isArray(raw.from)
    ? [...new Set(raw.from.filter((a) => Object.hasOwn(AREAS, a) || (a === 'me' && here)))].slice(0, 7)
    : [];
  let area = raw.area === 'near' || raw.area === 'middle' || Object.hasOwn(AREAS, raw.area) ? raw.area : DEFAULT_AREA;
  if (area === 'near' && !here) area = DEFAULT_AREA;
  return { area, from: area === 'middle' ? from : [], lat: here?.lat ?? null, lng: here?.lng ?? null };
}

const listJoin = (xs) => (xs.length <= 2 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/**
 * Turn the picked area into a point to measure from, a label, and which cities'
 * places to show (null = any in town). Savoy's places only appear when Savoy is picked.
 */
export function resolveArea(f) {
  if (f.area === 'near' && f.lat != null) {
    return { label: 'Near you', lat: f.lat, lng: f.lng, cities: null, savoy: true };
  }
  if (f.area === 'middle' && f.from.length >= 2) {
    const points = f.from.map((a) => (a === 'me' ? { label: 'you', lat: f.lat, lng: f.lng } : AREAS[a]));
    return {
      label: `Halfway between ${listJoin(points.map((p) => p.label))}`,
      lat: points.reduce((t, p) => t + p.lat, 0) / points.length,
      lng: points.reduce((t, p) => t + p.lng, 0) / points.length,
      cities: null,
      savoy: f.from.includes('savoy'),
    };
  }
  const a = AREAS[f.area] || AREAS[f.from[0]] || AREAS[DEFAULT_AREA];
  return { label: a.label, lat: a.lat, lng: a.lng, cities: a.city ? [a.city] : null, savoy: a.city === 'savoy' };
}

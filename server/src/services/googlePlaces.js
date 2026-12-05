import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { haversineKm, inTown, resolveArea } from './areas.js';

const PRICE_LEVELS = ['PRICE_LEVEL_FREE', 'PRICE_LEVEL_INEXPENSIVE', 'PRICE_LEVEL_MODERATE', 'PRICE_LEVEL_EXPENSIVE', 'PRICE_LEVEL_VERY_EXPENSIVE'];
const PHOTO_NAME = /^places\/[\w-]{1,256}\/photos\/[\w-]{1,1024}$/;
const PHOTO_KIND = 'places-photo';
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

async function geocode(location) {
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.search = new URLSearchParams({ address: location, components: 'country:US', region: 'us', key: config.googlePlacesKey });
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
  if (!response.ok) throw new Error('Google geocoding unavailable.');
  const { status, results } = await response.json();
  if (status === 'ZERO_RESULTS') return null;
  if (status !== 'OK') throw new Error('Google geocoding unavailable.');
  const point = results?.[0]?.geometry?.location;
  return point && Number.isFinite(point.lat) && Number.isFinite(point.lng) && inTown(point.lat, point.lng)
    ? { lat: point.lat, lng: point.lng }
    : null;
}

function placesHeaders(fieldMask) {
  return {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': config.googlePlacesKey,
    ...(fieldMask && { 'X-Goog-FieldMask': fieldMask }),
  };
}

function externalUrl(value) {
  if (typeof value !== 'string') return undefined;
  const url = value.startsWith('//') ? `https:${value}` : value;
  return /^https?:\/\//i.test(url) && URL.canParse(url) ? url : undefined;
}

function liveCard(place, distanceKm) {
  const photo = place.photos?.[0];
  const ticket = PHOTO_NAME.test(photo?.name)
    ? jwt.sign({ typ: PHOTO_KIND, name: photo.name }, config.jwtSecret, { expiresIn: '5m' })
    : null;
  return {
    id: place.id,
    title: place.displayName?.text,
    address: place.formattedAddress,
    distanceKm: Math.round(distanceKm * 10) / 10,
    mapsUrl: externalUrl(place.googleMapsUri),
    menuUrl: externalUrl(place.websiteUri),
    attributions: place.attributions?.map((credit) => ({ name: credit.provider, uri: externalUrl(credit.providerUri) })),
    image: ticket ? `/api/photos/place?ticket=${encodeURIComponent(ticket)}` : '',
    photoMapsUrl: ticket ? externalUrl(photo.googleMapsUri) : undefined,
    photoCredits: ticket ? photo.authorAttributions?.map(({ displayName, uri, photoUri }) => ({
      name: displayName, uri: externalUrl(uri), photoUri: externalUrl(photoUri),
    })) : undefined,
  };
}

export async function previewGooglePlaces(filters, location) {
  const origin = location ? await geocode(location) : resolveArea(filters);
  if (!origin) return null;
  const body = {
    textQuery: [...filters.dietary, filters.cuisine, 'restaurants'].filter(Boolean).join(' '),
    includedType: 'restaurant',
    strictTypeFiltering: true,
    pageSize: 20,
    openNow: filters.openNow || undefined,
    priceLevels: filters.priceMax < 4 ? PRICE_LEVELS.slice(1, filters.priceMax + 1) : undefined,
    locationBias: {
      circle: { center: { latitude: origin.lat, longitude: origin.lng }, radius: filters.radiusKm * 1000 },
    },
  };
  const fields = ['id', 'displayName', 'formattedAddress', 'location', 'photos', 'googleMapsUri', 'websiteUri', 'attributions'];
  if (filters.priceMax < 4) fields.push('priceLevel');
  if (filters.openNow) fields.push('currentOpeningHours.openNow');
  if (filters.dietary.includes('vegetarian')) fields.push('servesVegetarianFood');
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: placesHeaders(fields.map((field) => `places.${field}`).join(',')),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!response.ok) throw new Error('Google Places unavailable.');
  const { places = [] } = await response.json();
  const matches = places.flatMap((place) => {
    const point = place.location;
    if (!place.id || !place.displayName?.text || !Number.isFinite(point?.latitude) || !Number.isFinite(point?.longitude)) return [];
    const distance = haversineKm(origin.lat, origin.lng, point.latitude, point.longitude);
    const town = (place.formattedAddress || '').match(/\b(Champaign|Urbana|Savoy), IL\b/)?.[1]?.toLowerCase();
    const price = PRICE_LEVELS.indexOf(place.priceLevel);
    if (distance > filters.radiusKm || !town || (origin.cities && !origin.cities.includes(town))) return [];
    if (town === 'savoy' && !location && !origin.savoy) return [];
    if (filters.openNow && !place.currentOpeningHours?.openNow) return [];
    if (filters.priceMax < 4 && (price < 0 || price > filters.priceMax)) return [];
    if (filters.dietary.includes('vegetarian') && place.servesVegetarianFood !== true) return [];
    return [{ place, distance }];
  });
  return {
    source: 'google',
    count: matches.length,
    options: matches.slice(0, 3).map(({ place, distance }) => liveCard(place, distance)),
    notice: 'Google Maps preview only. Pickle uses OpenStreetMap for the shared deck. Cuisine and dietary search terms may need confirmation with the restaurant.',
  };
}

export async function fetchPlacePhoto(ticket) {
  if (!config.googlePlacesKey || config.discoveryOffline || typeof ticket !== 'string' || ticket.length > 2400) return null;
  let photo;
  try {
    photo = jwt.verify(ticket, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return null;
  }
  if (photo.typ !== PHOTO_KIND || !PHOTO_NAME.test(photo.name)) return null;
  const signal = AbortSignal.timeout(8000);
  const url = `https://places.googleapis.com/v1/${photo.name}/media?maxWidthPx=900&skipHttpRedirect=true`;
  const response = await fetch(url, { headers: placesHeaders(), signal, redirect: 'error' });
  if (!response.ok) return null;
  const { photoUri } = await response.json();
  if (typeof photoUri !== 'string' || !URL.canParse(photoUri)) return null;
  const imageUrl = new URL(photoUri);
  if (imageUrl.origin !== 'https://lh3.googleusercontent.com' || imageUrl.username || imageUrl.password) return null;
  const image = await fetch(imageUrl, { signal, redirect: 'error' });
  const type = image.headers.get('content-type')?.split(';')[0];
  if (!image.ok || !IMAGE_TYPES.has(type) || Number(image.headers.get('content-length')) > MAX_PHOTO_BYTES || !image.body) {
    await image.body?.cancel();
    return null;
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of image.body) {
    size += chunk.length;
    if (size > MAX_PHOTO_BYTES) return null;
    chunks.push(chunk);
  }
  return { type, body: Buffer.concat(chunks, size) };
}

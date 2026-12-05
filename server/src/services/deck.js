import { readFileSync } from 'node:fs';
import { config } from '../config.js';
import { CUISINES, DIETARY, GENRES, SAMPLE_RESTAURANTS, youtubeSearch } from './sampleData.js';
import { CUISINE_PHOTOS, SERVICES, STREAMING_FILMS } from './streamingData.js';
import { nowShowing } from './nowShowing.js';
import { theatresNear } from './theatres.js';
import { osmRestaurants } from './restaurants.js';
import { resolveArea, sanitizeArea } from './areas.js';

const ERAS = ['any', '2020s', '2010s', '2000s', 'classic', 'new'];
const eraMatch = (year, era) =>
  era === '2020s' ? year >= 2020
    : era === '2010s' ? year >= 2010 && year < 2020
      : era === '2000s' ? year >= 2000 && year < 2010
        : era === 'classic' ? year < 2000
          : era === 'new' ? year >= 2015
            : true;
const ERA_DATES = {
  '2020s': ['2020-01-01', undefined],
  '2010s': ['2010-01-01', '2019-12-31'],
  '2000s': ['2000-01-01', '2009-12-31'],
  classic: [undefined, '1999-12-31'],
  new: ['2015-01-01', undefined],
};
// TMDB watch-provider ids (US) for the streaming services the wizard offers.
const TMDB_PROVIDERS = { netflix: 8, prime: 9, disney: 337, max: 1899, hulu: 15, appletv: 350 };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

const DECK_SIZE = 20;

const clamp = (n, lo, hi, fallback) => {
  const x = Number(n);
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback;
};

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

/** Whitelist and clamp everything that comes from the create-room form. */
export function sanitizeFilters(category, raw = {}) {
  if (category === 'restaurants') {
    return {
      ...sanitizeArea(raw),
      radiusKm: clamp(raw.radiusKm, 1, 40, 5),
      priceMax: clamp(raw.priceMax, 1, 4, 4),
      cuisine: CUISINES.includes(raw.cuisine) ? raw.cuisine : '',
      dietary: Array.isArray(raw.dietary) ? raw.dietary.filter((d) => DIETARY.includes(d)) : [],
      openNow: Boolean(raw.openNow),
    };
  }
  // Movies: "in" = streaming at home, "out" = in theatres this month.
  return {
    mode: raw.mode === 'out' ? 'out' : 'in',
    services: Array.isArray(raw.services) ? [...new Set(raw.services.filter((s) => Object.hasOwn(SERVICES, s)))] : [],
    genre: Object.hasOwn(GENRES, raw.genre) ? raw.genre : '',
    minRating: clamp(raw.minRating, 0, 9, 0),
    era: ERAS.includes(raw.era) ? raw.era : 'any',
    ...sanitizeArea(raw),
    radiusKm: clamp(raw.radiusKm, 1, 60, 16),
  };
}

// --- Sample data --------------------------------------------------------------

function sampleRestaurants(f) {
  const hour = new Date().getHours();
  const isOpen = (r) => hour >= r.open && hour < r.close;
  const list = SAMPLE_RESTAURANTS.filter(
    (r) =>
      r.price <= f.priceMax &&
      r.distanceKm <= f.radiusKm &&
      (!f.cuisine || r.cuisine === f.cuisine) &&
      f.dietary.every((d) => r.tags.includes(d)) &&
      (!f.openNow || isOpen(r)),
  );
  return shuffle(list)
    .slice(0, DECK_SIZE)
    .map(({ open, close, cuisine, ...r }) => ({ ...r, image: CUISINE_PHOTOS[cuisine] || '', openNow: isOpen({ open, close }) }));
}

// "Watch in" catalogue: the hand-picked films plus a larger list built from
// Wikipedia/Wikidata (server/src/data/streaming-films.json), each with its poster.
const CATALOGUE = (() => {
  let extra = [];
  try {
    extra = JSON.parse(readFileSync(new URL('../data/streaming-films.json', import.meta.url), 'utf8')).films;
  } catch {
    /* only the hand-picked list */
  }
  const seen = new Set(STREAMING_FILMS.map((m) => slug(`${m.title} ${m.year}`)));
  return [...STREAMING_FILMS, ...extra.filter((m) => m.image && !seen.has(slug(`${m.title} ${m.year}`)))];
})();

const MIN_FILMS = 10;
const ERA_MID = { '2020s': 2023, '2010s': 2015, '2000s': 2005, classic: 1990, new: 2019, any: 2015 };

const toMovieCard = (m, close) => ({
  id: `st_${slug(`${m.title} ${m.year}`)}`,
  title: m.title,
  subtitle: m.genres.slice(0, 3).join(' · '),
  emoji: '🎬',
  image: m.image,
  year: m.year,
  overview: m.overview,
  tags: m.genres,
  services: m.services,
  detailsUrl: m.wiki,
  trailerUrl: youtubeSearch(`${m.title} ${m.year} official trailer`),
  ...(close ? { closeMatch: true } : {}),
});

/**
 * "Watch in": films matching every pick. When fewer than 10 do, the deck is topped
 * up with the closest matches (same genre on the same service from another decade,
 * then the same genre and decade on another service, …) and the room says so.
 */
function streamingMovies(f) {
  const onService = (m) => !f.services.length || m.services.some((s) => f.services.includes(s));
  const inGenre = (m) => !f.genre || m.genres.includes(f.genre);
  const inEra = (m) => eraMatch(m.year, f.era);
  const exact = shuffle(CATALOGUE.filter((m) => onService(m) && inGenre(m) && inEra(m)));
  let picks = exact.slice(0, DECK_SIZE).map((m) => toMovieCard(m));
  let notice = 'Streaming picks from Pickle’s catalogue. What’s on each service varies by region and changes over time.';
  if (picks.length < MIN_FILMS) {
    const taken = new Set(exact.map((m) => m.title));
    const nearYear = (x, y) => Math.abs(x.year - ERA_MID[f.era]) - Math.abs(y.year - ERA_MID[f.era]);
    const tiers = [
      (m) => onService(m) && inGenre(m), // other decades, same service and genre
      (m) => inGenre(m) && inEra(m), // other services, same genre and decade
      (m) => inGenre(m), // the genre, anywhere
      (m) => onService(m) && inEra(m), // the service and decade, other genres
      () => true,
    ];
    for (const ok of tiers) {
      if (picks.length >= MIN_FILMS) break;
      const more = CATALOGUE.filter((m) => !taken.has(m.title) && ok(m)).sort(nearYear).slice(0, MIN_FILMS - picks.length);
      for (const m of more) taken.add(m.title);
      picks = [...picks, ...more.map((m) => toMovieCard(m, true))];
    }
    notice =
      exact.length === 0
        ? 'No films in our catalogue match all of your picks, so this room uses the closest matches.'
        : `Only ${exact.length} film${exact.length === 1 ? '' : 's'} match all of your picks, so we added ${picks.length - exact.length} close matches.`;
  }
  return { options: shuffle(picks), notice };
}

/** "Watch out": cinemas near the group (free OpenStreetMap search). Never fails the room. */
async function theatresFor(f) {
  const place = resolveArea(f);
  try {
    return { theatresNear: place.label, theatres: await theatresNear(place, f.radiusKm) };
  } catch (err) {
    console.warn('[deck] Theatre lookup failed:', err.message);
    return { theatresNear: place.label, theatres: [] };
  }
}

/** "Watch out": films opening in theatres this month. */
async function theatreFilms(f) {
  if (config.tmdbKey) {
    try {
      return { options: await tmdbNowPlaying(), source: 'tmdb' };
    } catch (err) {
      console.warn('[deck] TMDB now playing failed, trying Wikipedia:', err.message);
    }
  }
  try {
    const all = await nowShowing();
    // Only films with a poster, unless that would leave fewer than 10.
    const withPoster = all.filter((m) => m.image);
    const films = withPoster.length >= MIN_FILMS ? withPoster : all;
    if (films.length) return { options: films.slice(0, DECK_SIZE), source: 'wikipedia' };
  } catch (err) {
    console.warn('[deck] Wikipedia release list failed:', err.message);
  }
  // Last resort: recent hits, clearly labeled.
  return {
    options: streamingMovies({ ...f, services: [], genre: '', era: '2020s' }).options,
    source: 'sample',
    notice: 'We couldn’t load this month’s releases right now, so this room uses recent favorites instead.',
  };
}

// --- Google Places (New) -------------------------------------------------------

const PRICE_LEVELS = ['PRICE_LEVEL_INEXPENSIVE', 'PRICE_LEVEL_MODERATE', 'PRICE_LEVEL_EXPENSIVE', 'PRICE_LEVEL_VERY_EXPENSIVE'];
const PRICE_FROM_LEVEL = { PRICE_LEVEL_FREE: 1, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };

// Google charges per search and per photo, so answers are kept for a few hours.
// The setup screen re-checks the count on every filter change; this keeps that free.
const GOOGLE_TTL = 6 * 60 * 60 * 1000;
const googleCache = new Map();
const photoCache = new Map();

function remember(map, key, make, max = 300) {
  const hit = map.get(key);
  if (hit && Date.now() - hit.at < GOOGLE_TTL) return hit.value;
  const value = make();
  map.set(key, { at: Date.now(), value });
  Promise.resolve(value).catch(() => map.delete(key));
  if (map.size > max) map.delete(map.keys().next().value);
  return value;
}

async function googleRestaurants(raw) {
  // Search around the picked area (Champaign–Urbana only).
  const place = resolveArea(raw);
  const f = { ...raw, location: '', lat: place.lat, lng: place.lng };
  const words = [...f.dietary, f.cuisine, 'restaurants'].filter(Boolean).join(' ');
  const body = {
    textQuery: f.lat != null ? words : `${words} in ${f.location}`,
    includedType: 'restaurant',
    maxResultCount: DECK_SIZE,
    openNow: f.openNow || undefined,
  };
  if (f.priceMax < 4) body.priceLevels = PRICE_LEVELS.slice(0, f.priceMax);
  if (f.lat != null) {
    body.locationBias = {
      circle: { center: { latitude: f.lat, longitude: f.lng }, radius: Math.min(f.radiusKm * 1000, 50000) },
    };
  }
  const places = await remember(googleCache, JSON.stringify(body), () => googleSearch(body));
  return places
    .map((p) => ({
      id: `gp_${p.id}`,
      title: p.displayName?.text || 'Restaurant',
      subtitle: p.primaryTypeDisplayName?.text || f.cuisine || 'Restaurant',
      emoji: '🍽️',
      image: p.photos?.[0]?.name ? `/api/photos/place?name=${encodeURIComponent(p.photos[0].name)}` : '',
      rating: p.rating,
      ratingCount: p.userRatingCount,
      price: PRICE_FROM_LEVEL[p.priceLevel],
      distanceKm:
        f.lat != null && p.location
          ? Math.round(haversineKm(f.lat, f.lng, p.location.latitude, p.location.longitude) * 10) / 10
          : undefined,
      openNow: p.currentOpeningHours?.openNow,
      address: p.formattedAddress,
      overview: p.editorialSummary?.text,
      mapsUrl: p.googleMapsUri,
      menuUrl: p.websiteUri,
      tags: f.dietary,
    }))
    .filter((o) => {
      const town = (o.address || '').match(/\b(Champaign|Urbana|Savoy), IL\b/)?.[1]?.toLowerCase();
      return (o.distanceKm == null || o.distanceKm <= f.radiusKm) && town && (!place.cities || place.cities.includes(town)) && (town !== 'savoy' || place.savoy);
    });
}

async function googleSearch(body) {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': config.googlePlacesKey,
      'X-Goog-FieldMask': [
        'places.id', 'places.displayName', 'places.formattedAddress', 'places.rating',
        'places.userRatingCount', 'places.priceLevel', 'places.location', 'places.photos',
        'places.currentOpeningHours.openNow', 'places.googleMapsUri', 'places.websiteUri',
        'places.primaryTypeDisplayName', 'places.editorialSummary',
      ].join(','),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google Places responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const { places = [] } = await res.json();
  return places;
}

// --- TMDB --------------------------------------------------------------------

function tmdbRequest(path, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  const headers = { Accept: 'application/json' };
  // TMDB issues both short v3 keys and long v4 "read access tokens".
  if (config.tmdbKey.length > 40) headers.Authorization = `Bearer ${config.tmdbKey}`;
  else url.searchParams.set('api_key', config.tmdbKey);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, v);
  return fetch(url, { headers, signal: AbortSignal.timeout(8000) }).then(async (res) => {
    if (!res.ok) throw new Error(`TMDB responded ${res.status}`);
    return res.json();
  });
}

const GENRE_NAME = Object.fromEntries(Object.entries(GENRES).map(([name, id]) => [id, name]));

async function tmdbMovies(f) {
  const data = await tmdbRequest('/discover/movie', {
    sort_by: 'popularity.desc',
    include_adult: 'false',
    'vote_count.gte': 300,
    'vote_average.gte': f.minRating || undefined,
    with_genres: f.genre ? GENRES[f.genre] : undefined,
    page: 1 + Math.floor(Math.random() * 3),
    'primary_release_date.gte': ERA_DATES[f.era]?.[0],
    'primary_release_date.lte': ERA_DATES[f.era]?.[1],
    with_watch_providers: f.services.map((s) => TMDB_PROVIDERS[s]).join('|') || undefined,
    watch_region: f.services.length ? 'US' : undefined,
    with_watch_monetization_types: f.services.length ? 'flatrate' : undefined,
  });
  return shuffle(data.results || [])
    .slice(0, DECK_SIZE)
    .map((m) => {
      const year = m.release_date ? Number(m.release_date.slice(0, 4)) : undefined;
      const genres = (m.genre_ids || []).map((id) => GENRE_NAME[id]).filter(Boolean);
      return {
        id: `tmdb_${m.id}`,
        title: m.title,
        subtitle: genres.slice(0, 3).join(' · ') || 'Movie',
        emoji: '🎬',
        image: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '',
        rating: Math.round(m.vote_average * 10) / 10,
        ratingCount: m.vote_count,
        year,
        overview: m.overview,
        tags: genres,
        detailsUrl: `https://www.themoviedb.org/movie/${m.id}`,
        trailerUrl: youtubeSearch(`${m.title} ${year || ''} official trailer`),
      };
    });
}

async function tmdbNowPlaying() {
  const data = await tmdbRequest('/movie/now_playing', { region: 'US', page: 1 });
  return (data.results || []).slice(0, DECK_SIZE).map((m) => {
    const year = m.release_date ? Number(m.release_date.slice(0, 4)) : undefined;
    const genres = (m.genre_ids || []).map((id) => GENRE_NAME[id]).filter(Boolean);
    return {
      id: `tmdb_${m.id}`,
      title: m.title,
      subtitle: genres.slice(0, 3).join(' · ') || 'In theatres',
      emoji: '🎟️',
      image: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '',
      rating: Math.round(m.vote_average * 10) / 10,
      year,
      releaseDate: m.release_date,
      overview: m.overview,
      tags: genres,
      detailsUrl: `https://www.themoviedb.org/movie/${m.id}`,
      trailerUrl: youtubeSearch(`${m.title} ${year || ''} official trailer`),
      showtimesUrl: `https://www.google.com/search?q=${encodeURIComponent(`${m.title} showtimes near me`)}`,
    };
  });
}

/** Real places from OpenStreetMap (free); sample data only if that fails too. */
async function osmDeck(filters) {
  // No Google key: real places from OpenStreetMap (free), sample data only if that fails.
  try {
    // The picked area decides where distances are measured from and which towns count.
    const place = resolveArea(filters);
    // Places with their own photo come first, so the deck looks real; the rest fill in.
    const all = shuffle(await osmRestaurants(place, filters));
    const options = shuffle(
      [...all.filter((o) => o.ownPhoto), ...all.filter((o) => !o.ownPhoto)].slice(0, DECK_SIZE).map(({ ownPhoto, ...o }) => o),
    );
    return { options, source: 'openstreetmap', placeLabel: place.label };
  } catch (err) {
    console.warn('[deck] OpenStreetMap restaurants failed, using sample data:', err.message);
    return {
      options: sampleRestaurants(filters),
      source: 'sample',
      notice: 'We couldn’t reach the restaurant map right now, so this room uses sample restaurants.',
    };
  }
}

/**
 * Build the ~20 card deck for a new room. Falls back to the sample deck when no
 * API key is configured or the API call fails, and says so in `notice`.
 */
export async function buildDeck(category, filters) {
  if (category === 'restaurants') {
    if (config.googlePlacesKey) {
      try {
        return { options: await googleRestaurants(filters), source: 'google' };
      } catch (err) {
        if (err.status) throw err;
        console.warn('[deck] Google Places failed, using OpenStreetMap:', err.message);
        const fallback = await osmDeck(filters);
        return { ...fallback, notice: fallback.notice || 'Google was unavailable, so this room uses places from OpenStreetMap (no photos or ratings).' };
      }
    }
    return osmDeck(filters);
  }
  if (filters.mode === 'out') {
    const [films, near] = await Promise.all([theatreFilms(filters), theatresFor(filters)]);
    return { ...films, ...near };
  }
  if (config.tmdbKey) {
    try {
      return { options: await tmdbMovies(filters), source: 'tmdb' };
    } catch (err) {
      console.warn('[deck] TMDB failed, using the streaming catalogue:', err.message);
    }
  }
  return { ...streamingMovies(filters), source: 'sample' };
}

/** After a match on a TMDB movie, swap the YouTube search link for the real trailer. */
export async function enrichWinner(room) {
  const option = room.options.find((o) => o.id === room.winner?.optionId);
  if (!option || !config.tmdbKey || !option.id.startsWith('tmdb_')) return;
  try {
    const { results = [] } = await tmdbRequest(`/movie/${option.id.slice(5)}/videos`);
    const trailer =
      results.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
      results.find((v) => v.site === 'YouTube' && v.type === 'Trailer');
    if (trailer) option.trailerUrl = `https://www.youtube.com/watch?v=${trailer.key}`;
  } catch (err) {
    console.warn('[deck] Could not fetch trailer:', err.message);
  }
}

const PHOTO_NAME = /^places\/[\w-]+\/photos\/[\w-]+$/;

/** Server-side proxy so the Google key never reaches the browser. */
export async function fetchPlacePhoto(name) {
  if (!config.googlePlacesKey || !PHOTO_NAME.test(name)) return null;
  return remember(photoCache, name, () => downloadPhoto(name), 200);
}

async function downloadPhoto(name) {
  const url = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=900&key=${config.googlePlacesKey}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  return { type: res.headers.get('content-type') || 'image/jpeg', body: Buffer.from(await res.arrayBuffer()) };
}

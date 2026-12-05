// Run with a disposable MongoDB database in MONGODB_URI. Provider requests are stubbed.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import mongoose from 'mongoose';

const nativeFetch = globalThis.fetch;
const GOOGLE_TEST_KEY = 'test-google-places';
const TMDB_TEST_KEY = 'test-tmdb';
process.env.GOOGLE_PLACES_API_KEY = GOOGLE_TEST_KEY;
process.env.TMDB_API_KEY = TMDB_TEST_KEY;
process.env.DISCOVERY_OFFLINE = 'false';
assert.ok(process.env.MONGODB_URI, 'Set MONGODB_URI to a disposable MongoDB database.');
const { createApp } = await import('../src/app.js');
const { QueryCache } = await import('../src/models/QueryCache.js');
const { enrichWinner } = await import('../src/services/deck.js');

let tmdbUnavailable = false;
let googleUnavailable = false;
let osmUnavailable = false;
let photoType = 'image/png';
let photoDestination = 'https://lh3.googleusercontent.com/test-photo';
let outsideTown = false;
const upstream = [];
const json = (data) => Response.json(data);

globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  upstream.push(url.pathname);
  if (url.pathname.endsWith('/interpreter')) {
    if (osmUnavailable) return new Response(null, { status: 503 });
    return json({ elements: [{
      type: 'node', id: 101, lat: 40.112, lon: -88.207,
      tags: { name: 'Overpass Fixture', amenity: 'restaurant' },
    }] });
  }
  if (url.hostname === 'maps.googleapis.com') {
    assert.equal(url.searchParams.get('address'), 'UIUC Main Quad');
    assert.equal(url.searchParams.get('key'), GOOGLE_TEST_KEY);
    return json({ status: 'OK', results: [{ geometry: { location: outsideTown ? { lat: 41.88, lng: -87.63 } : { lat: 40.11, lng: -88.23 } } }] });
  }
  if (url.hostname === 'places.googleapis.com') {
    assert.equal(options.headers['X-Goog-Api-Key'], GOOGLE_TEST_KEY);
    if (url.pathname.endsWith('/media')) {
      assert.equal(url.searchParams.get('skipHttpRedirect'), 'true');
      assert.equal(url.searchParams.has('key'), false);
      return json({ photoUri: photoDestination });
    }

    assert.equal(url.pathname, '/v1/places:searchText');
    if (googleUnavailable) return new Response(null, { status: 503 });
    assert.match(options.headers['X-Goog-FieldMask'], /places\.servesVegetarianFood/);
    const body = JSON.parse(options.body);
    assert.equal(body.locationBias.circle.radius, 5000);
    assert.equal(body.openNow, true);
    assert.deepEqual(body.priceLevels, ['PRICE_LEVEL_INEXPENSIVE', 'PRICE_LEVEL_MODERATE']);
    assert.match(body.textQuery, /vegetarian/);
    const place = {
      id: 'mock-place',
      displayName: { text: 'Provider Fixture Restaurant' },
      formattedAddress: '1 Main St, Urbana, IL 61801',
      location: { latitude: 40.111, longitude: -88.228 },
      priceLevel: 'PRICE_LEVEL_MODERATE',
      currentOpeningHours: { openNow: true },
      servesVegetarianFood: true,
      googleMapsUri: 'https://maps.google.com/?cid=123',
      websiteUri: 'https://example.test/restaurant',
      photos: [{
        name: 'places/mock-place/photos/mock-photo',
        authorAttributions: [{ displayName: 'Fixture Author', uri: '//maps.google.com/maps/contrib/123' }],
      }],
    };
    return json({ places: [
      place,
      { ...place, id: 'closed', currentOpeningHours: { openNow: false } },
      { ...place, id: 'no-vegetarian', servesVegetarianFood: false },
      { ...place, id: 'too-far', location: { latitude: 40.5, longitude: -88.2 } },
    ] });
  }
  if (url.hostname === 'lh3.googleusercontent.com') {
    assert.ok(!options.headers, 'Never forward the Places key to an image host');
    return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'Content-Type': photoType } });
  }
  if (url.hostname === 'nominatim.openstreetmap.org') {
    assert.equal(url.searchParams.get('q'), 'cinema');
    return json([{ name: 'Fixture Cinema', lat: '40.117', lon: '-88.243', address: { city: 'Champaign' } }]);
  }
  if (url.hostname === 'api.themoviedb.org') {
    assert.equal(url.searchParams.get('api_key'), TMDB_TEST_KEY);
    if (tmdbUnavailable) return new Response(null, { status: 503 });
    if (url.pathname === '/3/movie/42') {
      assert.equal(url.searchParams.get('append_to_response'), 'videos');
      return json({ runtime: 107, videos: { results: [{ site: 'YouTube', type: 'Trailer', official: true, key: 'A0b1C2d3E4f' }] } });
    }
    const example = {
      id: 42, title: 'Provider Fixture Movie', poster_path: '/movie.jpg', vote_average: 7.5,
      vote_count: 500, release_date: '2025-10-01', genre_ids: [35], original_language: 'hi',
    };
    if (url.pathname === '/3/movie/now_playing') {
      assert.equal(url.searchParams.get('region'), 'US');
      return json({ results: [example, { ...example, id: 43, original_language: 'en' }] });
    }
    assert.equal(url.pathname, '/3/discover/movie');
    assert.equal(url.searchParams.get('with_original_language'), 'hi');
    assert.equal(url.searchParams.get('with_genres'), '35');
    return json({ results: [example] });
  }
  throw new Error('Unexpected upstream host: ' + url.hostname);
};

await mongoose.connect(process.env.MONGODB_URI);
await QueryCache.init();
const server = createApp().listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;

async function post(path, body, token) {
  return nativeFetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
}

try {
  const registered = await post('/api/auth/register', {
    name: 'Discovery Tester', email: 'discovery-' + Date.now() + '@example.test', password: 'pickle-discovery-1',
  });
  assert.equal(registered.status, 201);
  const { token } = await registered.json();
  const preview = (category, filters) => post('/api/discovery/preview', { category, filters }, token);
  const filters = { area: 'campustown', radiusKm: 5, dietary: ['vegetarian', 'gluten-free'] };
  const cacheCount = await QueryCache.countDocuments();
  const first = await preview('restaurants', filters);
  assert.equal(first.status, 200);
  const original = (await first.json()).count;
  assert.equal(await QueryCache.countDocuments(), cacheCount + 1);
  const cached = await QueryCache.findOne({ provider: 'openstreetmap' }).sort({ expiresAt: -1 });
  assert.ok(cached.options.every((option) => option.id.startsWith('osm_')));
  assert.ok(cached.expiresAt > new Date());
  assert.ok((await QueryCache.collection.indexes()).some((index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0));

  await QueryCache.updateOne({ _id: cached.id }, {
    $set: { options: [{ id: 'osm_fixture', title: 'Cached fixture' }] },
  });
  const reverse = { ...filters, dietary: [...filters.dietary].reverse() };
  const hit = await (await preview('restaurants', reverse)).json();
  assert.equal(hit.sample[0].title, 'Cached fixture');
  assert.equal(await QueryCache.countDocuments(), cacheCount + 1);
  const miss = await (await preview('restaurants', { ...filters, radiusKm: 6 })).json();
  assert.ok(miss.sample.every(({ title }) => title !== 'Cached fixture'));
  assert.equal(await QueryCache.countDocuments(), cacheCount + 2);
  await QueryCache.updateOne({ _id: cached.id }, { $set: { expiresAt: new Date(Date.now() - 2000) } });
  const renewed = await (await preview('restaurants', filters)).json();
  assert.equal(renewed.count, original);
  assert.ok(renewed.sample.every(({ title }) => title !== 'Cached fixture'));
  const bypassCount = await QueryCache.countDocuments();
  await preview('restaurants', { ...filters, openNow: true });
  await preview('restaurants', { ...filters, area: 'near', lat: 40.11, lng: -88.23 });
  assert.equal(await QueryCache.countDocuments(), bypassCount);
  assert.deepEqual(upstream, []);
  console.log('✓ MongoDB cache hit, canonical filters, filter miss, TTL and sensitive-filter bypass');

  const wide = { area: 'urbana', radiusKm: 40 };
  osmUnavailable = true;
  const degraded = await (await preview('restaurants', wide)).json();
  assert.equal(degraded.source, 'sample');
  assert.equal(await QueryCache.countDocuments(), bypassCount);
  osmUnavailable = false;
  const recoveredOsm = await (await preview('restaurants', wide)).json();
  assert.equal(recoveredOsm.source, 'openstreetmap');
  assert.ok(recoveredOsm.sample.some((option) => option.title === 'Overpass Fixture'));
  const wideCount = await QueryCache.countDocuments();
  const callsBeforeHit = upstream.length;
  assert.deepEqual(await (await preview('restaurants', wide)).json(), recoveredOsm);
  assert.equal(upstream.length, callsBeforeHit);
  assert.equal(wideCount, bypassCount + 1);
  console.log('✓ Overpass failure uses the sample fallback and recovers without caching the failure');

  const lookup = { location: 'UIUC Main Quad', filters: { dietary: ['vegetarian'], priceMax: 2, openNow: true } };
  assert.equal((await post('/api/discovery/places', lookup)).status, 401);
  const google = await post('/api/discovery/places', lookup, token);
  assert.equal(google.status, 200);
  assert.match(google.headers.get('cache-control'), /no-store/);
  const place = await google.json();
  assert.equal(place.count, 1);
  assert.equal(place.options[0].photoCredits[0].uri, 'https://maps.google.com/maps/contrib/123');
  assert.ok(!JSON.stringify(place).includes(GOOGLE_TEST_KEY));
  assert.equal(await QueryCache.countDocuments(), wideCount);
  const photoUrl = base + place.options[0].image;
  const image = await nativeFetch(photoUrl);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.match(image.headers.get('cache-control'), /no-store/);
  assert.equal((await image.arrayBuffer()).byteLength, 4);
  assert.equal((await nativeFetch(photoUrl + 'tampered')).status, 404);
  photoType = 'text/html';
  assert.equal((await nativeFetch(photoUrl)).status, 404);
  photoDestination = 'https://invalid.example.test/photo';
  assert.equal((await nativeFetch(photoUrl)).status, 404);
  outsideTown = true;
  assert.equal((await post('/api/discovery/places', lookup, token)).status, 422);
  outsideTown = false;
  googleUnavailable = true;
  assert.equal((await post('/api/discovery/places', lookup, token)).status, 502);
  assert.equal((await (await preview('restaurants', filters)).json()).source, 'openstreetmap');
  googleUnavailable = false;
  assert.equal((await post('/api/discovery/places', lookup, token)).status, 200);
  console.log('✓ Google lookup, filter enforcement, signed photo proxy, no-store, and region checks');

  const movies = { genre: 'Comedy', language: 'HI' };
  const film = await (await preview('movies', movies)).json();
  assert.equal(film.source, 'tmdb');
  assert.equal(film.sample[0].image, 'https://image.tmdb.org/t/p/w500/movie.jpg');
  const cinema = await (await preview('movies', { ...movies, mode: 'out' })).json();
  assert.equal(cinema.source, 'tmdb');
  assert.equal(cinema.count, 1);
  assert.equal(cinema.theatres[0].name, 'Fixture Cinema');
  const winner = { winner: { optionId: 'tmdb_42' }, options: [{ id: 'tmdb_42' }] };
  await enrichWinner(winner);
  assert.equal(winner.options[0].runtime, 107);
  assert.equal(winner.options[0].trailerUrl, 'https://www.youtube.com/watch?v=A0b1C2d3E4f');
  tmdbUnavailable = true;
  const fallback = await (await preview('movies', movies)).json();
  assert.equal(fallback.source, 'sample');
  assert.match(fallback.notice, /TMDB is unavailable/);
  assert.match(fallback.notice, /does not have verified original-language metadata/);
  tmdbUnavailable = false;
  assert.equal((await (await preview('movies', movies)).json()).source, 'tmdb');
  assert.equal(await QueryCache.countDocuments(), wideCount);
  console.log('✓ TMDB genre and language mapping, poster, winner runtime and trailer, failure and recovery');
} finally {
  server.close();
  await mongoose.disconnect();
  globalThis.fetch = nativeFetch;
}

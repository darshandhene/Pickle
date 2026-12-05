import { createHash } from 'node:crypto';
import { config } from '../config.js';
import { QueryCache } from '../models/QueryCache.js';

const TTL_MS = 10 * 60 * 1000;
const pending = new Map();

export function cacheOpenStreetMapRestaurants(filters, load) {
  // Location consent applies to the room. Keep browser coordinates out of the shared cache.
  if (filters.lat != null || filters.openNow) return load();
  const provider = 'openstreetmap';
  const canonical = {
    area: filters.area,
    from: [...new Set(filters.from)].sort(),
    radiusKm: filters.radiusKm,
    priceMax: filters.priceMax,
    cuisine: filters.cuisine,
    dietary: [...new Set(filters.dietary)].sort(),
  };
  const key = createHash('sha256').update(JSON.stringify(['osm-restaurants-v1', config.discoveryOffline, canonical])).digest('hex');
  const existing = pending.get(key);
  if (existing) return existing;
  const result = readOrLoad(key, provider, load).finally(() => pending.delete(key));
  pending.set(key, result);
  return result;
}

async function readOrLoad(key, provider, load) {
  try {
    // MongoDB's background TTL deletion can lag behind expiresAt.
    const cached = await QueryCache.findOne({ _id: key, expiresAt: { $gt: new Date() } }).lean();
    if (cached) return cached.options;
  } catch {
    console.warn('[discovery] Query cache read failed.');
    return load();
  }

  const options = await load();
  try {
    await QueryCache.updateOne({ _id: key }, {
      $set: { provider, options, expiresAt: new Date(Date.now() + TTL_MS) },
    }, { upsert: true });
  } catch {
    console.warn('[discovery] Query cache write failed.');
  }
  return options;
}

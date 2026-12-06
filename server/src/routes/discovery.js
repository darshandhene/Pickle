import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { httpError, requireUser } from '../middleware/auth.js';
import { buildDeck, sanitizeFilters } from '../services/deck.js';
import { previewGooglePlaces } from '../services/googlePlaces.js';

const router = Router();

function filterObject(value) {
  if (value === undefined) return {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'Send filters as an object.');
  return value;
}

export async function previewDiscovery(req, res) {
  const { category, filters } = req.body || {};
  if (!['restaurants', 'movies'].includes(category)) throw httpError(400, 'Choose Restaurants or Movies.');
  const { options, total, source, notice, theatres, theatresNear } = await buildDeck(category, sanitizeFilters(category, filterObject(filters)));
  res.json({
    count: options.length,
    // How many fit in all; the deck itself is capped (count).
    total: Math.max(total ?? options.length, options.length),
    source,
    notice: notice || '',
    theatresNear: theatresNear || null,
    theatres: (theatres || []).slice(0, 4),
    sample: options.slice(0, 3).map(({ id, title, emoji, image }) => ({ id, title, emoji, image })),
  });
}

router.post('/preview', requireUser, previewDiscovery);

router.post('/places', requireUser, rateLimit({
  windowMs: 60_000,
  limit: 12,
  keyGenerator: (req) => req.user.id,
  message: { error: 'Too many live lookups. Try again in a minute.' },
}), async (req, res) => {
  if (!config.googlePlacesKey || config.discoveryOffline) throw httpError(503, 'Live Google Maps preview is unavailable.');
  const { filters, location = '' } = req.body || {};
  if (typeof location !== 'string' || location.length > 120) throw httpError(400, 'Use a location up to 120 characters.');
  const clean = sanitizeFilters('restaurants', filterObject(filters));
  let result;
  try {
    result = await previewGooglePlaces(clean, location.trim());
  } catch {
    throw httpError(502, 'Google Maps is temporarily unavailable. You can still create a room with the regular preview.');
  }
  if (!result) throw httpError(422, 'Choose a location in the Champaign–Urbana area.');
  res.set('Cache-Control', 'private, no-store').json(result);
});

export default router;

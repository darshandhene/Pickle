import { Router } from 'express';
import { requireUser } from '../middleware/auth.js';
import { CUISINES, DIETARY, GENRES } from '../services/sampleData.js';
import { cleanAvatar } from '../services/avatars.js';

const router = Router();

router.use(requireUser);

router.get('/me', async (req, res) => {
  // Accounts from before avatars existed get their random one saved the first time.
  if (req.user.$isDefault('avatar')) await req.user.save();
  res.json({ user: req.user.toPublic() });
});

router.put('/me/avatar', async (req, res) => {
  const avatar = cleanAvatar(req.body?.avatar);
  if (!avatar) return res.status(400).json({ error: 'That avatar isn’t valid. Try picking again.' });
  req.user.avatar = avatar;
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

router.put('/me/preferences', async (req, res) => {
  const p = req.body || {};
  const list = (v, allowed) => (Array.isArray(v) ? [...new Set(v.filter((x) => allowed.includes(x)))] : undefined);
  const prefs = req.user.preferences;
  const dietary = list(p.dietary, DIETARY);
  const cuisines = list(p.cuisines, CUISINES);
  const genres = list(p.genres, Object.keys(GENRES));
  if (dietary) prefs.dietary = dietary;
  if (cuisines) prefs.cuisines = cuisines;
  if (genres) prefs.genres = genres;
  if (p.budget !== undefined) prefs.budget = Math.min(4, Math.max(1, Number(p.budget) || 4));
  if (typeof p.name === 'string' && p.name.trim()) req.user.name = p.name.trim().slice(0, 40);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

export default router;

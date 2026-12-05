import { Router } from 'express';
import { requireUser, httpError } from '../middleware/auth.js';
import { Room } from '../models/Room.js';
import { topPicks } from '../services/roomLogic.js';

const router = Router();

router.use(requireUser);

// GET /api/history: past sessions this user took part in, newest first.
router.get('/history', async (req, res) => {
  const rooms = await Room.find({ 'members.userId': req.user._id, status: { $in: ['matched', 'results'] } })
    .sort({ createdAt: -1 })
    .limit(30);
  res.json({
    sessions: rooms.map((room) => {
      const pickId = room.winner?.optionId || topPicks(room, 1)[0]?.optionId;
      return {
        code: room.code,
        category: room.category,
        status: room.status,
        reason: room.winner?.reason || null,
        createdAt: room.createdAt,
        memberCount: room.members.filter((m) => !m.left).length,
        members: room.members.filter((m) => !m.left).map((m) => m.nickname),
        pick: room.options.find((o) => o.id === pickId) || null,
        isHost: room.members.id(room.hostMemberId)?.userId?.equals(req.user._id) || false,
      };
    }),
  });
});

router.get('/favorites', (req, res) => {
  res.json({ favorites: [...req.user.favorites].reverse() });
});

router.post('/favorites', async (req, res) => {
  const b = req.body || {};
  const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : undefined);
  const link = (v) => (typeof v === 'string' && /^(https?:\/\/|\/api\/)/.test(v) ? v.slice(0, 1000) : undefined);
  if (!str(b.optionId, 200) || !str(b.title, 200) || !['restaurants', 'movies'].includes(b.category)) {
    throw httpError(400, 'That pick could not be saved.');
  }
  const existing = req.user.favorites.find((f) => f.optionId === b.optionId);
  if (!existing) {
    req.user.favorites.push({
      optionId: b.optionId,
      category: b.category,
      title: b.title,
      subtitle: str(b.subtitle, 200),
      image: link(b.image),
      emoji: str(b.emoji, 16),
      url: link(b.url),
    });
    if (req.user.favorites.length > 200) req.user.favorites.shift();
    await req.user.save();
  }
  res.status(existing ? 200 : 201).json({ favorites: [...req.user.favorites].reverse() });
});

router.delete('/favorites/:optionId', async (req, res) => {
  req.user.favorites = req.user.favorites.filter((f) => f.optionId !== req.params.optionId);
  await req.user.save();
  res.json({ favorites: [...req.user.favorites].reverse() });
});

export default router;

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { OAuth2Client } from 'google-auth-library';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { httpError, signUserToken } from '../middleware/auth.js';

const router = Router();

router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false }));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const session = (user) => ({ token: signUserToken(user), user: user.toPublic() });

router.post('/register', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!name || name.length > 40) throw httpError(400, 'Please enter a name (up to 40 characters).');
  if (!EMAIL.test(email)) throw httpError(400, 'Please enter a valid email address.');
  if (password.length < 8) throw httpError(400, 'Password must be at least 8 characters.');
  if (await User.exists({ email })) throw httpError(409, 'An account with that email already exists. Try logging in.');
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
  res.status(201).json(session(user));
});

router.post('/login', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await User.findOne({ email });
  const ok = user?.passwordHash && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw httpError(401, 'Email or password is incorrect.');
  res.json(session(user));
});

const googleClient = config.googleClientId ? new OAuth2Client(config.googleClientId) : null;

router.post('/google', async (req, res) => {
  if (!googleClient) throw httpError(404, 'Google sign-in is not configured.');
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: String(req.body.credential || ''), audience: config.googleClientId });
    payload = ticket.getPayload();
  } catch {
    throw httpError(401, 'Google sign-in failed. Please try again.');
  }
  if (!payload?.email_verified) throw httpError(401, 'Your Google email is not verified.');
  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email: payload.email.toLowerCase() }] });
  if (!user) {
    user = await User.create({ name: (payload.given_name || payload.name || 'Friend').slice(0, 40), email: payload.email, googleId: payload.sub });
  } else if (!user.googleId) {
    user.googleId = payload.sub;
    await user.save();
  }
  res.json(session(user));
});

export default router;

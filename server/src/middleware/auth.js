import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { User } from '../models/User.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const httpError = (status, message) => new HttpError(status, message);

export function signUserToken(user) {
  return jwt.sign({ typ: 'user', sub: user.id }, config.jwtSecret, { expiresIn: '7d' });
}

/** A room token proves "I am member X of room Y". Guests only ever get one of these. */
export function signRoomToken(code, memberId) {
  return jwt.sign({ typ: 'room', r: code, m: memberId }, config.jwtSecret, { expiresIn: '7d' });
}

export function verifyRoomToken(token) {
  const payload = jwt.verify(token, config.jwtSecret);
  if (payload.typ !== 'room') throw new Error('Not a room token');
  return payload;
}

/** Attaches req.user if a valid user token is present. Never rejects. */
export async function optionalUser(req, _res, next) {
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(header.slice(7), config.jwtSecret);
      if (payload.typ === 'user') req.user = await User.findById(payload.sub);
    } catch {
      // Invalid or expired token: treat as anonymous.
    }
  }
  next();
}

export async function requireUser(req, res, next) {
  await optionalUser(req, res, () => {});
  if (!req.user) return next(httpError(401, 'Please log in first.'));
  next();
}

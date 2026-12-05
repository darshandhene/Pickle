import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import roomRoutes from './routes/rooms.js';
import historyRoutes from './routes/history.js';
import discoveryRoutes from './routes/discovery.js';
import { fetchPlacePhoto } from './services/googlePlaces.js';
import { rateLimit } from 'express-rate-limit';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: config.clientOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => res.json({
    ok: true,
    data: { restaurants: 'openstreetmap', movies: config.tmdbKey && !config.discoveryOffline ? 'tmdb' : 'sample' },
    googlePlacesPreview: Boolean(config.googlePlacesKey && !config.discoveryOffline),
    googleSignIn: Boolean(config.googleClientId),
  }));
  // Restaurant photos saved on disk (see server/restaurant-photos/README.txt).
  app.use('/api/restaurant-photos', express.static(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../restaurant-photos'), { maxAge: '7d', index: false }));

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/discovery', discoveryRoutes);

  app.get('/api/photos/place', rateLimit({ windowMs: 60_000, limit: 60 }), async (req, res) => {
    const photo = await fetchPlacePhoto(req.query.ticket).catch(() => null);
    if (!photo) return res.status(404).end();
    res.set({
      'Content-Type': photo.type,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    }).send(photo.body);
  });

  app.use('/api', historyRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Optional single-host deploy: serve the built React app too.
  if (config.serveClient) {
    const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
    app.use(express.static(dist));
    app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    let status = err.status || 500;
    if (err.name === 'ValidationError' || err.name === 'CastError') status = 400;
    if (err.type === 'entity.parse.failed') status = 400;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on our side. Please try again.' : err.message });
  });

  return app;
}

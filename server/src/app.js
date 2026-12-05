import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import roomRoutes from './routes/rooms.js';
import historyRoutes from './routes/history.js';
import { fetchPlacePhoto } from './services/deck.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cors({ origin: config.clientOrigins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => res.json({
    ok: true,
    data: { restaurants: config.googlePlacesKey ? 'google' : 'openstreetmap', movies: config.tmdbKey ? 'tmdb' : 'sample' },
    googleSignIn: Boolean(config.googleClientId),
  }));
  // Restaurant photos saved on disk (see server/restaurant-photos/README.txt).
  app.use('/api/restaurant-photos', express.static(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../restaurant-photos'), { maxAge: '7d', index: false }));

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api', historyRoutes);

  app.get('/api/photos/place', async (req, res) => {
    const photo = await fetchPlacePhoto(String(req.query.name || ''));
    if (!photo) return res.status(404).end();
    res.set('Content-Type', photo.type).set('Cache-Control', 'public, max-age=86400').send(photo.body);
  });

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

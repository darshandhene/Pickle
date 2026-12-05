import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

if (isProd && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production.');
}

export const config = {
  isProd,
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/pickle',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  googlePlacesKey: process.env.GOOGLE_PLACES_API_KEY || '',
  discoveryOffline: process.env.DISCOVERY_OFFLINE === 'true',
  tmdbKey: process.env.TMDB_API_KEY || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  serveClient: process.env.SERVE_CLIENT === 'true',
};

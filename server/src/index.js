import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { setupSocket } from './socket.js';
import { Room } from './models/Room.js';
import { QueryCache } from './models/QueryCache.js';

const app = createApp();
const server = http.createServer(app);
app.set('io', setupSocket(server));

try {
  await mongoose.connect(config.mongoUri);
  await Promise.all([Room.init(), QueryCache.init()]);
  console.log('[db] connected');
} catch (err) {
  console.error(`[db] could not initialize MongoDB at ${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`);
  console.error('    Start MongoDB locally or set MONGODB_URI in server/.env.');
  console.error(`    ${err.message}`);
  process.exit(1);
}

server.listen(config.port, () => {
  console.log(`[api] Pickle API on http://localhost:${config.port}`);
  console.log(`[api] restaurants: OpenStreetMap; movies: ${config.tmdbKey && !config.discoveryOffline ? 'TMDB' : 'bundled catalogue'}`);
});

import { Server } from 'socket.io';
import { config } from './config.js';
import { verifyRoomToken } from './middleware/auth.js';
import { Room } from './models/Room.js';
import { publicRoom } from './services/roomLogic.js';

/**
 * Real-time channel. Clients subscribe to a room with their room token and
 * then receive `room:state` (shared state after every change) and
 * `room:rematch` (host started a new round). All writes go through REST.
 */
export function setupSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: config.clientOrigins } });

  io.on('connection', (socket) => {
    socket.on('room:subscribe', async ({ code, token } = {}, ack) => {
      try {
        const payload = verifyRoomToken(String(token || ''));
        if (payload.r !== code) throw new Error('Token is for another room');
        const room = await Room.findOne({ code });
        const member = room?.members.id(payload.m);
        if (!member || member.left) throw new Error('Not a member');
        for (const r of socket.rooms) if (r !== socket.id) socket.leave(r);
        socket.join(code);
        if (typeof ack === 'function') ack({ ok: true, room: publicRoom(room) });
      } catch {
        if (typeof ack === 'function') ack({ ok: false, error: 'Could not connect to this room.' });
      }
    });

    socket.on('room:unsubscribe', ({ code } = {}) => socket.leave(code));
  });

  return io;
}

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export const SOCKET_URL = BASE || undefined;

/** Images proxied by our API (Google photos) need the API origin in production. */
export const assetUrl = (url) => (url && url.startsWith('/api/') ? `${BASE}${url}` : url);

export async function checkBackendHealth(signal) {
  const response = await fetch(`${BASE}/api/health`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });
  return response.ok && (await response.json())?.ok === true;
}

const USER_KEY = 'pickle.token';
const ROOMS_KEY = 'pickle.rooms';
const NICK_KEY = 'pickle.nickname';
const AVATAR_KEY = 'pickle.guestAvatar';

const readRooms = () => {
  try {
    return JSON.parse(localStorage.getItem(ROOMS_KEY) || '{}');
  } catch {
    return {};
  }
};

export const store = {
  userToken: () => localStorage.getItem(USER_KEY),
  setUserToken: (t) => (t ? localStorage.setItem(USER_KEY, t) : localStorage.removeItem(USER_KEY)),
  roomToken: (code) => readRooms()[code],
  setRoomToken(code, token) {
    const rooms = readRooms();
    rooms[code] = token;
    // Keep the 20 most recent rooms.
    const entries = Object.entries(rooms).slice(-20);
    localStorage.setItem(ROOMS_KEY, JSON.stringify(Object.fromEntries(entries)));
  },
  clearRoomToken(code) {
    const rooms = readRooms();
    delete rooms[code];
    localStorage.setItem(ROOMS_KEY, JSON.stringify(rooms));
  },
  nickname: () => localStorage.getItem(NICK_KEY) || '',
  setNickname: (n) => localStorage.setItem(NICK_KEY, n),
  // A guest's avatar, remembered on this device for the next room they join.
  guestAvatar() {
    try {
      return JSON.parse(localStorage.getItem(AVATAR_KEY) || 'null');
    } catch {
      return null;
    }
  },
  setGuestAvatar: (a) => localStorage.setItem(AVATAR_KEY, JSON.stringify(a)),
};

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, room } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const userToken = store.userToken();
  if (userToken) headers.Authorization = `Bearer ${userToken}`;
  if (room) {
    const rt = store.roomToken(room);
    if (rt) headers['x-room-token'] = rt;
  }
  let res;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('Can’t reach Pickle right now. Check your connection and try again.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status);
  return data;
}

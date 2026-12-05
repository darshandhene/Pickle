# Technical Specification — Pickle

**Project:** Pickle  
**Version:** 1.0  
**Date:** December 4, 2026  

---

## 1. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite, React Router v6 | Interactive SPA, 3-step wizard, swipe deck, results UI |
| **Styling** | CSS Modules / Custom CSS Variables | "Glass Garden" design system (`#d0ff66` lime, `#192a20` forest, glassmorphism) |
| **Real-Time Client** | `socket.io-client` | Bi-directional room sync, lobby presence, live match reveal |
| **QR Generation** | `qrcode.react` | Scannable room invite QR codes in the lobby |
| **Backend** | Node.js (v20 LTS), Express.js | REST API, validation, external API proxy & caching |
| **Real-Time Server** | `socket.io` | Room channels, vote processing, consensus broadcasting |
| **Database** | MongoDB + Mongoose ODM | Persistent schemas for Users, Rooms, Votes, and Caches |
| **Auth & Security** | `jsonwebtoken`, `bcryptjs`, `cors`, `helmet`, `express-rate-limit` | JWT auth, password hashing, API protection |
| **External APIs** | Google Places API, TMDB API v3 | Live restaurant and movie discovery |
| **Testing** | Vitest + React Testing Library (FE), Jest + Supertest (BE) | Unit & integration tests for scoring engine & APIs |

---

## 2. Recommended Repository Structure

```text
pickle/
├── client/                         # React + Vite frontend
│   ├── src/
│   │   ├── api/                    # Axios/fetch REST clients
│   │   ├── components/
│   │   │   ├── common/             # GlassPanel, Button, Modal, Toast, Header
│   │   │   ├── wizard/             # CategoryStep, RestaurantFilters, MovieFilters
│   │   │   ├── lobby/              # RoomCodeCard, QRInvite, CrewRoster
│   │   │   ├── swipe/              # SwipeCard, CardStack, VoteControls, ProgressSidebar
│   │   │   └── results/            # MatchReveal, TopPicksList, TieBreaker, PlanDetailsModal
│   │   ├── context/                # AuthContext, RoomContext
│   │   ├── hooks/                  # useRoomSocket, useSwipeGesture, useKeyboardNav
│   │   ├── pages/                  # HomePage, CreateRoomPage, JoinPage, RoomPage, ProfilePage
│   │   ├── styles/                 # tokens.css, glass-garden.css
│   │   └── App.jsx
│   └── package.json
├── server/                         # Node.js + Express + Socket.IO backend
│   ├── src/
│   │   ├── config/                 # db.js, env.js
│   │   ├── models/                 # User.js, Room.js, QueryCache.js
│   │   ├── routes/                 # auth.routes.js, rooms.routes.js, discovery.routes.js, users.routes.js
│   │   ├── controllers/            # Route handlers
│   │   ├── services/
│   │   │   ├── places.service.js   # Google Places API + normalization
│   │   │   ├── tmdb.service.js     # TMDB API + normalization
│   │   │   ├── consensus.service.js# Unanimous check, weighted ranking, tie-breaker logic
│   │   │   └── roomCode.service.js # Friendly 6-char code generator (e.g., DILL42)
│   │   ├── sockets/                # room.socket.js (Socket.IO event handlers)
│   │   ├── middleware/             # auth.middleware.js, error.middleware.js
│   │   └── index.js
│   └── package.json
├── docs/                           # SRS, PRD, Architecture, Technical Spec
└── README.md
```

---

## 3. MongoDB Data Models (Mongoose Schemas)

### 3.1 `User`
```js
{
  _id: ObjectId,
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
  displayName: { type: String, required: true, trim: true },
  preferences: {
    defaultLocation: String,
    vegetarianOnly: { type: Boolean, default: false },
    defaultBudget: { type: Number, enum: [1, 2, 3], default: 2 }
  },
  favorites: [{
    itemId: String,          // place_id or tmdb_id
    category: { type: String, enum: ['Restaurants', 'Movies'] },
    name: String,
    subtitle: String,
    imageUrl: String,
    externalUrl: String,
    savedAt: { type: Date, default: Date.now }
  }],
  createdAt: Date
}
```

### 3.2 `Room`
```js
{
  _id: ObjectId,
  roomCode: { type: String, required: true, unique: true, uppercase: true }, // e.g. "DILL42"
  roomName: { type: String, required: true },
  category: { type: String, enum: ['Restaurants', 'Movies'], required: true },
  hostParticipantId: { type: String, required: true },
  status: {
    type: String,
    enum: ['lobby', 'voting', 'matched', 'top_picks', 'tiebreaker', 'completed'],
    default: 'lobby'
  },
  filters: {
    // Restaurant filters
    location: String,
    lat: Number,
    lng: Number,
    priceMax: { type: Number, enum: [1, 2, 3] },
    radiusMiles: Number,
    cuisines: [String],
    vegetarian: Boolean,
    openNow: Boolean,
    // Movie filters
    cinemas: [String],       // e.g. ['Bollywood', 'Korean']
    genres: [String]         // e.g. ['Comedy', 'Thriller']
  },
  deck: [{
    id: String,              // Google place_id or TMDB movie id
    name: String,
    subtitle: String,        // cuisine or genre summary
    description: String,
    imageUrl: String,        // proxied photo or TMDB poster
    rating: String,
    priceLevel: Number,      // 1-3 for restaurants
    distanceMiles: Number,
    year: Number,            // for movies
    language: String,        // for movies
    runtime: Number,         // for movies
    tags: [String],
    externalUrl: String,     // Google Maps URL or TMDB/YouTube trailer URL
    metadata: Mixed
  }],
  participants: [{
    participantId: String,   // user._id or guest UUID
    userId: { type: ObjectId, ref: 'User', default: null },
    nickname: String,
    isHost: Boolean,
    isReady: { type: Boolean, default: true },
    isConnected: { type: Boolean, default: true },
    superLikeUsed: { type: Boolean, default: false },
    vetoUsed: { type: Boolean, default: false },
    joinedAt: Date
  }],
  votes: [{
    participantId: String,
    cardId: String,
    type: { type: String, enum: ['yes', 'no', 'super', 'veto'] },
    createdAt: Date
  }],
  tieBreaker: {
    candidateIds: [String],  // top 2 card IDs
    votes: [{ participantId: String, cardId: String }]
  },
  finalChoiceId: String,
  createdAt: { type: Date, default: Date.now, expires: 86400 } // TTL 24h for ephemeral rooms
}
```

---

## 4. REST API Specification

### 4.1 Authentication (`/api/auth`)
- `POST /api/auth/register` — `{ email, password, displayName }` → `201 { user, token }`
- `POST /api/auth/login` — `{ email, password }` → `200 { user, token }`
- `GET /api/auth/me` (Protected) → `200 { user }`

### 4.2 Discovery (`/api/discovery`)
- `POST /api/discovery/preview` — `{ category, filters }` → `200 { count, sampleNames }` (Pre-checks matching restaurants/movies before creating a room)
- `GET /api/discovery/photo/:photoRef` — Streams Google Places photo without exposing API key.

### 4.3 Rooms (`/api/rooms`)
- `POST /api/rooms` — `{ category, roomName, nickname, filters }` → `201 { roomCode, participantId, room }`
- `GET /api/rooms/:code` — Returns public room state (hides other users' individual votes while `status === 'voting'`).
- `POST /api/rooms/:code/join` — `{ nickname }` → `200 { participantId, room }` (Enforces max 8 participants).
- `PATCH /api/rooms/:code/filters` (Host only, `lobby` only) — Updates filters and regenerates `deck`.

### 4.4 User Favorites & History (`/api/users`) (Protected)
- `GET /api/users/favorites` → `200 { favorites }`
- `POST /api/users/favorites` — `{ itemId, category, name, subtitle, imageUrl, externalUrl }` → `201 { favorites }`
- `DELETE /api/users/favorites/:itemId` → `200 { favorites }`
- `GET /api/users/history` → `200 { rooms }` (Past completed rooms the user participated in)

---

## 5. Socket.IO Real-Time Event Contract

### Client → Server Events
| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `room:join` | `{ roomCode, participantId }` | Joins socket to `room:{roomCode}`, marks `isConnected: true`, broadcasts updated crew roster. |
| `room:start` | `{ roomCode, participantId }` | Host-only. Transitions `status` from `lobby` → `voting`, broadcasts `room:started` with `deck`. |
| `vote:cast` | `{ roomCode, participantId, cardId, type }` | Validates token (`super`/`veto`), saves vote, runs consensus check, emits `vote:ack` + broadcasts `room:progress` or `room:matched` / `room:top_picks`. |
| `vote:undo` | `{ roomCode, participantId }` | Pops participant's last vote, restores `superLikeUsed` or `vetoUsed` if applicable, emits `vote:ack` + broadcasts `room:progress`. |
| `tiebreaker:start` | `{ roomCode, participantId }` | Transitions `status` → `tiebreaker` with top 2 cards, broadcasts `tiebreaker:started`. |
| `tiebreaker:vote` | `{ roomCode, participantId, cardId }` | Records final 1v1 vote; when all connected participants vote, computes winner and broadcasts `room:matched`. |
| `room:leave` | `{ roomCode, participantId }` | Removes or marks participant disconnected; updates crew roster. |

### Server → Client Events
| Event | Payload |
| :--- | :--- |
| `room:state` | Full sanitized room snapshot (sent on join/reconnect). |
| `lobby:updated` | `{ participants, filters }` |
| `room:started` | `{ status: 'voting', deck }` |
| `vote:ack` | `{ myVotes, superLikeUsed, vetoUsed }` |
| `room:progress` | `{ progressByParticipant: [{ participantId, nickname, completedCount, totalCount }] }` |
| `room:matched` | `{ resultKind: 'unanimous' \| 'chosen', card, voters }` |
| `room:top_picks` | `{ rankedList }` (Only non-vetoed cards, sorted by weighted score). |
| `tiebreaker:started` | `{ candidates: [card1, card2] }` |
| `error:toast` | `{ message }` |

---

## 6. External API Mapping Details

### 6.1 Google Places (Restaurants)
- **Radius conversion:** `miles * 1609.34` meters.
- **Price mapping:** `$` → `PRICE_LEVEL_INEXPENSIVE` (1), `$$` → `PRICE_LEVEL_MODERATE` (2), `$$$` → `PRICE_LEVEL_EXPENSIVE` (3).
- **Dietary / Cuisine:** Appended to Places search query or filtered via `vegetarian` / `servesVegetarianFood` flag.

### 6.2 TMDB (Movies)
- **Cinema → ISO-639-1 Language Map:**
  - Hollywood → `en`, Bollywood → `hi`, Korean → `ko`, Tamil → `ta`, Telugu → `te`, Malayalam → `ml`, Marathi → `mr`, Japanese → `ja`, French → `fr`, Spanish → `es`.
- **Genre → TMDB Genre ID Map:**
  - Action `28`, Adventure `12`, Animation `16`, Comedy `35`, Drama `18`, Family `10751`, Fantasy `14`, Horror `27`, Musical `10402`, Romance `10749`, Sci-Fi `878`, Thriller `53`.

---

## 7. Environment Variables (`.env`)

```env
# Server
PORT=5000
CLIENT_ORIGIN=http://localhost:5173
MONGO_URI=mongodb+srv://<user>:<pass>@cluster.mongodb.net/pickle
JWT_SECRET=your_super_secret_jwt_key

# External APIs
GOOGLE_PLACES_API_KEY=your_google_places_key
TMDB_API_KEY=your_tmdb_v3_or_v4_key
```

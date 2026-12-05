# 🥒 Pickle

**Swipe together. Decide in two minutes.**

Pickle is a real-time group decision app. A host creates a room for **restaurants** or **movies**. Friends join from any browser by link, room code or QR code, with no download or account needed. Everyone swipes privately on the same deck, and the moment the whole group likes the same option, everyone sees the match at once. If nobody agrees, Pickle ranks the **Top Picks** and offers a **30-second tie-breaker**, so every session ends with a decision.

## Features

| From the proposal | Status |
| --- | --- |
| Sign up / log in (email + password, bcrypt + JWT) | ✅ |
| Google sign-in | ✅ optional, turns on when `GOOGLE_CLIENT_ID` is set |
| Profile preferences (dietary, budget, cuisines, genres) pre-fill room filters | ✅ |
| Create a room: Restaurants (location, radius, price, cuisine, dietary, open now) or Movies (genre, rating, era) | ✅ |
| Deck of about 20 options from Google Places / TMDB | ✅ with a built-in sample deck when no keys are set |
| Invite by link, room code or QR code; live lobby; guests join with just a nickname | ✅ |
| Swipe by drag, buttons or arrow keys; one Super Like (counts double); one Veto (removes an option for everyone, confirmed first); undo last swipe | ✅ |
| Real-time match reveal for everyone, with directions, menu/website or trailer links | ✅ |
| Top Picks fallback and 30-second tie-breaker | ✅ |
| History, favorites, "New round, same group" in one tap | ✅ |
| Live progress ("2 of 3 friends done swiping"), leave room, host hand-off | ✅ |
| Saved groups (stretch goal) | ❌ not built |

Accessibility: every gesture has a button and a keyboard shortcut (← no, → yes, ↑ Super Like, ↓ Veto, Z undo). There's a skip link, visible focus rings, screen-reader announcements for the current card and for matches, a native `<dialog>` for confirmations, and support for `prefers-reduced-motion`.

Privacy: the shared room state never includes individual swipes, so nobody can see who said no or who used the Veto.

## Tech stack

- **Frontend:** React 19 (Vite), React Router, Tailwind CSS v4, Framer Motion, socket.io-client, qrcode.react
- **Backend:** Node.js + Express 5 REST API, Socket.IO for live updates
- **Database:** MongoDB with Mongoose (`User`, `Room`; options, members and swipes are embedded in each room so results stay stable)
- **Auth:** bcrypt-hashed passwords, JWT for accounts, plus a room-scoped JWT for every member (that's how guests work)
- **External APIs:** Google Places API (New) for restaurants, TMDB for movies

## Project structure

```
pickle/
├── server/
│   ├── src/
│   │   ├── index.js            # HTTP + Socket.IO bootstrap, DB connection
│   │   ├── app.js              # Express app, routes, error handler
│   │   ├── socket.js           # room:subscribe → room:state / room:rematch
│   │   ├── config.js
│   │   ├── middleware/auth.js  # user + room tokens
│   │   ├── models/             # User, Room
│   │   ├── routes/             # auth, users, rooms, history/favorites
│   │   └── services/
│   │       ├── roomLogic.js    # match, Top Picks, tie-breaker, per-room lock
│   │       ├── deck.js         # Google Places / TMDB / sample deck
│   │       └── sampleData.js
│   └── scripts/flow-test.js    # end-to-end test of a full group session
└── client/
    └── src/
        ├── pages/              # Home, Auth, CreateRoom, Join, History, Profile
        │   └── room/           # Lobby, Swiping, Waiting, Results, Tiebreak, Match, useRoom
        ├── components/         # SwipeDeck, OptionCard, ConfirmDialog, ui
        └── lib/                # api, auth, toast, constants, format
```

## Running locally

Requirements: Node 20+ and MongoDB (a local install, or a free MongoDB Atlas cluster).

```bash
npm install
cp server/.env.example server/.env    # then edit it
npm run dev                           # API on :4000, web on :5173
```

Open http://localhost:5173. To try it as a group on one computer, open a private window as a second person (each window keeps its own session). To try it on your phone, use your computer's LAN IP instead of localhost.

### Environment variables

`server/.env`

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGODB_URI` | yes | e.g. `mongodb://127.0.0.1:27017/pickle` or an Atlas connection string |
| `JWT_SECRET` | yes in production | a long random string |
| `CLIENT_ORIGIN` | in production | the frontend URL(s), comma-separated (used for CORS) |
| `GOOGLE_PLACES_API_KEY` | no | enable **Places API (New)** in Google Cloud. Without it, restaurants come from the sample deck. Photos are proxied through the API so the key never reaches the browser. |
| `TMDB_API_KEY` | no | a v3 API key or a v4 read access token both work. Without it, movies come from the sample deck. |
| `GOOGLE_CLIENT_ID` | no | turns on Google sign-in (set the same value as `VITE_GOOGLE_CLIENT_ID`) |
| `SERVE_CLIENT` | no | `true` makes the API also serve `client/dist` (single-host deploy) |

`client/.env`

| Variable | Notes |
| --- | --- |
| `VITE_API_URL` | Leave empty in development (Vite proxies `/api` and `/socket.io`). In production set it to the API origin. |
| `VITE_GOOGLE_CLIENT_ID` | optional, for Google sign-in |

### Testing

With the API running:

```bash
npm run test:flow -w server
```

This script registers a host, creates a room, adds two guests, connects over Socket.IO and checks: host-only start, Veto, undo, Super Like limits, a unanimous match broadcast live, privacy of votes, rematch, the Top Picks fallback, the tie-breaker, history, favorites (unsafe links are dropped) and restaurant filters.

## REST API

All room actions identify the member with an `x-room-token` header (returned when you create or join a room). Account routes use `Authorization: Bearer <token>`.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google` | Create an account or log in; returns a token |
| `GET /api/users/me`, `PUT /api/users/me/preferences` | Profile and saved preferences |
| `POST /api/rooms` | Create a room with category and filters; builds the deck (account required) |
| `GET /api/rooms/:code`, `POST /api/rooms/:code/join` | Room details; join as a member or a guest |
| `POST /api/rooms/:code/start` | Host starts swiping |
| `POST /api/rooms/:code/swipes` | `{ optionId, value: like \| dislike \| super \| veto }` |
| `POST /api/rooms/:code/undo`, `POST /api/rooms/:code/leave` | Undo your last swipe; leave the room |
| `POST /api/rooms/:code/end` | Host skips waiting and goes to results |
| `GET /api/rooms/:code/results` | The match, or the ranked Top Picks |
| `POST /api/rooms/:code/finalize` | Host picks a Top Pick |
| `POST /api/rooms/:code/tiebreak`, `POST /api/rooms/:code/tiebreak/vote` | 30-second vote among the top 3 |
| `POST /api/rooms/:code/rematch` | New room, same filters; everyone is moved over automatically |
| `GET /api/history`, `GET/POST /api/favorites`, `DELETE /api/favorites/:optionId` | Past sessions and saved picks |

**Socket.IO:** the client emits `room:subscribe { code, token }`. The server pushes `room:state` after every change and `room:rematch { code }` when the host starts a new round. All writes go through REST, and every write to a room runs through a per-room queue so simultaneous swipes can't overwrite each other.

## Deploying (Vercel + Render + MongoDB Atlas)

1. **MongoDB Atlas:** create a free cluster and a database user, allow network access (`0.0.0.0/0` for Render) and copy the connection string.
2. **Render (API):** create a new Web Service from the repo with root directory `server`, build command `npm install` and start command `npm start`. Set `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN=https://<your-app>.vercel.app`, `NODE_ENV=production` and any API keys. Socket.IO works on Render with no extra setup.
3. **Vercel (web):** import the repo with root directory `client` and framework preset Vite. Set `VITE_API_URL=https://<your-api>.onrender.com`. `vercel.json` already rewrites every route to the SPA.

Run a single API instance: room locks and tie-breaker timers live in memory. That's fine for this project, but scaling out would need a Redis adapter and a distributed lock.

## Notes

- The sample restaurants are fictional. The sample movies are real films with short summaries written for this project. When the sample deck is used, the room says so.
- The free tier of Render sleeps after inactivity, so the first request can take around 30 seconds. Open the app once before recording your demo video.

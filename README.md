# 🥒 Pickle

**Swipe together. Decide in two minutes.**

Pickle is a real-time group decision app. A host creates a room for **restaurants** or **movies**. Friends join from any browser by link, room code or QR code, with no download or account needed. Everyone swipes privately on the same deck, and the moment the whole group likes the same option, everyone sees the match at once. If nobody agrees, Pickle ranks the **Top Picks** and offers a **30-second tie-breaker**, or lets the group review the same deck or change their preferences when nothing gets a Yes.

## Features

| From the proposal | Status |
| --- | --- |
| Sign up / log in (email + password, bcrypt + JWT) | ✅ |
| Google sign-in | ✅ optional, turns on when `GOOGLE_CLIENT_ID` is set |
| Profile preferences (dietary, budget, cuisines, genres) pre-fill room filters | ✅ |
| Create a room: Restaurants (location, radius, price, cuisine, dietary, open now) or Movies (genre, rating, era) | ✅ |
| Deck of about 20 options from OpenStreetMap / TMDB | ✅ with a built-in sample deck when no keys are set |
| Invite by link, six-character room code or QR code. Guests join the live lobby with a nickname. | ✅ |
| 2–8 participants, Ready status and host filter editing in the lobby | ✅ |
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
- **External APIs:** OpenStreetMap for restaurant rooms, optional live Google Maps preview, TMDB for movies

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
| `GOOGLE_PLACES_API_KEY` | no | Enables the optional live preview. Enable Places API (New), plus Geocoding API for typed locations. Photos use short-lived server-issued links. |
| `TMDB_API_KEY` | no | Accepts a v3 API key or v4 read access token. Streaming uses the bundled film catalogue when the provider is unavailable. |
| `DISCOVERY_OFFLINE` | no | Set to `true` for repeatable bundled restaurant and film decks without live discovery calls. |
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

This script registers a host, creates a room, adds two guests, connects over Socket.IO and checks room capacity, host filter edits, Ready status, host-only start, late join rejection, Veto, undo, Super Like limits, a unanimous match broadcast live, privacy of votes, rematch, the Top Picks fallback, the tie-breaker, history, favorites (unsafe links are dropped), all-pass recovery, and restaurant filters.

## REST API

All room actions identify the member with an `x-room-token` header (returned when you create or join a room). Account routes use `Authorization: Bearer <token>`.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google` | Create an account or log in; returns a token |
| `GET /api/users/me`, `PUT /api/users/me/preferences` | Profile and saved preferences |
| `POST /api/rooms` | Create a room with category and filters; builds the deck (account required) |
| `POST /api/discovery/preview` | Count and sample the same filtered deck used for room creation. The original `/api/rooms/preview` still works. |
| `POST /api/discovery/places` | Signed-in, on-demand Google Maps lookup for the picked area or an optional typed local location. |
| `GET /api/rooms/:code`, `POST /api/rooms/:code/join` | Room details; join as a member or a guest |
| `POST /api/rooms/:code/ready` | Set your lobby readiness with `{ ready: boolean }` |
| `POST /api/rooms/:code/filters` | Host saves lobby `{ filters }`, rebuilds the deck and resets Ready status |
| `POST /api/rooms/:code/start` | Host starts swiping once all 2–8 participants are ready |
| `POST /api/rooms/:code/swipes` | `{ optionId, value: like \| dislike \| super \| veto }` |
| `POST /api/rooms/:code/undo`, `POST /api/rooms/:code/leave` | Undo your last swipe; leave the room |
| `POST /api/rooms/:code/end` | Host skips waiting and goes to results |
| `GET /api/rooms/:code/results` | The match, or the ranked Top Picks |
| `POST /api/rooms/:code/finalize` | Host picks a Top Pick |
| `POST /api/rooms/:code/tiebreak`, `POST /api/rooms/:code/tiebreak/vote` | 30-second vote between the top two |
| `POST /api/rooms/:code/rematch` | New room for the same group. Mode can be fresh, review, or preferences. |
| `GET /api/history`, `GET/POST /api/favorites`, `DELETE /api/favorites/:optionId` | Past sessions and saved picks |

**Socket.IO:** the client emits `room:subscribe { code, token }`. The acknowledgement returns the shared `room` and the subscriber’s private `me`. The server pushes versioned `room:state` snapshots with aggregate voting progress, and `room:rematch { code }` when the host starts a new round. On explicit leave, all of that member’s active sockets receive `room:left { code }` and stop receiving room updates. All writes go through REST, and every write to a room runs through a per-room queue so simultaneous swipes can't overwrite each other.

## Deploying on free hosting

Use MongoDB Atlas Free for persistence, one Render Free web service for Express and Socket.IO, and Vercel Hobby for the React frontend.

1. **Atlas:** Create a Free cluster and a database user for Pickle. Allow the chosen Render service's outbound IP ranges in Atlas. Store the Atlas connection string in Render as `MONGODB_URI`.
2. **Render:** Use the repository root so deployment uses the checked-in workspace lockfile. Set the build command to `npm ci --omit=dev`, start command to `npm start`, and health check path to `/api/health`. Set a privately generated `JWT_SECRET`, `NODE_ENV=production`, and `CLIENT_ORIGIN` to your Vercel HTTPS origin. Run one instance because room locks and tie-break timers are in memory.
3. **Vercel:** Select the Vite preset and `client` as the Root Directory. Enable access to files outside that directory. Use install command `npm ci --prefix ..`, build command `npm run build`, and output directory `dist`. Set `VITE_API_URL` to the Render HTTPS origin before building. The checked-in rewrite supports direct invite URLs.
4. **Demo data:** Set `DISCOVERY_OFFLINE=true` on Render for the repeatable bundled discovery paths. Provider credentials are used in a separate smoke run with offline mode disabled.

Render Free may sleep after 15 minutes without inbound traffic. The frontend waits for the API to return its readiness JSON and offers a retry if it takes longer than 75 seconds. Test an invite from a fresh browser after the backend sleeps. Open `/api/health` before recording and wait for `{"ok":true}` in the response. See [Render's free service behavior](https://render.com/docs/free).

Run the full flow script against a disposable hosted test database. It creates accounts and rooms. On the submission deployment, manually check a desktop host and mobile guest, invite link and QR, Ready, refresh, both results paths, account favorites, photos, and outbound links.

## Discovery sources and cache

Restaurant rooms use the bundled Champaign–Urbana–Savoy OpenStreetMap extract when it covers the search. Wider searches may use Overpass, with bundled fictional restaurants as the failure fallback. OpenStreetMap data is available under ODbL. The MongoDB query cache stores normalized OpenStreetMap results for 10 minutes. Searches using browser coordinates or Open Now bypass that cache. Google Maps previews, photo references and photo bytes stay outside the shared cache and new room snapshots. See the [Google Places policies](https://developers.google.com/maps/documentation/places/web-service/policies) and [OpenStreetMap attribution](https://www.openstreetmap.org/copyright).

Live movie discovery sends genre and original language to TMDB for streaming. Cinema filters apply to the US now-playing list when TMDB is available. TMDB runtime and direct trailer metadata are fetched for a winner in one request. The app labels search links and catalogue fallbacks. The bundled film catalogue is a mix of hand-picked summaries and Wikipedia/Wikidata metadata. Streaming availability and local showtimes are subject to change. This project does not add a persistent TMDB query cache. See the [TMDB API FAQ](https://developer.themoviedb.org/docs/faq).

For provider-contract and MongoDB cache tests, run `MONGODB_URI=<disposable-local-uri> npm run test:discovery -w server` against a fresh database. This script stubs provider responses and does not spend provider quota.

## Notes

- The fictional restaurant fallback and bundled film catalogue are labeled in the room. In offline mode, remote artwork and external links may still require an internet connection.

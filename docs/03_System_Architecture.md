# System Architecture — Pickle

**Project:** Pickle  
**Version:** 1.0  
**Date:** December 4, 2026  

---

## 1. High-Level Architecture
Pickle follows a **client-server-database** architecture with an event-driven real-time layer for multi-user room synchronization and server-side integration with external discovery APIs.

```mermaid
flowchart LR
    Client["React SPA (Vite + CSS/Glass Garden UI)"] -->|HTTPS REST / JSON| API["Node.js + Express REST API"]
    Client <-->|WSS Socket.IO| WS["Socket.IO Real-Time Server"]
    API --> Auth["Auth & Session Service (JWT + bcrypt)"]
    API --> RoomSvc["Room & Filter Service"]
    API --> Discovery["Discovery & Cache Service"]
    WS --> VoteEngine["Voting & Consensus Engine"]
    Discovery -->|Places Search + Photos| Google["Google Places API"]
    Discovery -->|Discover + Trailers| TMDB["TMDB API"]
    Auth --> DB[("MongoDB")]
    RoomSvc --> DB
    Discovery --> DB
    VoteEngine --> DB
```

---

## 2. Architectural Layers

### 2.1 Presentation Layer (Frontend — React SPA)
- **Framework:** React 18+ with Vite for fast bundling and HMR.
- **Routing:** React Router (`/` Home, `/create` 3-Step Wizard, `/join/:code?` Guest Join, `/room/:code/lobby` Lobby, `/room/:code/swipe` Swipe Deck, `/room/:code/results` Match/Top Picks/Tie-Breaker, `/profile` Favorites & History).
- **State Management:**
  - `AuthContext` for logged-in user or guest identity (`participantId`, `nickname`, `token`).
  - `RoomContext` + Socket.IO client hook (`useRoomSocket`) managing synchronized room state (`participants`, `status`, `deck`, `myVotes`, `progress`, `result`).
- **Gesture & Accessibility Layer:** Pointer/touch drag physics for the top card + button controls + global keyboard listener (`ArrowLeft`, `ArrowRight`, `Escape`).

### 2.2 Application & Real-Time Layer (Backend — Node.js + Express + Socket.IO)
- **REST API (`/api/*`):** Handles stateless operations—user registration/login, room creation, filter preview counts, saved favorites, decision history, and external API proxying/caching.
- **WebSocket Server (Socket.IO):** Manages stateful, low-latency room events:
  - Room namespaces/channels keyed by `roomCode` (e.g., `room:DILL42`).
  - Tracks live socket-to-participant mapping so disconnects/reconnects are handled gracefully.
  - Enforces vote privacy: individual `vote:cast` events are validated and stored on the server, while only aggregate progress (`completedCount`, `participantStatus`) is broadcast to peers.

### 2.3 Data & Persistence Layer (MongoDB)
- **Collections:**
  - `users`: Registered user accounts, hashed passwords, default preferences, and saved favorites.
  - `rooms`: Room metadata, host info, category, filter configuration, frozen candidate `deck`, `participants` array, `votes` map/array, `tieBreaker` state, `status` (`lobby` | `voting` | `matched` | `top_picks` | `tiebreaker` | `completed`), and `finalChoice`.
  - `query_caches`: Cached normalized responses from Google Places and TMDB keyed by filter hash, with MongoDB TTL index (e.g., 6 hours for restaurants, 24 hours for movies) to reduce API costs and latency.

### 2.4 External Services Layer
- **Google Places API (New / v1):**
  - Geocoding API (if user enters a neighborhood string like `"Campus neighborhood"` or `"Champaign, IL"`).
  - Places Nearby Search / Text Search for restaurants matching radius, price, openNow, and cuisine.
  - Photo proxy endpoint (`/api/discovery/photo/:ref`) so the `GOOGLE_PLACES_API_KEY` is never exposed to the browser.
- **TMDB API (v3):**
  - `/discover/movie` with `with_original_language`, `with_genres`, and `sort_by=popularity.desc`.
  - `/movie/{id}` and `/movie/{id}/videos` for runtime and YouTube trailer keys.

---

## 3. Core Data Flows

### 3.1 Room Creation & Deck Freezing
1. Host completes Step 1 & Step 2 in React and requests a live preview count (`POST /api/discovery/preview`).
2. Backend checks `query_caches` (or queries Google Places / TMDB), normalizes items, and returns the count.
3. Host clicks **"Build my room"** (`POST /api/rooms`).
4. Backend generates a unique 6-char `roomCode`, freezes the top N (e.g., 10–15) normalized cards into `room.deck`, saves the `Room` document in MongoDB, and returns `{ roomCode, joinUrl }`.

### 3.2 Real-Time Swiping & Consensus Flow
```mermaid
sequenceDiagram
    participant U as Participant Client
    participant WS as Socket.IO Server
    participant DB as MongoDB

    U->>WS: emit("vote:cast", { roomCode, cardId, type: "yes"|"no"|"super"|"veto" })
    WS->>DB: Validate token availability (Super Like / Veto) & persist vote
    WS->>WS: Evaluate Consensus Engine
    alt Unanimous Yes (All active participants liked & not vetoed)
        WS->>DB: Update room.status = "matched", finalChoice = cardId
        WS-->>U: broadcast("room:matched", { card, voters })
    else All participants finished & no unanimous match
        WS->>DB: Compute Top Picks ranking (excluding vetoes) & set status = "top_picks"
        WS-->>U: broadcast("room:top_picks", { rankedList })
    else Voting still in progress
        WS-->>U: ack("vote:accepted", { myVotes, tokensLeft })
        WS-->>U: broadcast("room:progress", { participantProgress })
    end
```

### 3.3 Consensus & Scoring Algorithm
1. **Eligibility Filter:** Any card with at least one `veto` vote is immediately excluded from unanimous match and Top Picks.
2. **Unanimous Match Check:** Triggered when `activeParticipants.length >= 2` (or `>= 1` in solo preview) and every active participant has voted `yes` or `super` on `cardId`.
3. **Weighted Score (Top Picks):**
   - `yes` = `+1` point
   - `super` = `+2` points
   - `no` = `0` points
   - Sort descending by `score`, then descending by `supportCount` (number of people who liked it), then ascending alphabetically by `name`.
4. **Tie-Breaker:** Takes the top 2 cards from Top Picks. Each participant casts 1 final vote; when all vote (or host closes), the higher vote count wins (ties broken by original weighted score).

---

## 4. Security & Deployment Architecture
- **Environment Separation:** Secrets (`MONGO_URI`, `JWT_SECRET`, `GOOGLE_PLACES_API_KEY`, `TMDB_API_KEY`) managed via `.env` on the server; never bundled into React client builds.
- **Deployment Target:**
  - Frontend: Vercel or Netlify (static SPA with SPA rewrite rules).
  - Backend + WebSockets: Render, Railway, or Fly.io (persistent Node.js process supporting WebSockets).
  - Database: MongoDB Atlas (M0 free tier or higher).

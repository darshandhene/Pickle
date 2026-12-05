# Product Requirements Document (PRD) & Module/Feature Breakdown — Pickle

**Project:** Pickle  
**Version:** 1.0  
**Date:** December 4, 2026  

---

## 1. Product Vision & Goals
Pickle turns *"Where should we eat?"* / *"What should we watch?"* into a 2-minute, pressure-free group decision. Having validated the UX and interaction model via the Part B Clickable Prototype and Heuristic Evaluation, the goal of this phase is to build the **production full-stack web application** with real-time multi-device rooms, live restaurant/movie data, persistent accounts, and deployment.

---

## 2. Main Modules & Feature Breakdown

### Module 1: Authentication & User Profile (`auth` / `users`)
- **Guest Session Support:** Instant room entry with just a nickname and ephemeral `participantId` stored in `sessionStorage`/`localStorage` so no sign-up blocks group participation.
- **Account Registration & Login:** Email + password sign-up/login with JWT authentication.
- **User Dashboard:** View past decision rooms, winning picks, and saved favorite restaurants/movies.
- **Default Preferences:** Save dietary preferences (e.g., Vegetarian) and default location to pre-fill the room wizard.

### Module 2: Room Creation & Filter Wizard (`rooms`)
- **3-Step Guided Wizard:**
  - *Step 1 — Category Selection:* Out for a bite (**Restaurants**) vs. In for a movie (**Movies**).
  - *Step 2 — Mood & Constraints:*
    - Restaurants: Nickname, Room Name, Location (address autocomplete or browser geolocation), Budget (`$`, `$$`, `$$$`), Distance (`1 mi`, `3 mi`, `5 mi`, `10 mi`), Cuisines, Vegetarian toggle, Open Now toggle.
    - Movies: Nickname, Room Name, Cinema/Language multi-select (Hollywood, Bollywood, Korean, Tamil, Telugu, Malayalam, Marathi, Japanese, French, Spanish), Genre multi-select.
  - *Step 3 — Live Candidate Count & Room Generation:* Pre-checks API/cache count before building the room; generates a 6-character code (e.g., `DILL42`), shareable URL, and QR code.
- **Edit Filters:** Host can return to Step 2 from the lobby to adjust filters before starting.

### Module 3: Real-Time Lobby & Room Synchronization (`lobby` / `sockets`)
- **Join via Code, Link, or QR:** Direct deep-link `/join/:code` or manual code entry.
- **Live Crew Roster (2–8 users):** Real-time updates via Socket.IO as friends join, toggle Ready status, or leave.
- **Host Controls:** Start round when crew is ready; manage room lifecycle.
- **Reconnection Recovery:** Refreshing the browser restores the user's session in the active room without losing vote progress.

### Module 4: Discovery & External API Integration (`discovery`)
- **Google Places Service (Restaurants):**
  - Geocode starting neighborhood/address to `lat/lng`.
  - Fetch nearby restaurants filtered by radius, price level, cuisine keyword, and `openNow`.
  - Fetch/proxy photo URLs, ratings, address, and Google Maps URL.
- **TMDB Service (Movies):**
  - Query `/discover/movie` using mapped ISO-639-1 language codes (`hi`, `ko`, `ta`, `te`, `ml`, `mr`, `ja`, `fr`, `es`, `en`) and TMDB genre IDs.
  - Enrich with runtime, release year, synopsis, poster image URL, and YouTube trailer key.
- **Server-Side Caching & Normalization:** Normalize both restaurants and movies into a consistent `CardItem` schema and cache query results in MongoDB/in-memory LRU to avoid redundant external API calls.

### Module 5: Interactive Swipe Deck & Voting Engine (`voting`)
- **Multi-Modal Controls:**
  - Touch/mouse drag-to-swipe card stack with directional tilt and `YES` / `PASS` visual stamps.
  - Accessible `Pass` and `Yes` buttons.
  - Keyboard shortcuts (`←` Pass, `→` Yes).
- **Special Tokens (1 each per user per round):**
  - **Super Like (`+2` weight):** Highlights enthusiasm in weighted Top Picks scoring.
  - **Veto (Group Exclusion):** Confirmation modal (*"A hard no for everyone?"*) before removing the option from the group's eligible results.
- **Undo Action:** Reverts the user's most recent vote on the backend and restores Super Like / Veto token if used on that card.
- **Private Progress Tracker:** Displays `X of Y choices made` and peer completion avatars without exposing individual votes.

### Module 6: Consensus, Top Picks & Tie-Breaker Engine (`results`)
- **Unanimous Match Detection:** Real-time check on every vote; if `yesCount + superLikeCount === activeParticipants.length` and not vetoed, immediately broadcast `match:found`.
- **Match Reveal Screen:** Celebratory dark-forest card with group avatars, item details, **Save Favorite**, and **View Plan/Film Details** modal (Google Maps link, menu/website, or movie trailer/streaming info).
- **Exhausted Deck Recovery:** If a user finishes without a match and wants to revisit, allow *"Review from the start"* or *"Change preferences"*.
- **Top Picks Fallback:** When all participants finish with no unanimous match, rank non-vetoed items by `weightedScore = sum(Yes: 1, SuperLike: 2)` (ties broken by support count, then alphabetically). Allow host/group to pick directly or launch a Tie-Breaker.
- **1v1 Tie-Breaker:** Head-to-head final vote on the top 2 ranked candidates with live tally and winner reveal.

### Module 7: Design System & Accessibility (`ui`)
- **"Glass Garden" Theme:** Preserves the exact visual identity from the prototype—soft radial mint/lilac background, frosted glass panels, luminous lime (`#d0ff66`) primary CTAs, deep forest (`#192a20`) dark cards, and clean typography.
- **Toast & Modal System:** Non-intrusive status toasts and accessible focus-trapped modals (Veto confirmation, Leave Room confirmation, Plan Details).

---

## 3. MVP vs. Post-MVP Scope

| Feature | MVP (Core Release) | Phase 2 (Enhancements) |
| :--- | :---: | :---: |
| Guest join via code / link | Yes | — |
| QR Code generation for room invite | Yes | — |
| Registered user accounts (JWT) | Yes | OAuth (Google Sign-In) |
| Restaurants (Google Places API) | Yes | Dietary tag enrichment / Yelp link |
| Movies (TMDB API + Trailers) | Yes | Streaming availability (JustWatch/TMDB Providers) |
| Real-time WebSocket rooms (2–8 users) | Yes | In-room reactions / quick presets |
| Swipe gestures + Buttons + Keyboard | Yes | — |
| Super Like, Veto (with modal), Undo | Yes | — |
| Unanimous Match + Top Picks + Tie-Breaker | Yes | Combined "Dinner + Movie" two-round session |
| Save Favorites & Decision History | Yes | Saved Crew / Friend Groups |

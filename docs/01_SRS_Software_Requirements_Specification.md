# Software Requirements Specification (SRS) — Pickle

**Project:** Pickle — Group Decision-Making Web Application ("Swipe together. Decide in two minutes.")  
**Course:** CS409 — Art of Web Programming (Fall 2026)  
**Team:** Anushka Nirmalkumar Gosavi (`agosavi2`), Darshan Dhene (`ddhene2`), Shivani Darekar (`darekar3`)  
**Version:** 1.0  
**Date:** December 4, 2026  

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, and interface requirements for **Pickle**, a full-stack, real-time collaborative web application that helps groups of 2–8 people decide where to eat or what to watch in under two minutes. It serves as the authoritative baseline for the development team transitioning from the Part B interactive prototype (`Pickle_Browser_Prototype.html`) to the production web application.

### 1.2 Scope
Pickle eliminates group-chat decision fatigue by replacing open-ended text debates with a structured, low-friction voting flow:
1. **Room Creation & Shared Filtering:** A host selects a category (**Restaurants** or **Movies**), configures shared constraints (location, budget, distance, dietary options, open-now status, cinema/language, genres), and generates a shareable room code, link, and QR code.
2. **Frictionless Joining:** Friends (2–8 participants) join via browser with a nickname (guest access) or signed-in account—no app download required.
3. **Private Swiping & Weighted Tokens:** Participants privately swipe/vote (`Yes`, `Pass`, `Super Like`, `Veto`, `Undo`) on a synchronized deck of real venues or films fetched from **Google Places API** and **TMDB API**.
4. **Real-Time Consensus & Fallback:** A unanimous `Yes` triggers an immediate **Match Reveal**. If no unanimous match occurs after all participants finish, Pickle computes **Top Picks** (weighted ranking excluding vetoed items) and offers a **1v1 Tie-Breaker** round.
5. **Post-Decision Actions:** Results link to verified directions/menus (restaurants) or trailers/watch details (movies). Authenticated users can save favorites and view past decision history.

### 1.3 Definitions, Acronyms, and Abbreviations
- **Host:** The user who creates a decision room, configures filters, and initiates the voting round.
- **Participant / Guest:** Any user in a room (authenticated or nickname-only guest).
- **Deck:** The ordered list of candidate restaurant or movie cards generated from room filters.
- **Super Like:** A per-user, per-round token (1 per round) worth **2 positive points** in Top Picks ranking.
- **Veto:** A per-user, per-round token (1 per round) that **eliminates** an option from the entire group's results, guarded by a confirmation modal.
- **Top Picks:** Ranked fallback list displayed when no unanimous match is achieved.

---

## 2. Overall Description

### 2.1 Product Perspective
Pickle is a standalone, mobile-first responsive web application built on a React SPA frontend, Node.js/Express.js REST API, Socket.IO WebSocket server, MongoDB database, and external third-party data providers (Google Places API and TMDB API).

### 2.2 User Classes and Characteristics
| User Class | Description | Capabilities |
| :--- | :--- | :--- |
| **Guest Participant** | Joins a room via code, link, or QR code with only a nickname. | Join rooms, view shared filters, swipe/vote, use Super Like/Veto/Undo, view match/Top Picks, participate in tie-breaker. |
| **Registered User** | Authenticated user with email/password account. | All Guest capabilities plus: persistent profile/dietary defaults, saved favorites, decision history, and saved crew/room templates. |
| **Room Host** | Either a Guest or Registered User who initiates a room. | Configure/edit room filters, manage lobby (start round, kick/remove inactive guest if needed), trigger tie-breaker or new round. |

### 2.3 Operating Environment
- **Client:** Modern desktop and mobile browsers (Chrome, Safari, Edge, Firefox) across mobile (≥360px), tablet, and desktop viewports.
- **Server:** Node.js LTS runtime with Express.js and Socket.IO.
- **Database:** MongoDB (Atlas or self-hosted).
- **Network:** HTTPS for REST APIs and WSS (WebSockets over TLS) for real-time synchronization.

### 2.4 Design and Implementation Constraints
- **CS409 Stack Alignment:** Must use React, JavaScript/HTML/CSS, Node.js, Express.js, MongoDB, WebSockets, Google Places API, and TMDB API.
- **Privacy of Votes:** Individual swipes (`Yes`/`Pass`/`Super Like`) must remain private during voting to prevent social pressure; only completion progress is broadcast until reveal.
- **API Quotas & Latency:** External API responses (Google Places, TMDB) must be cached server-side to minimize latency and respect rate limits.

---

## 3. Specific Requirements

### 3.1 Functional Requirements

#### FR-1: Authentication & User Accounts
- **FR-1.1:** Users shall be able to register with a unique email, display name/nickname, and password (hashed with bcrypt).
- **FR-1.2:** Users shall be able to log in and receive a secure session token (JWT via HTTP-only cookie or Authorization header).
- **FR-1.3:** Users shall be able to participate in any room as a **Guest** by providing only a nickname, without creating an account.
- **FR-1.4:** Authenticated users shall be able to view and update default preferences (e.g., vegetarian/dietary flags, default city/neighborhood).

#### FR-2: Room Creation & Filter Configuration
- **FR-2.1:** A host shall select a category: **Restaurants** or **Movies** (Step 1 of wizard).
- **FR-2.2:** For **Restaurants**, the host shall configure: Room Name, Host Nickname, Starting Location (text/geocoded or browser geolocation), Budget per person (`$`, `$$`, `$$$`), Search Radius (e.g., 1, 3, 5, 10 miles), Optional Cuisines, Vegetarian/Dietary toggle, and Open Now toggle.
- **FR-2.3:** For **Movies**, the host shall configure: Room Name, Host Nickname, Cinema/Language tags (multi-select, e.g., Hollywood, Bollywood, Korean, Tamil, Telugu, Malayalam, Marathi, Japanese, French, Spanish), and Genre tags (multi-select).
- **FR-2.4:** The system shall preview the count of matching candidates before room creation and warn the host if 0 results match, prompting filter relaxation.
- **FR-2.5:** Upon creation, the system shall generate a unique 6-character alphanumeric room code (e.g., `DILL42`), a shareable join URL, and a scannable QR code.

#### FR-3: Lobby & Real-Time Presence
- **FR-3.1:** A room shall support **2 to 8 participants** simultaneously (with 1-person solo preview allowed for testing).
- **FR-3.2:** Participants joining via code/URL shall enter a nickname and immediately appear in the host's and peers' lobby in real time.
- **FR-3.3:** The lobby shall display shared room filters, participant list with Ready status, and host controls to edit filters or start the swiping round.
- **FR-3.4:** Participants shall be able to leave a room cleanly (with confirmation if a round is active).

#### FR-4: Deck Generation & External Data Integration
- **FR-4.1:** For **Restaurants**, the backend shall query Google Places API (Nearby Search / Text Search + Place Details/Photos) matching location, radius, price level, keyword/cuisine, and open-now constraints, normalizing results into a unified card schema.
- **FR-4.2:** For **Movies**, the backend shall query TMDB API (`/discover/movie` + genre/language mappings + poster URLs + videos/trailers) matching selected cinemas/languages and genres.
- **FR-4.3:** Every participant in the same room round shall receive the exact same ordered card deck.

#### FR-5: Private Swiping & Voting Mechanics
- **FR-5.1:** Users shall be able to vote on the active card via touch/mouse drag gestures, on-screen buttons (`Pass`, `Yes`, `Super Like`, `Veto`), or keyboard shortcuts (`←` Pass, `→` Yes).
- **FR-5.2:** Each participant shall receive **1 Super Like** (worth 2 points) and **1 Veto** (excludes card for the entire group) per round.
- **FR-5.3:** Triggering **Veto** shall open a confirmation modal (*"A hard no for everyone?"*) to prevent accidental group-wide removal (Nielsen's Error Prevention heuristic).
- **FR-5.4:** Participants shall be able to **Undo** their last swipe, reverting the vote on the server and restoring any spent Super Like or Veto token.
- **FR-5.5:** The UI shall display the participant's own progress (`X of Y choices made`) and anonymized/avatar completion status of peers (`3 of 4 friends finished`) without revealing individual votes.

#### FR-6: Consensus, Top Picks & Tie-Breaker Engine
- **FR-6.1 (Unanimous Match):** If all active participants in the room vote `Yes` or `Super Like` on the same card (and it has not been vetoed), the server shall immediately transition the room to the **Match Reveal** state and broadcast the winning option to all connected clients.
- **FR-6.2 (Exhausted Deck — No Votes / All Passed):** If a user exhausts the deck with no eligible group match yet, or all options are passed/vetoed, the system shall provide an **Exhausted Deck** recovery view (*"Review from the start"* or *"Change preferences"*).
- **FR-6.3 (Top Picks Fallback):** Once all participants finish swiping without a unanimous match, the server shall calculate weighted scores (`Yes = 1`, `Super Like = 2`, `Veto = excluded`) and rank remaining candidates in descending order of score (with tie-breaking display indicator and alphabetical secondary sort).
- **FR-6.4 (1v1 Tie-Breaker):** From Top Picks, the host (or group) can launch a **Tie-Breaker** comparing the top 2 candidates head-to-head; participants cast one final vote, and the majority winner is revealed as the final group plan.

#### FR-7: Post-Decision Actions, Favorites & History
- **FR-7.1:** The Match Reveal / Final Plan screen shall display full details, including verified Google Maps directions/website/menu links (for restaurants) or synopsis, runtime, language, and trailer/TMDB link (for movies).
- **FR-7.2:** Authenticated users shall be able to **Save to Favorites** and view their **Decision History** (past rooms and winning picks) from their profile/dashboard.

---

## 4. Non-Functional Requirements

| Category | Requirement |
| :--- | :--- |
| **Performance** | API responses for cached/local queries < 200ms; WebSocket state updates (join, progress, match reveal) propagated to all room clients in < 300ms. |
| **Usability & Accessibility** | WCAG 2.1 AA color contrast (dark forest `#192a20` text on light/glass surfaces); full keyboard navigation (`←`/`→`, `Tab`, `Enter`, `Esc` for modals); touch targets ≥ 44×44px. |
| **Responsiveness** | Fluid layout supporting mobile (360px–767px), tablet (768px–1023px), and desktop (1024px+) viewports. |
| **Reliability & State Recovery** | Room and vote state persisted in MongoDB so page refreshes or brief WebSocket disconnects seamlessly rejoin the participant at their exact card index. |
| **Security** | Passwords hashed via bcrypt (cost ≥ 10); API keys (`GOOGLE_PLACES_API_KEY`, `TMDB_API_KEY`) stored strictly server-side; CORS restricted to frontend origin; input validation on all endpoints. |
| **Scalability** | Stateless REST handlers; Socket.IO rooms isolated by `roomCode`; TTL indexes in MongoDB to auto-expire stale guest rooms after 24 hours. |

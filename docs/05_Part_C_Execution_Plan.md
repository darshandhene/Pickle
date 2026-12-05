# Part C Execution Plan & 4-Day Sprint Roadmap — Pickle

**Deadline:** Tuesday, December 8, 2026, 11:59 PM CT (No late days)  
**Current Date:** Friday, December 4, 2026  
**Time Remaining:** ~4 Days  

---

## 1. Part C Grading & Deliverable Checklist

| Rubric / Deliverable | Weight | Required Evidence for Submission |
| :--- | :---: | :--- |
| **Design (UX, UI, Responsiveness, Heuristic Eval)** | **35%** | Mobile-first responsive Glass Garden UI, ≥1 documented heuristic evaluation revision (before/after), written explanation of design decisions. |
| **Frontend Implementation** | **15%** | React SPA consuming RESTful API + WebSockets, smooth swipe/keyboard/button flows. |
| **Backend Implementation** | **15%** | Node.js + Express RESTful API, MongoDB persistence, Socket.IO real-time sync. |
| **Video (≤ 3 minutes)** | **15%** | Problem/target users story, live demo of core user flows, design motivation & heuristic evaluation revision. |
| **User Authentication** | **10%** | Register, login, protected routes (favorites/history), plus frictionless guest room joining. |
| **GitHub + Hosting** | **Req.** | Public/shared GitHub repo with `uiucwp` added; live hosted URL. |

---

## 2. 3-Person Role Split (Parallel Execution)

| Team Member | Role | Primary Ownership |
| :--- | :--- | :--- |
| **Member 1** | **Frontend & Design Lead** | React + Vite setup, Glass Garden CSS design system, responsive mobile/desktop layouts, 3-step Wizard, Swipe Deck (drag + buttons + keyboard), Veto/Details modals, Heuristic Revision UI polish. |
| **Member 2** | **Backend, Auth & Database Lead** | Express server, MongoDB + Mongoose models (`User`, `Room`), JWT Auth (`/api/auth/*`), User Favorites & History (`/api/users/*`), Room REST endpoints (`/api/rooms/*`), Input validation & error handling. |
| **Member 3** | **Real-Time, Discovery APIs, DevOps & Video** | Socket.IO server & client hook (`useRoomSocket`), Consensus/Top Picks/Tie-Breaker engine, TMDB + Google Places integration (with MongoDB/seeded fallback), Hosting (Render/Railway + Vercel + Atlas), Video recording & editing. |

---

## 3. Day-by-Day 4-Day Sprint Plan

### Day 1 — Friday, Dec 4 (Tonight): Scaffold & Core Backend + Auth
- [ ] Initialize `client/` (React + Vite) and `server/` (Express + Mongoose + Socket.IO) in GitHub repo; add `uiucwp` as collaborator/reporter.
- [ ] Provision MongoDB Atlas cluster and `.env` keys (`MONGO_URI`, `JWT_SECRET`, `TMDB_API_KEY`, `GOOGLE_PLACES_API_KEY`).
- [ ] Implement `User` model + `/api/auth/register`, `/api/auth/login`, `/api/auth/me`.
- [ ] Port Glass Garden CSS tokens and base components (`Header`, `GlassPanel`, `Modal`, `Toast`) from `Pickle_Browser_Prototype.html`.

### Day 2 — Saturday, Dec 5: Discovery, Rooms & Lobby Sync
- [ ] Implement `Room` model + `/api/rooms` (`POST` create, `GET :code`, `POST :code/join`, `PATCH :code/filters`).
- [ ] Implement TMDB service + Google Places service (with local Champaign/Urbana MongoDB fallback dataset in case of API quota/billing delays).
- [ ] Build React Auth pages (Login/Register modal or page) + 3-Step Room Wizard + QR/Link Lobby.
- [ ] Wire Socket.IO `room:join`, `lobby:updated`, `room:start` across two browser windows.

### Day 3 — Sunday, Dec 6: Swiping, Consensus, Favorites & Heuristic Revision
- [ ] Build Swipe Deck (`SwipeCard`, drag physics, `←`/`→` keys, `Super Like`, `Veto` modal, `Undo`).
- [ ] Implement backend Consensus Engine (`room:matched`, `room:top_picks`, `tiebreaker:start`, `tiebreaker:vote`).
- [ ] Implement Favorites & Decision History (`/api/users/favorites`, `/api/users/history`) + Profile page.
- [ ] **Heuristic Evaluation Revision:** Run a quick usability pass on the live app (mobile + desktop), document at least 1–2 concrete revisions (e.g., Veto confirmation modal + Undo token recovery + clearer mobile filter feedback), and capture before/after screenshots.

### Day 4 — Monday, Dec 7 – Tuesday, Dec 8: Deploy, Test, Video & Submit
- [ ] Deploy Backend + Socket.IO (Render/Railway) and Frontend (Vercel/Netlify); verify CORS, WSS, and Auth end-to-end on mobile and desktop.
- [ ] Write the **Design Decisions & Heuristic Evaluation** write-up (incorporating Part B feedback + Part C revisions).
- [ ] Record and edit the **≤ 3-minute demo video** (voice-over story + live multi-device room demo + auth + design/heuristic explanation).
- [ ] Submit Google Form before **Dec 8, 11:59 PM CT** (verify repo access for `uiucwp`, live URL, and video link).

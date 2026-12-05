# Pickle: heuristic evaluation revisions (Member 1, frontend and design)

This document records the design revisions we made to Pickle in response to our
Part B heuristic evaluation, using Nielsen's 10 usability heuristics. Each
revision lists the heuristic, what the interface did before, what we changed and
where the change lives in the code.

> **To fill in before submitting:** each revision has a *Part B evidence* line.
> Replace it with what your participants actually said or did during the Part B
> session, and the severity rating (0 to 4) the group gave it. Do not keep the
> placeholder text.

| # | Revision | Heuristic | Severity (Part B) |
| --- | --- | --- | --- |
| 1 | Veto confirmation: "A hard no for everyone?" | #5 Error prevention | _fill in_ |
| 2 | Undo gives back the spent Super Like or Veto, and says so | #3 User control and freedom | _fill in_ |
| 3 | Live "N options fit" feedback while filtering, also on phones | #1 Visibility of system status | _fill in_ |
| 4 | Create-room form split into a 3-step wizard with progress | #1 Visibility of system status, #8 Aesthetic and minimalist design | _fill in_ |
| 5 | Details pop-up on swipe cards, with voting inside it | #6 Recognition rather than recall, #7 Flexibility and efficiency | _fill in_ |

---

## 1. Veto confirmation (Error prevention)

A Veto removes an option for **everyone** in the room, and each person only gets
one. It is the most consequential action in the swipe deck.

**Before.** The confirmation was titled "Veto *{option}*?" with "Cancel" and
"Veto it" buttons. It didn't say up front that this is your only Veto, and it
didn't say whether the action could be taken back. Which button had keyboard
focus was left to the browser rather than chosen on purpose.

**After.**
- The eyebrow asks "Use your one veto?" and the title is "A hard no *for everyone?*", so both the scarcity and the group-wide effect are stated before the click.
- The body names the option and explains the consequence: it is removed for everyone, it stays anonymous, and Undo gives the Veto back.
- The buttons are "Keep it" and "Yes, veto". **Focus starts on "Keep it"**, so a stray Enter is harmless. Esc and clicking outside the dialog also cancel.

![Veto confirmation after the revision](img/veto-after.jpg)

*Part B evidence:* _fill in (e.g., a participant who vetoed by accident, or hesitated before the old dialog)._

**Code:** `client/src/components/SwipeDeck.jsx` (dialog copy) and
`client/src/components/ConfirmDialog.jsx` (risky actions focus the safe button).

---

## 2. Undo restores tokens (User control and freedom)

**Before.** Undo (button or Z key) already removed your last swipe. Because the
server counts used tokens from your remaining swipes, undoing a Super Like or
Veto already made it available again. But nothing told the user, so people had
no reason to trust they could recover a spent token.

**After.**
- Undo shows a confirmation that names what came back: "Undone. Your Veto is back.", "Undone. Your Super Like is back." or "Swipe undone."
- The Veto dialog mentions up front that Undo returns the Veto, so people know there is a way out before they commit.
- The Undo button stays visible next to the vote buttons and is disabled (not hidden) when there is nothing to undo.

![Toast after undoing a Veto](img/undo-after-toast.jpg)

*Part B evidence:* _fill in._

**Code:** `client/src/pages/room/useRoom.js` (`undo`), used by
`Swiping.jsx` and `Waiting.jsx`.

---

## 3. Live filter feedback on mobile (Visibility of system status)

**Before.** Filters were one long form. You only found out a combination matched
nothing **after** pressing "Create room", from a server error ("Nothing matches
those filters…"). On a phone the error appeared below the fold.

**After.**
- As soon as a category is chosen, a live count updates within about a third of a second of every change: "20 places fit", then "11 places fit" after choosing $.
- The count sits in the footer next to the Continue / Create button, so it is visible on phones, not only in the desktop side rail.
- When nothing matches, the line turns red ("No places fit. Loosen a filter.") and **Create room is disabled**, so the dead end can't be reached at all. This is also error prevention.
- On larger screens the side rail shows a preview of the first three options.

| Before | After |
| --- | --- |
| ![Single long form](img/create-before-single-form.jpg) | ![Live count on step 2](img/create-after-step2-live-count.jpg) |

![No results: red count and disabled Create button](img/create-after-no-results.png)

*Part B evidence:* _fill in._

**Code:** `client/src/pages/CreateRoom.jsx` (`usePreview`, `PreviewLine`) and a
new read-only endpoint `POST /api/rooms/preview` in
`server/src/routes/rooms.js`, which counts matches without creating a room.
*(Backend teammates: it reuses `sanitizeFilters` and `buildDeck`, so no new
filtering logic.)*

---

## 4. Three-step create-room wizard (Visibility of system status, Aesthetic and minimalist design)

**Before.** One page held the category choice and every filter at once (location,
distance, price, cuisine dropdown, dietary chips, open now).

**After.** Three short steps, matching our prototype:
1. **The plan:** Restaurants or Movies, as two photo cards. This step is skipped automatically when you arrive from the home page's "Eat." or "Watch." panel, because you already chose.
2. **The basics:** where, how far and budget (restaurants) or genre (movies).
3. **Final touches:** cuisine (now tappable chips instead of a dropdown), dietary needs and open now; or minimum rating and era.

A progress bar and "Step 2 of 3 · The basics" are always visible. On larger
screens a side rail lists the steps with done / current / upcoming states. Back
keeps every answer. Focus moves to each step's heading for keyboard and
screen-reader users.

![Wizard step 1](img/create-after-step1.jpg)

*Part B evidence:* _fill in._

**Code:** `client/src/pages/CreateRoom.jsx`.

---

## 5. Details pop-up (Recognition rather than recall, Flexibility and efficiency)

**Before.** A swipe card showed a two-line summary only. To learn more, you had
to leave Pickle and search, then remember the option when you came back.

**After.**
- A "Details" button on the top card, or the **I** key, opens the full description, hours, tags and outside links (map and menu, or trailer).
- You can vote **Pass** or **Yes** directly from the pop-up, so looking closer never costs an extra step.
- Esc, the close button or clicking outside closes it. The button sits outside the draggable card, so pressing it never starts a swipe by accident.

![Details pop-up](img/details-after.jpg)

*Part B evidence:* _fill in._

**Code:** `client/src/components/DetailsDialog.jsx`, opened from
`client/src/components/SwipeDeck.jsx`.

---

## Keyboard shortcuts (for the demo video)

| Key | Action |
| --- | --- |
| → | Yes |
| ← | Pass |
| ↑ | Super Like (counts double) |
| ↓ | Veto (asks to confirm) |
| I | Details |
| Z or Backspace | Undo last swipe |
| Esc | Close any pop-up without acting |

# Fair desk (U.A.U 페어 데스크)

Small art fair committees run recruiting, confirmation, exhibitor details and the public exhibitor page.

## Pages
- `/dashboard/fairs` — committee members see their fairs and open a new desk (approved gallery, institution, director or curator accounts, or UNFRAME admins). Galleries see their applications.
- `/dashboard/fairs/{fairId}` — the committee desk: notice and booth types, applications (status, payment status, booth number, review note, CSV, confirmation mail draft), exhibits (submission status, change requests, works CSV with image links and suggested file names), exhibitor page (publish, update, hide).
- `/fairs/{fairId}` — public recruiting page and, once published, the exhibitor page.
- `/fairs/{fairId}/booth` — a gallery applies, edits before a decision, withdraws, and after confirmation adds artists and works in Korean and English (or imports them from a U.A.U artist page).

## Data
- `fair_desks/{fairId}` — owner uid and up to five committee emails (members sign in with that verified email).
- `fair_applications/{fairId}__{uid}` — one per gallery per fair.
- `fair_notes/{fairId}__{uid}` — committee-only review notes.
- `fair_exhibitors/{fairId}__{uid}` — public copy written on publish. Prices appear only where the gallery chose "show price".

No money moves through U.A.U. Booth fees go to the committee's own account; the desk records "paid" only.

## Deploying
The rules for these collections live in `firestore.rules` and are covered by `tests/fair-desk.rules.test.cjs` (`npm run test:firestore-rules` inside the Firestore emulator). Until the rules are deployed, the new pages load but can't read or write. Pull the latest `main` before deploying rules so no newer rule is lost.

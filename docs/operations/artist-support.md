# Artist feedback and Guest Open Table

- Artist: `/dashboard/feedback`. Each paid pass has at most one request in each of its two six-month periods. The clock is the KST calendar, anchored to the staff-confirmed pass start date. Dates are required for new/edited passes; correct dates for existing passes that only have a seal. A dated pass expires on its specified last day or at its one-year anniversary, whichever comes first. The current owner's artist profile provides the membership; a different account never inherits it. No Orbs or checkout data are changed.
- Public: `/open-table`. No session is created or published by deployment. Staff enter the confirmed guest and schedule, save a private draft, and explicitly publish it when ready. Only signed-in artist accounts can apply; paid status is not required. Closing and hiding block further submissions; decisions remain visible to each applicant privately. Application results do not change feedback entitlement.
- Staff: `/admin/artist-support`. Active super admins, editors, and curators can answer a pending feedback request, manage guest sessions, and select applicants. Replies and decisions are shown inside the respective account page. No emails, notices, invitations, or calendar events are sent. The capacity control blocks overbooking, including simultaneous reviews.

## Firebase

No service account key is involved. The browser reads and writes with the Firebase client SDK as the signed-in user, and `firestore.rules` decide everything against the server clock: the paid membership half, the application window, one request per artist, staff roles and capacity. The checks in `app/artist-support/service.ts` only choose the message to show.

- `artist_feedback_requests`, `guest_open_table_applications`: readable by that artist and by active super admins, editors and curators.
- `guest_open_tables`: a published session is readable by anyone, as a raw document. Never add staff or applicant data to it.
- `artist_support_staff`: staff only. Who handled each item, and the selected count per session.

The membership calendar exists twice, in `app/artist-support/model.ts` and in `firestore.rules`. Change both together; `npm run test:firestore-rules` compares them day by day.

Deploy the rules before the site (`firestore.rules` replaces everything that is live, so compare it with the rules in the Firebase console first):

    npx firebase-tools deploy --only firestore:rules --project unframe-uau

After release, load `/open-table` signed out and confirm it shows the real empty state rather than a connection message. Verify member entitlement with an existing paid account if one can be used without creating a real request.

Rules tests need a Firestore emulator on 127.0.0.1:8080. On a Korean macOS start it with `JAVA_TOOL_OPTIONS="-Duser.language=en"`; under a Korean locale the emulator loops on a missing message file.

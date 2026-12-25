# Automatic Orbs

The site can pay Orbs by itself, with no person pressing a button. Today there are two reasons:

- `join_import`: 3 Orbs once per artist, after join.unframe.kr has confirmed that the artist's Google account owns the details they brought in.
- `referral`: 5 Orbs to the inviter for each invited artist whose page is public with 3 or more works, up to 20 people. See `invites.md`.

## Who can do what

- The server signs in to Firebase as one payout account. Its address and password are derived from `IMWEB_CLIENT_SECRET`, which is already set in Netlify, so there is no new secret to choose, copy or store. This repository is public: never write either value down here.
- A super admin registers that account by pressing 자동 지급 켜기 in `/admin/programs`. The registration is `private_integrations/orb_payout` and holds only the account's uid.
- `firestore.rules` let the registered account write one thing: a ledger entry named `<reason>_<uid>` for a reason in `payoutAmounts()`, at exactly that amount, together with the matching wallet balance, for an artist account, once.
- An artist's browser never writes any of this. The server route `/api/join-import` pays only after join's own server answers that the import is this artist's.

## Switching it on

1. Deploy the rules from the latest `main` (test first; see `artist-support.md` for the emulator):

       npx firebase-tools emulators:exec --only firestore --project demo-uau-orb-payout "node --test tests/orb-payout.rules.test.cjs"
       npx firebase-tools deploy --only firestore:rules --project unframe-uau

2. Press 자동 지급 켜기 in `/admin/programs`, signed in as a super admin. It says whether it is on, or still waiting for the rules.

Until then, and whenever a payment fails, the artist sees a button to try again and stays on the list in `/admin/programs`, where staff can pay by hand. Both ways use the same entry id, so nobody is paid twice.

끄기 removes the registration and stops payment at once. If `IMWEB_CLIENT_SECRET` is ever replaced, press 자동 지급 켜기 again at once: until then the account made from the old secret stays registered, and the screen says so.

## Adding another reason

Add it with its amount to `app/orb-payout/model.ts` and to `payoutAmounts()` in `firestore.rules`, give it a label in `app/credits/credit-model.ts`, and call `payOrbs` from a server route that has checked the artist earned it. `payoutAmounts()` takes one entry per artist and reason. A reason that repeats needs its own entry-id rule, as `referral` has (`isReferralPayout`, entry `referral_<inviter>_<friend>`).

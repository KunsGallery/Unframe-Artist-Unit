# U.A.U. writing-credit execution

Writing tools run with the artist's own Firebase token and `firestore.rules`; no service account key is used. The browser supplies a per-operation UUID and reuses it after an uncertain reply (per tab; only a fingerprint, identifier and date are kept, not text). The wallet lock version protects debit and release, and the verified account plus request UUID derive one permanent ledger entry. If a replay finds a completed debit but the browser never received that text, it reports the existing debit without charging again; results are not stored. A stale lock clears after 90 seconds.

There is no daily attempt cap or shared cap. An earlier opt-in mode (`CREDITS_HARDENED_EXECUTION`) had them, but its counters could only be written with a service account key, which the Google Cloud organization policy does not allow, so it was removed. Use the provider's own monthly budget and usage alerts. Refused and failed runs never debit a balance.

For the API smoke test, start a loopback Firestore emulator and run:

    FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-uau node --test tests/credit-charge-rest.test.cjs

It uses the real handler, Firestore writes and rules, with a test identity verifier and provider. It cannot reach the provider or production Firestore.

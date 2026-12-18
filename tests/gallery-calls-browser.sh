#!/usr/bin/env bash
# Local-only. Requires installed dependencies, firebase-tools + Java and Playwright Chromium.
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)" ; srv=""
trap '[[ -z "$srv" ]] || kill "$srv" 2>/dev/null || true; rm -rf "$tmp"' EXIT
mkdir "$tmp/site"
# No user environment files, Firebase credentials, or existing app builds are copied.
git -C "$repo" archive HEAD | tar -x -C "$tmp/site"
ln -s "$repo/node_modules" "$tmp/site/node_modules"
cp "$repo/firestore.rules" "$tmp/firestore.rules"
cat > "$tmp/firebase.json" <<'JSON'
{"firestore":{"rules":"firestore.rules"},"emulators":{"auth":{"host":"127.0.0.1","port":9197},"firestore":{"host":"127.0.0.1","port":8097},"ui":{"enabled":false}}}
JSON
cat >> "$tmp/site/app/firebase-client.ts" <<'TS'

import {connectAuthEmulator} from "firebase/auth";
import {connectFirestoreEmulator} from "firebase/firestore";
if(typeof window!=="undefined" && auth && db && !(globalThis as any).__galleryCallEmu){
  (globalThis as any).__galleryCallEmu=true;
  connectAuthEmulator(auth,"http://127.0.0.1:9197",{disableWarnings:true});
  connectFirestoreEmulator(db,"127.0.0.1",8097);
}
TS
export NEXT_PUBLIC_FIREBASE_API_KEY=fake NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-uau-call.test NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-uau-call NEXT_PUBLIC_FIREBASE_APP_ID=demo-uau-call NEXT_TELEMETRY_DISABLED=1
cd "$tmp/site"
node_modules/.bin/next dev -H 127.0.0.1 -p 4098 > "$tmp/next.log" 2>&1 & srv=$!
for _ in {1..100}; do curl -sf http://127.0.0.1:4098/open-calls >/dev/null && break; sleep 1; done
kill -0 "$srv" # Abort if another app was already using the port.
cd "$repo"; firebase --config "$tmp/firebase.json" --project demo-uau-call emulators:exec --only auth,firestore 'node tests/gallery-calls.browser.cjs'

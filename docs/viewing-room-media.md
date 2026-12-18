# Viewing-room privacy and rollout

The existing visitor URL and the Firestore document ID do not change. When a room is closed, the visitor page requires a fresh server snapshot and does not render cached room contents. Editors can save an existing closed room without altering the link state. The explicit first share creates the room under the already deployed Firestore rules; the owner can choose to keep a draft only in the current browser tab before creating a link. The draft is not a durable cross-device save and contains no image bytes. Reopening an existing room restores its original URL; anyone holding that URL can revisit.

## Private images (optional server configuration)

Without the settings below, the editor denies uploading room-only images. Artists can still use images already displayed on their own published artist page. Existing room images are not moved, republished, deleted, or made private. The editor labels legacy public images, and replacing one with a private upload does not delete or revoke its old public address.

To enable private uploads later, provision a separate Cloudflare R2 bucket (no public domain or r2.dev) and a bucket-limited read/write R2 credential. In the Netlify runtime, set these **server-only** secrets:
- existing `CLOUDFLARE_ACCOUNT_ID`
- `R2_VIEWING_PRIVATE_BUCKET`, distinct from `R2_BUCKET_NAME`
- `R2_VIEWING_ACCESS_KEY_ID`, distinct from the public upload credential, and `R2_VIEWING_SECRET_ACCESS_KEY`
- `R2_VIEWING_ENCRYPTION_KEY`, a unique 32-byte Base64 secret (e.g., local `openssl rand -base64 32`)

Back up the encryption secret securely. Replacing or losing it makes existing encrypted uploads unreadable; use a migration and test before rotating it. Never put a real secret in source, chat or screenshots. This branch creates neither the bucket nor the secrets. No Firestore rules deployment or data migration is needed.

Only the authenticated owner of an artist profile can upload. The room API accepts bounded JPEG, PNG and WebP uploads (3 MB under the hosting request limit), encrypts images with AES-256-GCM prior to storage, and returns only an object reference. Guest downloads use a same-origin no-store endpoint and respect current Firestore room access; editor previews also require authentication and matching ownership. Active links are bearer links, not named invitations. No feature revokes an image already downloaded, captured or served to a client; an in-flight image request authorized before closure can still complete. Unattached private uploads may remain encrypted in storage; review ownership/ref counts before building any deletion or sweeping process. Do not add automatic expiry of all encrypted objects.

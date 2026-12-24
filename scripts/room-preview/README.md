# Room pictures for "공간에 걸어 보기"

The rooms in `public/assets/rooms/*.webp` are AI photographs (Nano Banana 3, 2K), made
square to the wall with an empty wall, so the site can hang any work at its true size.
The prompts are in the U.A.U mock-up scene guide (Claude Doc). Every prompt asks for:

- a straight-on view, lens square to the wall, no tilt or keystone;
- an empty wall: no art, frames, lamps, outlets or cast shadows;
- one piece of furniture of known size for scale;
- soft, even light and no people, text or logos.

## Adding or replacing a room

1. Make the picture at 3:2 (or crop a 16:9 picture to 3:2 around its centre) and save it
   as 1800×1200 WebP in `public/assets/rooms/<id>.webp`.
2. On a 1000 px wide copy, read three lines: the wall's base (where it meets the floor),
   the ceiling or beam, and the top of the furniture under the wall.
3. Choose one centimetre in pixels (`ppc`) from the ceiling height and the furniture.
   Then `width = 1000 / ppc` (keep `height = width / 1.5`), `floor = (667 - base) / ppc`,
   `ceiling = (base - ceilingLine) / ppc`, and a spot's `top = (base - furnitureTop) / ppc`.
4. Add the room to `app/room-preview/rooms.ts` (`paid: true` for member rooms) and run
   `node --test tests/room-preview.test.cjs`.
5. Hang a work whose size you know and check it against the furniture by eye.

| id | picture | free / member |
|---|---|---|
| living, bedroom, study, office, gallery, concrete | AI, 2026-12 | free |
| hanok, hall | AI, 2026-12 | member |

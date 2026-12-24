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
4. Add the room to `app/room-preview/rooms.ts` with its `kind` and `style` (the filters in
   the dialog; both lists are in the same file), `paid: true` for member rooms, and run
   `node --test tests/room-preview.test.cjs`.
5. Hang a work whose size you know and check it against the furniture by eye.

| id | picture | free / member |
|---|---|---|
| apartment, entry | AI, 2026-12 (stage 1) | free |
| living, bedroom, study, office, gallery, concrete | AI, 2026-12 | member |
| hanok, hall | AI, 2026-12 | member |
| darkwall, dining, kitchen, kids, studio, cafe, hotel, shop, lobby, warehouse, season | AI, 2026-12 (stage 1) | member |
| closeup, shelf, nightstand | AI, 2026-12 (stage 1), cropped to 60% around the furniture | member |

| v-concrete, v-linen, v-gallery | AI, 2026-12, close wall 4:5 | free |

Five rooms are free (apartment, entry, v-concrete, v-linen, v-gallery). New rooms go in as member
rooms, and the member count in `app/membership-plan.ts` has to match (the tests check it).
| v-terracotta, v-slats, v-hanok, v-oak, v-sage, v-charcoal, v-blush, v-headboard, v-zellige, v-studio, v-kids, v-travertine, v-window | AI, 2026-12, close wall 4:5 | member |
| v-blossom, v-tulip (spring), v-palm, v-pool (summer), v-maple, v-persimmon (autumn), v-christmas, v-candle (winter) | AI, 2026-12-24, seasonal close wall 4:5, kind `season` | member |

## Close walls (`v-*`)

Upright 4:5 photographs at 1600×2000, the camera close to the wall, with furniture only at an
edge and the wall's own material and light. Rooms whose base or ceiling is out of the picture
have a negative `floor` (the picture starts above the floor) and `ceiling` at the picture's top.

- `<id>-light.webp` (`light: true`) is the wall's light: its brightness, blurred past the wall's
  texture and divided by the brightest part of the hanging area. The site multiplies it over
  the work only, so leaf shadows, window light and a spotlight's fall-off pass over the work.
  Blur more on walls with a pattern (slats, tiles, panels, concrete), so the pattern stays off
  the work. Made with `scripts/room-preview/light.py <scene> <out> <blur> <strength>`; cut-outs with `front.py`.
- `<id>-front.webp` (`front: true`) is a cut-out of what stands in front of the wall (leaves),
  drawn over the work. Only where a spot reaches behind it.

The close-up rooms are crops, so their `ceiling` is the top of the picture, not a real
ceiling, and they take only works up to about 55 to 70 cm high.

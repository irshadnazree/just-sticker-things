# Sticker planner

Plan where your stickers go on a laptop lid before sticking them. Terms are in [GLOSSARY.md](../../GLOSSARY.md).

## References

- Behaviour and engine: <https://claude.ai/artifact/BiWwpnPGVotDToj4hYBcS5>, version `1798092995-c70a` (`index.html`, `view3d.js`; read them with the artifact tools). Its built-in stickers and lid photo are not used.
- Layout: `just-image-things` (`ConvertPage.tsx`, `SettingsDock.tsx`, `SiteHeader.tsx`, `index.css`).
- Look: `just-things-ui` with the `avocado` palette, not the reference's colours or fonts.

## Product decisions

- Local first: photos and cutouts are only stored in the browser. No accounts, no sync. The one exception to staying on the device is the phone link, which passes encrypted photos from a phone to an open tab and keeps nothing.
- Stickers come from the person's camera (through the phone's own camera or file picker), an upload, or a phone linked to the desktop tab by QR code. None are bundled.
- One photo may hold several stickers; each becomes its own cutout.
- Real size: mark two points on a ruler in the photo and type the distance, or type a sticker's width. Height follows the cutout's shape.
- Cleanup is automatic, followed by a review step with erase and restore brushes. A sticker's own white border is kept.
- One lid: 14-inch MacBook Pro, Space Black, 31.26 × 22.12 cm.
- One layout and its cutouts save automatically in the browser.
- Everything in the reference is in scope, with the 3D view last. Its built-in character groups become groups the person names. Its hand-marked lettering areas are dropped.

## To confirm

These were not discussed. Change any before approving.

1. At most 32 stickers on the lid (the reference engine tracks one bit per sticker). The tray has no limit.
2. **Take off** returns a sticker to the tray. Deleting it from the tray removes it for good, after a confirmation.
3. The app draws the lid and shows Apple's logo where it really is.
4. Original photos are dropped after review; only cutouts are stored.
5. On desktop, stickers are uploaded from the left card and the empty lid shows from the start. On phones, the work area offers the upload until there are stickers; after that, **Add stickers** sits on the tray. Files can be dropped anywhere.

## Screen

| Area | Desktop | Phone (≤720px) |
| --- | --- | --- |
| Settings: device, upload, arranging, in that order | Left card, 360px | Right-hand sheet, without upload |
| Auto-arrange and status | Bottom of the card | Bar stuck to the bottom |
| Undo, redo and every view control (flat or 3D, look from, lid, rotate, zoom, fit) | Bar above the lid | Same, on two rows in 3D |
| Lid | Top of the work area | Same order, scrolling |
| Selected sticker controls | Below the lid | Below the lid |
| Tray | Bottom of the work area | Below the controls |

## Model

```text
Sticker    id, name, widthCm, heightCm, cutout (PNG blob), groupId?
Placement  stickerId, xCm, yCm (centre), angle (degrees), pinned
Layout     placements (bottom first), emptySpots, groups, arrange settings
Lid        widthCm, heightCm, cornerRadius, logo rectangle
```

Rules every slice keeps:

- A sticker is on the lid at most once.
- A pinned sticker is never moved by arranging.
- Arranging leaves no sticker showing less than the chosen minimum; what does not fit goes to the tray.
- Stored data carries a schema version.

## Architecture

- `src/engine/arrange/`: grid rasterising, scoring and annealing, ported from the reference into typed modules, run in a worker, with an injected random source.
- `src/engine/cutout/`: decode (including HEIC, as `image-things` does with `libheif-js`), background removal, splitting, scaling, run in a worker.
- `src/features/planner/`, `src/features/add-stickers/`, `src/features/view-3d/`: UI. Features do not import each other.
- `src/shared/lib/`: model, storage (IndexedDB), history. State in `zustand`.

## Slices

| # | Slice | Depends on | Mode |
| --- | --- | --- | --- |
| 0 | Cutout test on real photos | 5 to 10 photos from you | direct |
| 1 | Add cut-out stickers and place them by hand | none | direct |
| 2 | Clean up a photo into a sticker | 0, 1 | direct |
| 3 | Several stickers per photo, ruler sizing | 2 | direct |
| 4 | Auto-arrange | 1 | direct |
| 5 | Pin, empty spots, groups | 4 | direct |
| 6 | Stick order and save as picture | 1 | direct |
| 7 | 3D view | 1 | direct |

Slices 0 and 1 can run at the same time.

### 0. Cutout test (throwaway)

- **Scope:** compare colour-based removal with model-based removal (IS-Net first, plus smaller candidates) on your photos. Write the choice to `docs/adr/0001-cutout-method.md`.
- **Non-goals:** no app UI, nothing merged except the ADR. Photos are not committed.
- **Verify:** side-by-side results including white-bordered and holographic stickers; time and memory on desktop and your phone; download size; each model's licence read at its source. If the model exceeds 25 MiB, record how it is served (split static files or R2).

### 1. Place stickers by hand

- **Scope:** `image-things` layout; upload transparent PNGs and type a width; tray; lid at true size; drag, rotate, layer, take off, delete; zoom; keyboard controls; undo and redo; autosave. Add `vitest` and put `test` in `check`.
- **Touches:** `main.tsx`, `index.css`, `shared/lib`, `shared/components`, `features/planner`.
- **Non-goals:** background removal, arranging.
- **Verify:** unit tests for geometry, history and storage round trip. Reload restores the layout. Full storage shows an error without losing the current layout.

### 2. Clean up a photo

- **Scope:** take or upload a photo (including HEIC), remove the background with the method from slice 0, review with erase and restore, set width, add to tray. Download progress and retry for a model.
- **Non-goals:** splitting, ruler.
- **Verify:** unit tests for decode routing and trimming; a real photo goes through the real worker in a headless browser; offline works after the first model download; no request carries image data.

### 3. Several stickers and ruler sizing

- **Scope:** split one photo into separate cutouts, discard or merge wrong splits; two-point ruler sizing applied to all of them.
- **Non-goals:** correcting a photo taken at an angle.
- **Verify:** unit tests for splitting (touching, tiny specks, holes) and scale maths.

### 4. Auto-arrange

- **Scope:** arrange button with live progress; minimum showing, tilt, how many to use, keep the logo clear; hand moves that would bury a sticker are adjusted or returned; re-arrange what is on; take all off.
- **Non-goals:** pins, empty spots, groups.
- **Verify:** seeded unit tests for every model rule, with 1, 32 and oversized stickers; the page stays responsive while arranging.

### 5. Pin, empty spots, groups

- **Scope:** pin on drop and unpin all; draw, move and resize empty spots; make and name groups, keep them together.
- **Verify:** seeded tests that pins do not move and spots stay clear, including pins that leave no room.

### 6. Stick order and picture

- **Scope:** numbered stick order; save the layout as a PNG.
- **Verify:** order matches layering; the saved PNG is inspected.

### 7. 3D view

- **Scope:** open and close the lid, orbit, preset views, `three` loaded only when the view opens.
- **Verify:** headless render and a real phone; keyboard orbit; a clear message when WebGL is unavailable; initial bundle size unchanged apart from the toggle.

## Checks

- Per slice: typecheck, lint and tests for touched files, then screenshots at 1280px and 390px, light and dark, with a full lid and tray, long names and very wide and very tall stickers.
- Before a PR: `bun run check` and `bun run build`.
- The repo has no remote yet. Until it does, a slice lands as commits on a branch.

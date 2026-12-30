# just-sticker-things

Plan where stickers go on a laptop lid before sticking them. Local first. Scope and slices are in `docs/plans/sticker-planner.md`; terms are in `GLOSSARY.md`.

## Architecture

- `src/features/<feature>/`: feature UI, store and logic.
- `src/engine/`: isolated domain or worker code, when needed.
- `src/shared/components/` and `src/shared/lib/`: cross-feature primitives and helpers.

Dependencies go one way: `features` may import `engine` and `shared`, `engine` may import `shared`, and `shared` imports neither. Features do not import each other; `src/app.tsx` joins them through props.

## Decisions

- UI comes from `@irshadnazree/just-things-ui`; app CSS only arranges the page. The palette is `avocado` (green).
- Installing the kit needs `NODE_AUTH_TOKEN` with `read:packages`.
- `404.html` and `index.html` share `src/main.tsx`, which picks the view from the path.
- Stickers and the layout live in IndexedDB, read and checked in `src/shared/lib/schema.ts`. Data from a newer `SCHEMA_VERSION` opens as an error and is never written over.
- `three` is only imported from `src/features/view-3d/scene.ts` and what it imports, and that file is loaded with `import()`. Keep it out of the main bundle.
- The logo on the lid is a plain marker, not Apple's artwork.
- Unit tests run in Vitest without a browser (`bun run test`). Canvas and pointer behaviour is checked in a real browser.

## Deploy

Cloudflare static-assets Worker, deployed with `cf`. Served at `sticker.ruxera.com`.

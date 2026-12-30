# just-sticker-things

Plan where stickers go on a laptop lid before sticking them. Local first. Scope and slices are in `docs/plans/sticker-planner.md`; terms are in `GLOSSARY.md`.

## Architecture

- `src/features/<feature>/`: feature UI, store and logic.
- `src/engine/`: isolated domain or worker code, when needed.
- `src/shared/components/` and `src/shared/lib/`: cross-feature primitives and helpers.

Dependencies go one way: `features` may import `engine` and `shared`, `engine` may import `shared`, and `shared` imports neither. Features do not import each other.

## Decisions

- UI comes from `@irshadnazree/just-things-ui`; app CSS only arranges the page. The palette is `avocado` (green).
- Installing the kit needs `NODE_AUTH_TOKEN` with `read:packages`.
- `404.html` and `index.html` share `src/main.tsx`, which picks the view from the path.

## Deploy

Cloudflare static-assets Worker, deployed with `cf`. Served at `sticker.ruxera.com`.

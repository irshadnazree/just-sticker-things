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
- `404.html`, `index.html` and `send.html` share `src/main.tsx`, which picks the view from the path.
- Stickers and the layout live in IndexedDB, read and checked in `src/shared/lib/schema.ts`. Data from a newer `SCHEMA_VERSION` opens as an error and is never written over.
- In the app, `three` is only imported from `src/features/view-3d/scene.ts` and what it imports, and that file is loaded with `import()`. Keep it out of the main bundle.
- The 3D laptop is a `.glb` file in the R2 bucket `just-sticker-things-models`. `worker/index.ts` serves it at `/models/`, and the dev server reads the same bucket, so `bun run dev` needs a `cf` login.
- `tools/laptop-model/` makes that file and isn't shipped. After changing it: open `/tools/laptop-model/index.html` on the dev server to download the `.glb`, run `gzip -9n` on it, upload it with `cf r2 objects put <name>.glb.gz --bucket-name just-sticker-things-models --file <file>`, then set `MODEL_URL` in `src/features/view-3d/laptop.ts`. The name holds a hash because browsers keep the file for a year; leave old files for the version that is live.
- The lid shows Apple's logo, drawn by `fillLogo` in `src/shared/lib/paint-lid.ts`.
- A phone sends photos to an open planner tab through the `PhoneLink` Durable Object (`worker/phone-link.ts`), at `/link/<id>`. The tab listens on a WebSocket. The phone uses one POST per photo, because iOS can suspend the page while the camera is open.
- Photos are encrypted on the phone. The key is only in the link's `#` fragment, so never send it to the Worker or log it. The relay stores nothing: with no tab listening, sending fails and the phone offers a retry.
- The link ID is a hash of a receiver secret that stays in the tab. `worker/relay.ts` checks it before a computer may listen, so someone with the link can only send. Never put the secret in the link.
- `worker/relay.ts` reads uploads itself, because a Durable Object is charged for the time it waits.
- To protect the free plan's daily limits, `/link/` allows about 30 photos and 20 connections a minute per visitor (`PHOTO_LIMIT`, `CONNECT_LIMIT`). Over the photo limit, the phone waits and sends again by itself.
- `src/shared/lib/phone-relay.ts` is shared with the Worker, so keep browser-only code out of it.
- Trying the phone link on a real phone needs a deployed HTTPS address, because browsers only allow encryption there or on `localhost`.
- Unit tests run in Vitest without a browser (`bun run test`). Canvas and pointer behaviour is checked in a real browser.

## Deploy

Cloudflare Worker with static assets, deployed with `cf`. Served at `sticker.ruxera.com`.

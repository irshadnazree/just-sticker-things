# Phone link security audit

Scope: the relay (`worker/`, `src/shared/lib/phone-relay.ts`), both ends of the phone link (`src/features/phone-link/`) and where its photos land (`src/features/add-stickers/`). Includes the uncommitted rate limit. Read-only, tested against a local dev server only. Quota figures are worked out from Cloudflare's documented free-plan limits, not load-tested.

Line numbers and the verdict describe the code before the fixes. The Status column is current.

**Verdict:** the encryption is sound, and nobody without the link can read or add photos. Two problems remain: a link holder can take over as the receiver, and one person can use up the free plan's daily limits despite the rate limit.

"Confirmed" means shown by a local test or directly by the code and Cloudflare's docs. "Plausible" means not tested.

## Findings

| # | Severity | Problem | Where | Evidence | Smallest fix | Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | P1 | Anyone with the link can open it as the receiver. The real tab is replaced without a message, the other person gets and can decrypt later photos, and the phone still says "On your computer". The dialog only warns that they can send. | `worker/phone-link.ts:45`, `src/features/phone-link/listen.ts:55`, `src/features/phone-link/phone-link-receiver.tsx:72` | Confirmed: a second client replaced the first, got the photo frame, and the sender got 204 | Keep a receiver secret in the tab only, make the link ID from its SHA-256, and have the relay check it on connect. Say so when a tab is replaced. | Fixed: only the tab that made the link can listen |
| 2 | P1 | Requests over the rate limit still count towards the account's 100,000 Worker requests a day. `/models/` has no limit. Running out also stops the account's other free-plan Workers until 00:00 UTC. | `worker/index.ts:28` | Confirmed from code and docs | Cloudflare WAF rate limiting rule covering `/link/` and `/models/`, in front of the Worker | Open |
| 3 | P1 | One open WebSocket can send unlimited messages, and every 20 count as a Durable Object request. | `worker/phone-link.ts:30` | Confirmed: 50,000 junk messages in under 2 s, socket stayed open | Close the socket when a message isn't a delivery ID being waited for | Fixed. A flood of exactly `ping` is still answered; Cloudflare does not say whether that counts |
| 4 | P1 | Unanswered photos (30 s) and slow uploads (no deadline) keep objects running, which uses up the daily running time. About an hour from one address. | `worker/phone-link.ts:12`, `:62` | Holding confirmed: 30.2 s, and a slow upload open after 40 s. Slow uploads in production are plausible. | Shorter answer wait, a stalled-upload timeout, one delivery at a time per link, a lower limit for new connections | Mostly fixed: uploads are read in the Worker, one delivery at a time, 20 s wait, lower limits. One address can still use up the daily running time, but by estimate it takes hours |
| 5 | P2 | The size limit trusts `content-length`. Without it, the whole body is read into memory before it is refused. | `worker/index.ts:15`, `worker/phone-link.ts:62` | Confirmed: 60 MiB read before the 413. Running out of memory is plausible. | Count bytes while reading and stop at the limit | Fixed |
| 6 | P2 | The rate limit counts full IPv6 addresses, so one home connection has unlimited addresses. People sharing a mobile carrier's IPv4 address share one allowance. | `worker/index.ts:29` | Confirmed from code and docs | Count IPv6 by /64, and add a limit per address and link for photos | Partly fixed: IPv6 is counted by /64. A shared IPv4 address still shares one allowance |
| 7 | P3 | Other websites can make their visitors' browsers connect to the relay, spreading quota use over many addresses. Gives no access to a real link. | `worker/index.ts:13` | Confirmed | Refuse a foreign `Origin` | Open |
| 8 | P3 | No content security policy, and other sites can frame the app. | no `_headers` file | Confirmed | Add `_headers` with a CSP and `frame-ancestors 'none'` | Open |
| 9 | P3 | A link holder can overload the tab: every photo is decoded at once, with no cap and no check on declared dimensions. | `src/app.tsx:31`, `src/features/add-stickers/read-cutout.ts:17` | Plausible | Queue phone photos and cap waiting drafts | Open |
| 10 | P3 | The phone says "On your computer" before the photo is decoded, so it can still be refused there. | `src/features/phone-link/listen.ts:28` | Confirmed | Answer after the photo is read | Open |
| 11 | P3 | Replacing a tab during a delivery makes the phone wait 30 s before it fails. | `worker/phone-link.ts:36` | Confirmed: 30.2 s | Fail waiting deliveries when a tab is replaced | Fixed |
| 12 | P3 | Restoring a closed tab may restore its link, though the dialog says closing the tab ends it. | `src/features/phone-link/store.ts:8` | Plausible | Store an expiry time with the link | Open |

Finding 1 was reported as P2. It is P1 here because it is the only one that exposes photos.

## Sound

- Keys, IVs and link IDs are random. Every photo gets a new IV. IDs can't be guessed.
- Changed, cut short or wrong-key photos are refused.
- The key never reaches the Worker. There are no third-party scripts or fonts, and `/send` sends no referrer.
- Photo names are escaped, so they can't inject HTML or scripts.
- Replaying an encrypted photo only adds a duplicate, and only the relay or a receiver could do it. Not worth fixing.

## Not checked

- Production behaviour: slow uploads, memory limits, message throughput and how exact the rate limit is.
- Dashboard settings: whether the zone's free WAF rule is unused, and whether requests it blocks are free.
- Real phones, and decoding of oversized images in a browser.

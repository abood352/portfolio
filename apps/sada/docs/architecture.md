# Sada — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| App | React 19 + TypeScript + Vite, hash routing, served at `/projects/sada/` | Static hosting; every event, seat map and ticket is a shareable URL |
| Shared core | `@pf/core`: service layer with `VITE_USE_MOCK`, query cache (stale-while-revalidate, polling, invalidation), i18n, theme, lazy pages, mock server | Same plumbing as the other projects |
| Venue geometry | `src/api/venues.ts` builds the four venues (stadium, theatre, arena, open-air) procedurally and deterministically: sections, row definitions, SVG paths, gates, wheelchair spaces. Imported by the UI **and** the mock server, and served as `GET /venues/:id` | The map the fan sees and the inventory the server checks can never disagree about what seat `orc.F-14` is |
| Seat map | **Two levels**: `VenueOverview` (one SVG, sections coloured by price class and free share) and `SectionView` (one SVG with a `<rect>` per seat). `PanZoom` adds pinch, wheel and button zoom | 6,000-seat venues stay light: seats are only expanded when a section is opened, and sections have no per-seat DOM until then |
| Event delegation | One click/key handler on the section's `<g>` reads the seat index from `data-i`; 600 seats cost 600 elements and no per-seat listeners | Fast on mid-range phones |
| Keyboard and screen readers | The seat grid is `role="grid"` with a roving tabindex (arrows move, Space/Enter select, Esc goes back); seat state is never colour alone (outline / hatch / cross / check, wheelchair glyph, companion mark). `ListPicker` is a parallel, list-based way to pick the same seats by section, row and number, each button labelled with row, number, state and price | The map is not the only way in |
| Best available | `BestPanel` calls `POST /events/:id/best` (count, price class, accessible, family group) and drops the result into the tray; the rules (`src/api/seats.ts`) live in the shared code | One tap for "2 together" |
| Live seat updates | The section's seat status string is polled (`GET /events/:id/seats`, every 5 s) and availability counts every 10–15 s; seats that changed since the last poll pulse, and refs the server just refused are drawn sold immediately | Shows a sale happening without a WebSocket; production should push (see below) |
| Hold countdown | `HoldTimer` (a ring and `mm:ss` from the hold's epoch-ms `expiresAt`); it tells screen readers only at 1 minute and 10 seconds and fires `onExpire` once. The booking draft (`sada-checkout`: event, group, seats, hold id, promo) persists in localStorage, and a stale hold id is simply answered with `410 HOLD_EXPIRED` | Urgency without a spammy live region; a reload does not lose the basket |
| Pricing preview | `src/api/pricing.ts` (5% fee, 15% VAT on the fee, `SADA10` / `FAN25`, 6-seat cap, 8-minute hold, 48 h refund cut-off) shared by the checkout and the mock; the checkout still shows the server's `POST /quote` | The preview and the server's answer cannot disagree |
| Rotating QR | `src/api/qr.ts`: payload `SD1.<ticketId>.<30 s window>.<sig>`, current + previous window accepted, a decorative QR-look matrix drawn from the payload; a transfer issues a new ticket code so the old QR stops verifying | A screenshot goes stale; the sender's QR dies when the ticket moves |
| Virtual queue | `/events/:slug/queue`: join, a position and ETA polled every 3 s, then a 10-minute window to start a hold; hot events refuse holds without it (only `POST /holds` checks it) | Shows the on-sale spike the way a real one is handled |
| Transfers and refunds | Send a ticket to a phone number, accept/decline/cancel, refund until 48 h before the start (service fee non-refundable; a cancelled event refunds the full total at any time); refunds are all-or-nothing and buyer-only | The full ticket lifecycle, not just buying |
| Organizer dashboard and gate scanner | Role `organizer`: a table of events with sold / revenue and totals, per-event stats (14-day sales, by price class, section sell-through), a live seat map with checked-in seats, pause/resume sales, and a **gate scanner simulator** that scans real tickets of the event (valid, used, wrong gate, wrong event, expired QR, refunded, invalid) with a check-in count per gate. Per-event figures export to CSV or copy as a WhatsApp summary | One app, two products; the scan precedence is the real logic |
| Guest list | `/organizer/guests`: paste names, check in, search, undo a delete, export CSV. Kept in localStorage (`sada-guests`); it makes no API call | A door list for people who have no ticket in the system |
| Files and clipboard | `src/lib/files.ts` builds CSV (UTF-8 with BOM, formula characters neutralised) and `.ics` downloads (sale date, ticket) and copies text; the copied ticket details leave out the QR and code | Useful without a server, a wallet pass or a messaging integration |
| Roles | Header and navigation switch by role; a fan on an organizer screen is offered a switch of account; the footer links to the organizer sign-in | |
| Daily demo refresh | The mock database stores `seededOn`; opening the app on a new day rebuilds the events, demo accounts and their orders relative to today (visitor-created data is kept, see `refreshDemo()`) | There is always an event tonight and a ticket for it |
| Inventory | Sold seats are **one hex bitset per section** in localStorage (`src/api/bits.ts`); a seat is never stored as `held`, it is derived from non-lapsed holds on every read. Ticket status is stored as `valid` / `used` / `refunded` only (a pending transfer keeps the ticket `valid`); `recordSale` refuses a seat that is already sold. Finished events answer `409 EVENT_PAST` to best available, holds, orders and queue join; limits are 6 per order and 12 per user per event (`POST /holds`) | 6,000 seats are about 1.5 KB; the seed stays a few tens of KB |
| Type | Noto Kufi Arabic 800 for headings and IBM Plex Sans Arabic 400/600/700 for text, Arabic + Latin subsets only, served as files; the Arabic display and body weights are preloaded | Two families is the whole font budget: a Kufi for headings, one readable family for everything else |
| Perf | Route chunks per page, a prerendered first screen (`src/entry-server.tsx` + `scripts/prerender.mjs`), the first screen's fonts preloaded and its stylesheets inlined or linked in the head. In the production build the app script is listed in `<meta name="sada-entry">` (written by `vite.config.ts`) and `public/theme.js` starts it after the first contentful paint (3 s fallback; at once on other routes and in English) | The prerendered screen paints without competing with the JavaScript; keeps layout shift low |
| i18n | `src/i18n/ar.ts` and `en.ts`, Arabic (RTL) first, light/dark theme; instants always shown in `Asia/Riyadh` | Saudi fans expect Arabic by default |
| Reviewer tools | `DevPanel` (mock mode only): slow the network down or make calls fail to see skeleton, error and retry states | Every state can be shown on purpose |

All of it is a **demo**: the events are fictional, payments and refunds are simulated, no SMS is sent (the one-time code is shown on screen), the virtual queue is a timer, and the QR signature is a small deterministic hash.

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 + Redis + BullMQ**, containerised.

Why for ticketing:

- **Inventory is a contention problem.** An on-sale is thousands of people wanting the same few hundred seats in the same second.
  The partial unique index `UNIQUE (event_id, seat_id) WHERE state IN ('held','sold')` makes a double sale impossible at the
  database level, and `FOR UPDATE SKIP LOCKED` keeps the herd from queueing on one row (see `database-schema.md`).
- **Seat holds with a TTL.** Redis holds the hot copy of the seat map and the 8-minute hold timers (keys with TTL, one bitmap
  per section/event for fast `f h s` strings); PostgreSQL stays the source of truth and the expiry job releases claims.
- **Queues and time-based jobs** (BullMQ, schedule in `Asia/Riyadh`):
  - **hold expiry** sweeper (every few seconds) and queue admission (admit N fans per second, give each a 10-minute window);
  - **order fulfilment**: after the payment webhook, issue tickets, QR secrets, wallet passes, the SMS/WhatsApp confirmation and the ZATCA e-invoice;
  - **reminders** the day before and on the day; **refund** processing and settlement/payout to organizers.
- **Live seat updates**: WebSocket or Server-Sent Events fan out `seat.changed` (event, section, indexes, new state) from Redis pub/sub, replacing the
  5-second poll; a client that misses events re-fetches `GET /events/:id/seats` (the status string is the recovery snapshot).
- One language end to end: `src/api/types.ts` becomes the shared DTO package and `src/api/seats.ts`, `pricing.ts`, `qr.ts` and `venues.ts` the server's rules modules.

| Concern | Production choice |
| --- | --- |
| Auth | Phone OTP via **Unifonic / Taqnyat** (Saudi sender ID); JWT access + rotating refresh token; organizer staff get roles (owner, finance, gate staff) and 2FA |
| Named tickets and identity | **Nafath** (national identity) or **Fan ID** (for football) to bind a ticket to a person where the organizer or the league requires it; the demo collects only the last 4 digits of the national ID per ticket. Store the outcome and a salted hash, not the ID |
| On-sale spike | A **CDN edge queue / waiting room** (Cloudflare Waiting Room, Queue-it or a similar edge product) in front of hot on-sales so the origin only sees admitted fans; the in-app virtual queue (Redis sorted set, randomised admission, signed admission token) sits behind it. Holds on hot events require the admission token |
| Anti-bot | Per-IP / per-phone / per-device **rate limits**, a bot-score challenge at queue join and at hold creation, one active hold per fan per event, a 6-ticket cap per order and per identity per event, OTP before the queue |
| Payments | **Moyasar**, **HyperPay** or **Checkout.com** (mada, Visa, Mastercard, **Apple Pay**) with hosted fields so the backend never sees a PAN; 3-D Secure; webhooks idempotent on `provider_ref`; the order is created only after a successful charge and the hold is extended while the 3-D Secure page is open |
| E-invoicing | **ZATCA Fatoora**: tickets are VAT-inclusive (15%), the service fee carries VAT on top; Sada issues e-invoices (B2C simplified, QR + signed XML) for its fee and the organizer's tickets when it sells on their behalf; credit notes for refunds |
| Tickets and wallet | **Apple Wallet / Google Wallet** passes carrying the same signed, **rotating barcode** (the pass is updated or uses a dynamic barcode field); named tickets show the holder; passes are voided on refund or transfer |
| Fraud and resale | Transfers by phone only to a verified account, one hop per ticket by default, price-capped or face-value resale on an official marketplace (the model for a "no scalping" policy), refund/transfer velocity limits, device and card scoring, chargeback handling; every state change in `audit_log` |
| Gate scanning | A scanner app (handheld or phone) with **offline mode**: before doors, it downloads the event's ticket list (ids, status, gate) and the **public verification key**; QR payloads are signed (Ed25519 or HMAC with a per-event key), so it verifies the signature and the 30-second window locally, marks tickets used on the device, and syncs scans when online; conflicts (a ticket scanned at two gates while offline) resolve by earliest `scanned_at` and are flagged |
| Regulation and content | Event permits and age rules (`ageRule`) from the General Entertainment Authority are organizer data; refund terms follow the consumer rules and the cancelled-event policy (automatic full refund including the fee) |
| Data protection | **PDPL**: ticket and identity data hosted in a Saudi region, explicit consent per purpose (marketing, identity check), minimal retention (purge holders' names and IDs after the event window), encryption at rest (KMS), PII masking in logs, an **audit log** of every identity read and money change |
| Notifications | SMS (Unifonic / Taqnyat), WhatsApp Business, **FCM / APNs** push; templates in Arabic and English |
| Observability | OpenTelemetry → Grafana; Sentry on web + API; seat-claim conflict rate, queue depth, hold-to-order conversion and scan latency dashboards; daily reconciliation of the payments ledger against provider reports |

## System diagram

```mermaid
flowchart LR
  subgraph Clients
    F["Fan web/app\n(this frontend)"]
    O["Organizer dashboard\n(role organizer)"]
    S["Gate scanner app\n(offline mode)"]
  end
  F --> EDGE["CDN edge\nwaiting room · WAF"]
  EDGE -- "REST /api/v1" --> API["NestJS API"]
  O & S -- "REST /api/v1" --> API
  API --> PG[("PostgreSQL\nevents · event_seats · orders\ntickets · scans · ledger")]
  API --> RD[("Redis\nholds TTL · queue · seat bitmaps\nrate limits · pub/sub")]
  RD --> WK["BullMQ workers\nhold expiry · admission · fulfilment · payouts"]
  RD -. "seat.changed" .-> RT["WebSocket / SSE gateway"]
  RT -.-> F
  API <--> ID["Nafath / Fan ID\nidentity"]
  API <--> PAY["Moyasar / HyperPay / Apple Pay"]
  PAY -- webhooks --> API
  WK --> MSG["Unifonic / Taqnyat SMS\nWhatsApp · FCM"]
  WK --> WAL["Apple / Google Wallet\npass service"]
  API --> ZATCA["ZATCA Fatoora"]
  API --> AUD[("Audit log\nPDPL")]
  API --> FR["Fraud scoring\nresale controls"]
  S <-. "signed ticket list\nsync scans" .-> API
```

## On-sale spike (queue, hold, pay)

```mermaid
sequenceDiagram
  participant F as Fan
  participant E as CDN edge queue
  participant A as API
  participant R as Redis
  participant DB as PostgreSQL
  participant P as Payments
  F->>E: open the event at on-sale time
  E-->>F: waiting room (position, ETA)
  E->>A: admitted fans only (signed token)
  F->>A: POST /events/:id/queue/join
  A->>R: ZADD queue (randomised admission)
  A-->>F: QueueState (waiting)
  loop every 3 s (or pushed)
    F->>A: GET /events/:id/queue/me
    A-->>F: position, ETA
  end
  R-->>A: admit next N (workers)
  A-->>F: ready, readyUntil = now + 10 min
  F->>A: POST /holds (seats)
  A->>DB: INSERT event_seats ... ON CONFLICT DO NOTHING (one transaction)
  alt a seat was claimed first
    A-->>F: 409 SEAT_TAKEN { taken }
    F->>A: POST /events/:id/best (next best seats)
  else all claimed
    A->>R: hold TTL 8 min, publish seat.changed
    A-->>F: Hold (expiresAt, warnings)
  end
  F->>A: POST /quote then POST /orders (+ Idempotency-Key)
  A->>P: charge (3-D Secure / Apple Pay)
  alt declined
    P-->>A: declined
    A-->>F: payment error (hold stays until expiry)  (production only: the mock never declines)
  else charged
    P-->>A: ok
    A->>DB: held -> sold, order, tickets, QR secrets, ledger (one transaction)
    A->>R: hold consumed, publish seat.changed
    A-->>F: Order with tickets
  end
```

## Gate scan

```mermaid
sequenceDiagram
  participant S as Scanner app
  participant A as API
  participant DB as PostgreSQL
  Note over S,A: before doors: download the event's ticket list and verification key
  S->>S: read the QR (SD1.id.window.sig)
  alt online
    S->>A: POST /org/scan { eventId, gate, payload }
    A->>A: verify signature, current or previous 30 s window
    A->>DB: lock the ticket row, check event, status, gate
    alt first valid scan
      A->>DB: ticket used, scans row
      A-->>S: valid (holder, seat, section)
    else any other outcome
      A->>DB: scans row only
      A-->>S: invalid / expired_qr / wrong_event / refunded / already_used / wrong_gate
    end
  else offline
    S->>S: verify signature + window locally, mark used on the device
    S-->>S: show result
    S->>A: sync scans when back online (earliest scan wins)
  end
```

Result precedence, as in the mock: `invalid` → `wrong_event` → `refunded` → `already_used` → `expired_qr` → `wrong_gate` → `valid` (an expired QR is never accepted as valid, but a refunded or used ticket is reported as such first).

## Moving from mock to real

1. Build the API to `docs/api-contract.md`; seed venues from `src/api/venues.ts` (materialise `sections`, `seat_rows` and `seats`) and events from `src/mock/seed.ts`.
2. Keep `src/api/seats.ts`, `pricing.ts`, `qr.ts` and `catalog.ts` as the single rules modules on the server (or port them verbatim); replace the demo constants
   (fee, VAT handling, promo codes, refund cut-off) with the organizer's real terms and a `promo_codes` table.
3. Set `VITE_USE_MOCK=false`, `VITE_API_URL`, and add the API and payment provider origins to the CSP.
4. Replace the mock OTP (`1234`) with a real SMS provider and drop `devCode` from the response.
5. Make seat claims atomic: `event_seats` with the partial unique index, a Redis hold TTL, the expiry job; map the unique violation to `409 SEAT_TAKEN`. Add `Idempotency-Key` to `POST /orders`.
6. Replace the polling (`/seats` every 5 s) with WebSocket/SSE `seat.changed`, keeping the status string as the snapshot for reconnects.
7. Put a CDN waiting room in front of hot on-sales and move the virtual queue to Redis with a signed admission token; the mock's fixed drain rate (400 per minute) and
   the check that only `POST /holds` enforces the queue must also cover best available and orders.
8. Replace the fake payment with a provider integration (hosted fields, 3-D Secure, webhooks); the mock never declines, so add the decline and timeout paths (and extend the hold during 3-D Secure).
9. Replace the QR hash with a real signature (per-ticket HMAC or per-event Ed25519), store `qr_secrets`, and build the offline-capable scanner app; keep the 30-second window and the current + previous rule.
10. Add what the mock leaves out: Nafath / Fan ID for named tickets, ZATCA e-invoices and credit notes, wallet passes, resale controls, partial refunds and event-cancellation refunds,
    organizer payouts, an audit log, and an organizer event editor (the mock only pauses/resumes sales).
11. Drop the daily re-seed (`seededOn`) and the `DevPanel`; keep a staging environment with the demo accounts instead.

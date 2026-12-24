# Sada — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it
(`src/mock/server.ts`). Switch the frontend to the real API with:

```bash
# apps/sada/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.sada.example/api/v1
```

Endpoint paths live only in `src/api/services.ts`; wire types in `src/api/types.ts`; the shared rules in
`src/api/venues.ts` (venue geometry, seat refs), `src/api/seats.ts` (best available, orphan seats, wheelchair
companions), `src/api/pricing.ts` (fee, VAT, promo codes, limits), `src/api/qr.ts` (rotating QR), `src/api/catalog.ts`
(price classes, order lines) and `src/api/bits.ts` (sold-seat bitsets), all shared by the UI and the mock server.

> **Everything below is a DEMO model.** The events, venues, fees and promo codes are fictional, payments and refunds
> move no money, no SMS is sent, the virtual queue is simulated, and the QR signature is a small deterministic hash,
> not a cryptographic one (see `architecture.md` for what production needs).

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8. |
| Money | SAR, JSON numbers with at most **2 decimals** (`437.5`). The mock computes with `round2`; the database stores integer halalas (see `database-schema.md`). **Ticket prices include VAT (15%)**; the service fee has VAT added on top (see Pricing). |
| Instants | Event instants (`startsAt`, `doorsAt`, `onSaleAt`) are ISO-8601 with the Riyadh offset, `2026-11-18T21:30:00+03:00`. Server-created timestamps (`createdAt`, `usedAt`, `refund.at`, `refundUntil`, scan `at`) are ISO-8601 UTC (`…Z`). The UI always displays `Asia/Riyadh` (UTC+3, no DST). Dates in filters and `byDay` are local Riyadh `YYYY-MM-DD`. |
| Epoch milliseconds | Hold `createdAt` / `expiresAt`, queue `readyUntil` and the QR `expiresAt` are **epoch ms** so the client can count down without parsing. |
| Localised text | `L = { ar, en }` |
| Auth | `Authorization: Bearer <JWT>` with claims `sub`, `role` (`fan` \| `organizer`), `name`, `exp`. An organizer user has an `organizerId` and only ever sees that company's events. |
| Seat ref | `<sectionId>.<row>-<n>`, e.g. `orc.F-14` (section `orc`, row `F`, seat 14). Rows are letters `A`…, seats are numbered from 1; `F-14` alone is only unique inside its section. Parsed by `^([a-z0-9]+)\.([A-Z]+)-(\d{1,3})$`. |
| Seat status string | One character per seat in the section's seat order (row by row, left to right): `f` free · `h` held by someone else · `s` sold · `m` held by me. The organizer seat map adds `u` (sold and checked in). Standing zones have an empty string. |
| Pagination | `page`, `limit` (max 100) → `{ items, page, limit, total, pages }`; `page` is clamped into range. Only `GET /events` is paginated (default 12 per page). |
| Errors | `{ "error": { "code", "message", "details"? } }`. `details` maps a field to a code (`REQUIRED`, `INVALID`, `COUNT`, `NAME_REQUIRED`, `ID_REQUIRED`, `MIXED`, `DUPLICATE`, `UNKNOWN`, `WRONG_CATEGORY`, `SELF`, …) or carries data (`taken`, `seat`, `max`, `count`, `status`); the UI translates codes. `401` clears the session, `403` = wrong role. Someone else's hold, order, ticket or organizer event answers `404` (not `403`), so ids cannot be probed. |
| Public routes | `POST /auth/otp`, `POST /auth/verify`, `GET /venues/:id`, `GET /events`, `GET /events/featured`, `GET /events/:id`, `GET /events/:id/availability`, `GET /events/:id/seats` need no token (`/seats` shows `m` for your own hold when a token is sent). Everything else needs a token; roles are listed per endpoint. |

### Error codes

| HTTP | `code` | When |
| --- | --- | --- |
| 401 | `UNAUTHENTICATED` | No/invalid token, or the user no longer exists |
| 401 | `OTP_INVALID` | Wrong one-time code (`details: { code: INVALID }`) |
| 403 | `FORBIDDEN` | Wrong role (e.g. a fan on an organizer route). Another organizer's event is `404 EVENT_NOT_FOUND`, a foreign hold `404 HOLD_NOT_FOUND` |
| 403 | `QUEUE_REQUIRED` | Hold on a `hot` event without a `ready` queue entry |
| 404 | `ROUTE_NOT_FOUND` | Unknown path |
| 404 | `OTP_NOT_FOUND` | Unknown `requestId` |
| 404 | `EVENT_NOT_FOUND` | Unknown event id/slug; on `/org/...` routes also an event of another organizer company |
| 404 | `HOLD_NOT_FOUND` | A hold id that belongs to another fan |
| 404 | `VENUE_NOT_FOUND` | Unknown venue id |
| 404 | `SECTION_NOT_FOUND` | Unknown `section` for the event's venue |
| 404 | `ORDER_NOT_FOUND` | Unknown order id/code, or not yours |
| 404 | `TICKET_NOT_FOUND` | Unknown ticket id, or not yours |
| 404 | `TRANSFER_NOT_FOUND` | Unknown transfer, or you are not the right party (recipient for accept/decline, sender for cancel) |
| 404 | `NOT_IN_QUEUE` | `GET /events/:id/queue/me` before joining |
| 409 | `NOT_ON_SALE` | Best available, hold, order or queue join on an event whose effective status is not `on_sale` (`details: { status }` on holds) |
| 409 | `QUEUE_NOT_NEEDED` | Joining the queue of an event that is not `hot` |
| 409 | `NO_ADJACENT_SEATS` | Best available found no seats together / not enough standing places (`details: { count }`). With `accessible: true` it needs a wheelchair space plus a free adjacent companion seat (at least 2 seats); none free gives this error |
| 409 | `SEAT_TAKEN` | Some requested seats are sold or held by someone else (`details: { taken: "orc.F-14,orc.F-15" }`) |
| 409 | `ZONE_FULL` | Not enough free places in the standing zone (`details: { taken: <sectionId> }`) |
| 409 | `ALREADY_REFUNDED` | Refund of an order that is already refunded |
| 409 | `TICKET_TRANSFERRED` | Refund of an order one of whose tickets now belongs to someone else |
| 409 | `REFUND_CLOSED` | A ticket was already used, or the refund window (48 h before the start) has closed (never for a cancelled event) |
| 409 | `TICKET_NOT_VALID` | Transfer (create or accept) of a ticket that is `used` / `refunded`, or whose event has ended |
| 409 | `EVENT_PAST` | The event has ended (`startsAt + durationMin`): best available, hold, order and queue join, transfer of its ticket, organizer status change |
| 409 | `TRANSFER_PENDING` | The ticket already has a pending transfer |
| 409 | `TRANSFER_CLOSED` | Accept/decline/cancel of a transfer that is no longer `pending` |
| 409 | `EVENT_CANCELLED` | Scanning at a cancelled event |
| 409 | `INVALID_STATUS` | Pause/resume of an event whose stored status is not `on_sale` / `paused` (`details: { status }`) |
| 410 | `OTP_EXPIRED` | Code older than 5 minutes |
| 410 | `HOLD_EXPIRED` | Unknown or lapsed hold id (reads, quote, order and release all answer this); a hold of another fan is `404 HOLD_NOT_FOUND` |
| 422 | `VALIDATION` | Field errors in `details` |
| 422 | `MAX_SEATS` | More than the event's `maxPerOrder` (6) in one hold / best-available request (`details: { max }`); on `POST /holds` also more than 12 per user per event: tickets in non-refunded orders plus the new hold (`details: { max, limit: 12, owned }`, `owned` = tickets already bought) |
| 422 | `INVALID_SEAT` | Seat not in the event's venue, not on sale, or not a standing zone of the venue |
| 422 | `FAMILY_ONLY` | A family section for a non-family group (`details: { group: FAMILIES_REQUIRED, section }`) |
| 422 | `NEEDS_COMPANION` | A wheelchair space without a neighbouring companion seat in the same booking (`details: { seat }`) |
| 422 | `PROMO_INVALID` | Promo code unknown or not valid for this event (`details: { promo: UNKNOWN \| WRONG_CATEGORY }`) |
| 422 | `SELF_TRANSFER` | Transfer to your own phone number (`details: { phone: SELF }`) |
| 429 | `RATE_LIMITED` | 3 codes requested within a minute for one phone |
| 429 | `OTP_LOCKED` | 5 wrong tries |
| 503 | `SERVICE_UNAVAILABLE` | Simulated by the dev panel only (mock mode) |

The client also raises `NETWORK` (status 0) when the API is unreachable.

### Shared shapes

```ts
Role = 'fan' | 'organizer'
Category = 'concert' | 'football' | 'comedy' | 'theatre' | 'family' | 'esports' | 'festival' | 'heritage'
City = 'riyadh' | 'jeddah' | 'dammam' | 'alula'
EventStatus = 'on_sale' | 'sold_out' | 'coming_soon' | 'cancelled' | 'paused'
AgeRule = 'all' | '12+' | '18+'
Group = 'adults' | 'families'            // family sections are only sold to `families`
PayMethod = 'mada' | 'applepay' | 'visa'
SeatState = 'f' | 'h' | 's' | 'm'
TicketStatus = 'valid' | 'used' | 'refunded'
ScanResult = 'valid' | 'already_used' | 'wrong_gate' | 'wrong_event' | 'invalid' | 'expired_qr' | 'refunded'
VenueKind = 'stadium' | 'theatre' | 'arena' | 'open_air'
PriceTier = 1 | 2 | 3 | 4                 // 1 = best; tier ids on the wire are 't1'…'t4'

User = { id, name, phone /* +9665… */, role, organizerId: string|null, organizerName?: L, idLast4?, createdAt }
VenueRef = { id, name: L, city, kind }
EventSummary = {
  id, slug, title: L, category, city, venue: VenueRef,
  startsAt, doorsAt, durationMin, performers: L[], ageRule,
  status /* effective */, ended?: boolean /* startsAt + durationMin has passed */, onSaleAt, hot: boolean,
  palette: [a, b] /* per-event colours; the current poster art uses fixed colours instead */,
  minPrice /* cheapest ticket, SAR; 0 when nothing is priced */,
  freeShare /* 0..1, share of capacity still free */
}
Tier = { id: 't1'…, n: PriceTier, name: L, price /* VAT incl. */, sections: string[], capacity, free }
EventDetail = EventSummary & {
  description: L, languages: ('ar'|'en')[], maxPerOrder /* 6 */, serviceFeePct /* 5 */, vatPct /* 15 */,
  pricesIncludeVat: true, tiers: Tier[], refundCutoffHours /* 48 */, organizerName: L
}
Availability = {
  eventId, total: { capacity, free },
  sections: { id, capacity, free }[], tiers: { id, capacity, free }[],
  rows?: { label, seats, free }[]            // only with ?section=
}
SectionSeats = { eventId, sectionId, states: string }   // the seat status string; '' for standing zones

GaPick = { sectionId, qty }                    // standing places
HoldLine = { tierId, tierName: L, count, unit, amount }
HoldWarning = { code: 'ORPHAN_SEAT', seats: string[] }
Hold = {
  id, eventId, seats: string[], ga: GaPick|null, group,
  expiresAt /* epoch ms */, createdAt /* epoch ms */,
  lines: HoldLine[], subtotal, warnings: HoldWarning[]   // warnings only on the creating response
}
Quote = { holdId, promo: string|null, lines, subtotal, fee, feeVat, discount, total, vatIncluded, feePct, vatPct }
BestResult = { seats: string[], ga: GaPick|null, split: boolean, tierId, sectionId, price }

Holder = { name, idLast4 }                     // one per ticket
SeatInfo = { ref, sectionId, sectionName: L, row, n }
TransferView = { id, ticketId, status: 'pending'|'accepted'|'declined'|'cancelled', toName, toPhone, fromName, createdAt }
Ticket = {
  id, code /* SD-XXXXXXXX */, orderId, event: EventSummary, seat: SeatInfo|null /* null for standing */,
  sectionId, sectionName: L, tierId, gate, holderName, status: TicketStatus, usedAt?,
  price, transferredFrom?, transfer?: TransferView   // `transfer` = the pending outgoing transfer, if any
}
TicketWithQr = Ticket & { qr: { payload, windowSeconds: 30, secondsLeft, expiresAt /* epoch ms */ } }
Order = {
  id, code /* SO-<10400 + n> */, event: EventSummary, createdAt, status: 'paid'|'refunded', group, payment, promo: string|null,
  contactPhone, lines: HoldLine[], subtotal, fee, feeVat, discount, total, vatIncluded,
  tickets: Ticket[], refund: { amount, at, reason?: 'event_cancelled' }|null, refundable: boolean, refundUntil /* ISO */
}
IncomingTransfer = TransferView & { ticket: Ticket }

QueueState = { ticket, position, etaSeconds, status: 'waiting'|'ready'|'expired', readyUntil? /* epoch ms */ }

OrgEventRow = EventSummary & { capacity, sold, revenue }
OrgStats = {
  eventId, status, capacity, sold, held, revenue,
  bySection: { sectionId, capacity, sold }[],
  byDay: { date, sold }[],                     // last 14 days, oldest first; refunded orders are not counted
  byTier: { tierId, capacity, sold, revenue }[]
}
OrgSeatMap = { eventId, sections: Record<sectionId, string /* f h s u */>, ga: Record<sectionId, { capacity, sold, held }> }
ScanOutcome = { result: ScanResult, ticket?: { id, code, holderName, seat: string|null, sectionId, sectionName: L, gate, usedAt? } }
ScanLog = { id, eventId, gate, at, result, code?, holderName?, sectionId? }
Checkins = { eventId, total, sold, byGate: { gate, count }[], last: ScanLog[] }
DemoTickets = { tickets: DemoTicket[], other: DemoTicket|null }
DemoTicket = { id, code, eventId, status, gate, sectionId, seat: string|null }   // no holder names
```

`Venue` (from `GET /venues/:id`): `{ id, name: L, city, kind, address: L, viewBox: [1000, 700], focal, stage?, gates: string[],
sections: Section[], capacity }` with `Section = { id, name: L, kind: 'seats'|'ga', tier, priceTier, audience: 'families'|'any',
gate, rank, path /* SVG path in the overview */, label: {x, y}, view: {w, h}, rows: { label, seats, offset }[], capacity }`.
The seats of a section are generated from `rows`, so the response is small (section geometry only).

## Venues and events

Demo venues: `v1` Al-Ufuq Stadium (`stadium`, gates `1`–`4`, 12 stand/ring sections `n|e|s|w` × `l|m|u`, the west stand `w*` is
for families), `v2` Al-Waha Theatre (`theatre`, gates `A`–`C`, sections `orc orl orr mez bal`), `v3` Al-Rimal Arena
(`arena`, gates `1`–`4`, standing `floor` plus seated `n1`–`n4`, `s1`–`s4`, `w1`, `e1`), `v4` Al-Nakheel Grounds (`open_air`, gates `1`–`4`,
standing only: `vip`, `fan`, `ga1`, `fam` for families). A section is sold at its event only when its price class has a price.

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `GET /venues/:id` | public | The venue geometry (shared with the UI, which draws the seat map from it) |
| `GET /events` | public | Paginated, filterable list |
| `GET /events/featured` | public | Up to 5 on-sale upcoming events: hot ones first, then the soonest |
| `GET /events/:id` | public | One event by id **or slug** |
| `GET /events/:id/availability` | public | Free counts per section and price class |
| `GET /events/:id/seats?section=` | public | Seat status string of one section |

**`GET /events` query**

| Param | Type | Notes |
| --- | --- | --- |
| `city` | `City` | |
| `category` | `Category` | |
| `q` | string | Accent- and alef-insensitive tokens, all must match title, venue, city or performers (ar/en) |
| `date` | `today` \| `tomorrow` \| `week` \| `YYYY-MM-DD` | Riyadh calendar day of `startsAt`; `week` = today … +7 days |
| `priceMax` | number | `minPrice` must be > 0 and <= this |
| `status` | `EventStatus` | Effective status |
| `sort` | `recommended` (default) \| `date` \| `price` | Recommended = on sale, then paused / coming soon, then sold out, then cancelled; hot first; then date |
| `past` | `true` | `1` | Only events that have ended (`startsAt + durationMin`); any other value or none returns only upcoming events |
| `page`, `limit` | number | default 12, max 100 |

Response: `Page<EventSummary>`. Errors: none beyond the common ones.

**Effective status.** `coming_soon` becomes `on_sale` by itself at `onSaleAt`; an `on_sale` event reads `sold_out` once
every sellable seat/place is sold; `paused`, `cancelled` come from the stored status.

**`GET /events/:id`** → `EventDetail`. `404 EVENT_NOT_FOUND`.

**`GET /events/:id/availability`** → `Availability`. Optional `?section=<id>` adds `rows` (free count per row; counts only seats that are
free, `held` seats are not free). `404 EVENT_NOT_FOUND`, `404 SECTION_NOT_FOUND`. Free = capacity − sold − held (holds that have not lapsed).

**`GET /events/:id/seats?section=<id>`** → `SectionSeats`. `section` is required. `404 EVENT_NOT_FOUND`, `404 SECTION_NOT_FOUND`.
The string has `m` for seats held by the caller when a token is sent. The UI polls it for live seat updates.

## Identity (phone + one-time code)

| Method & path | Auth | Body | Response |
| --- | --- | --- | --- |
| `POST /auth/otp` | public | `{ phone }` | `{ requestId, expiresIn: 300, devCode?, isNew }` |
| `POST /auth/verify` | public | `{ requestId, code, name?, idLast4? }` | `{ token, user }` |
| `GET /auth/me` | any | none | `User` |
| `POST /auth/logout` | any | none | `null` |

- Phones are accepted as `05XXXXXXXX`, `+9665…`, `9665…` or `009665…` (spaces and dashes ignored) and stored as `+9665XXXXXXXX`.
- `devCode` (`1234`) is returned in mock mode only; a real backend never sends it.
- A code lives 5 minutes; 5 wrong tries lock it. Requesting a 4th code within a minute is rate limited.
- `name` is required for a new phone (`isNew: true`); `idLast4` (last 4 digits of the national ID, optional) must be 4 digits. New accounts are `fan`.
- Errors: `422 VALIDATION` (`phone: INVALID`, `name: REQUIRED`, `idLast4: INVALID`), `404 OTP_NOT_FOUND`, `410 OTP_EXPIRED`,
  `429 OTP_LOCKED`, `401 OTP_INVALID`, `429 RATE_LIMITED`, `401 UNAUTHENTICATED`.

## Best available

`POST /events/:id/best` — role `fan`.

| Field | Type | Notes |
| --- | --- | --- |
| `count` | integer >= 1, <= `maxPerOrder` | `422 VALIDATION { count: INVALID }`, `422 MAX_SEATS` |
| `tierId` | string, optional | Restrict to a price class (`t1`…); unknown → `422 VALIDATION { tierId: INVALID }` |
| `sectionId` | string, optional | Restrict to one section (within the tier filter); unknown → `422 VALIDATION { sectionId: INVALID }` |
| `group` | `adults` \| `families` | Anything else is treated as `adults` |
| `accessible` | boolean, optional | Hand out a wheelchair space together with a companion seat: the search is always for **at least 2 seats** (a `count` of 1 is raised to 2), one of them a wheelchair space and the rest adjacent. None free → `409 NO_ADJACENT_SEATS` (never a split) |

Response `BestResult`. Errors, in order: `404 EVENT_NOT_FOUND`, `409 EVENT_PAST`, `409 NOT_ON_SALE`, `422 VALIDATION` / `422 MAX_SEATS` (6 per request; the 12-per-event cap is **not** checked here, only `POST /holds` enforces it), `409 NO_ADJACENT_SEATS`. The queue is not checked.

How seats are chosen (`bestAvailable` in `src/api/seats.ts`): among the allowed seated sections, the best **contiguous run in one row**
by score = section price class first (`rank`, lower is better), then rows toward the front (20 per row), then distance from the
row's centre, plus a **40 point penalty per orphan seat** the pick would leave. Family groups prefer family sections (−500,000);
adult groups never get family sections. Your own current hold counts as free (a re-pick replaces it). Wheelchair spaces are only handed
out with `accessible: true`, and then the window (min 2 seats) must contain one. If no contiguous run exists anywhere (never for `accessible`
or a single seat), the **best split across two neighbouring rows** of one section is returned with `split: true` (the two runs must
overlap in columns). When the filtered sections include seated ones, only seats are picked; standing zones are
picked only when no seated section is in the filter: the lowest-rank zone with enough free places (families prefer the family zone), as `ga: { sectionId, qty }`.

## Holds

A hold is a temporary reservation of seats (or standing places) while the buyer pays.

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `POST /holds` | fan | Create (or replace) a hold |
| `GET /holds/:id` | fan | Read your hold |
| `DELETE /holds/:id` | fan | Release it (`null`) |

**`POST /holds` body**

| Field | Type | Notes |
| --- | --- | --- |
| `eventId` | string | `404 EVENT_NOT_FOUND` |
| `seats` | string[] | Seat refs; empty for a standing-zone hold |
| `ga` | `{ sectionId, qty }` \| null | A standing-zone pick. `seats` and `ga` together → `422 VALIDATION { seats: MIXED }` |
| `group` | `adults` \| `families` | Anything else is `adults` |

Response `Hold` (with `warnings`). Validation order: `404 EVENT_NOT_FOUND` → `409 EVENT_PAST` → `409 NOT_ON_SALE` → `403 QUEUE_REQUIRED` (hot events) → `422 VALIDATION`
(`seats: INVALID` non-strings, `MIXED`, `REQUIRED` for zero, `DUPLICATE`) → `422 MAX_SEATS` (6 per hold, then 12 per user per event) → `422 VALIDATION` (`DUPLICATE`) → family check (`422 FAMILY_ONLY`) →
`422 INVALID_SEAT` → `422 NEEDS_COMPANION` → `409 SEAT_TAKEN` / `409 ZONE_FULL`.

**Rules**

- **8 minutes** (`HOLD_MINUTES`): `expiresAt = now + 8 min` (epoch ms). Lapsed holds are ignored by every read and swept by every write, so a seat is free again the
  instant its hold lapses.
- **One hold per fan per event: a re-hold replaces the previous one.** The caller's own held seats count as free during the check.
- **At most 6 seats** per hold (`maxPerOrder`) and **at most 12 per user per event**: tickets in the user's non-refunded orders for the event plus the new hold (a re-hold replaces the old one, so the old hold does not count). Over it: `422 MAX_SEATS` with `details: { max: 12, limit: 12, owned }`, where `owned` is the number already bought. Only `POST /holds` enforces the 12 cap; best available does not.
- **Family sections** (`audience: families`, e.g. the stadium's west stand and the festival's family area) only sell to `group: families`.
- **Accessible companion rule.** A wheelchair space (the end seats of the flagged rows) must be booked together with a non-wheelchair
  neighbouring seat (`n ± 1`) in the same hold; otherwise `422 NEEDS_COMPANION`.
- **Orphan-seat warning.** If the selection would leave a single free seat between two unavailable seats in a row (row ends count as
  walls, and a seat that was already isolated is not blamed on you), the hold is still created and returns
  `warnings: [{ code: 'ORPHAN_SEAT', seats: [...] }]` so the UI can suggest a better pick.
- **Hot events** require a `ready` virtual-queue entry (see Virtual queue). Only `POST /holds` checks the queue gate (not best available, quote or orders); once the hold exists, the queue is no longer checked.
- **Finished events** (`startsAt + durationMin` passed) answer `409 EVENT_PAST` before anything else.
- A seat is never held twice: another fan's active hold on it gives `409 SEAT_TAKEN` (the mock decides this per request; a real
  backend must make it atomic, see `database-schema.md`).

`GET /holds/:id`: `410 HOLD_EXPIRED` (unknown or lapsed), `404 HOLD_NOT_FOUND` (another fan's hold). `DELETE`: same errors.

### Seat lifecycle

```mermaid
stateDiagram-v2
  [*] --> free
  free --> held: POST /holds (8 min TTL)
  held --> free: hold expires, DELETE /holds/:id, or a new hold replaces it
  held --> sold: POST /orders
  sold --> free: refund (POST /orders/:id/refund)
  sold --> sold: transfer (owner changes, seat stays sold)
  sold --> sold: scanned at the gate (ticket used)
```

The seat status string shows `m` instead of `h` to the fan who holds the seat. Only `sold` is stored (a bitset per section); `held` is never written: it is derived on every read from the holds that have not lapsed.

## Quote and orders

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `POST /quote` | fan | Price a hold with an optional promo code |
| `POST /orders` | fan | Pay the hold: creates the order and one named ticket per seat |
| `GET /orders` | fan | Your orders, newest first |
| `GET /orders/:id` | fan | One order, by id or by code (`SO-…`) |
| `POST /orders/:id/refund` | fan | Refund an order |

**Pricing** (`src/api/pricing.ts`)

- Ticket prices are **VAT-inclusive**; `vatIncluded` only reports how much of the (discounted) subtotal is VAT: `net × 15 / 115`.
- **Service fee = 5% of the ticket subtotal** (on the full subtotal, before any promo) and **15% VAT is added on top of the fee**:
  `fee = round2(subtotal × 5%)`, `feeVat = round2(fee × 15%)`, `total = round2(subtotal − discount) + fee + feeVat`.
- **Promo codes** (case-insensitive, trimmed): `SADA10` = 10% of the subtotal up to SAR 150, any event; `FAN25` = SAR 25 off per order, **football events only**.
  The discount never exceeds the subtotal. Unknown code → `PROMO_INVALID { promo: UNKNOWN }`; `FAN25` on another category → `PROMO_INVALID { promo: WRONG_CATEGORY }`.
- Lines are grouped by price class: `{ tierId, tierName, count, unit, amount }`.

**`POST /quote`** body `{ holdId, promo? }` → `Quote`. Errors: `410 HOLD_EXPIRED`, `404 HOLD_NOT_FOUND` (not your hold), `422 PROMO_INVALID`.

**`POST /orders`** body

| Field | Type | Notes |
| --- | --- | --- |
| `holdId` | string | Your live hold; `410 HOLD_EXPIRED` / `404 HOLD_NOT_FOUND` (not yours) |
| `holders` | `{ name, idLast4 }[]` | Exactly one per seat: `holders: COUNT`; `name` >= 2 chars (`NAME_REQUIRED`); `idLast4` = 4 digits (`ID_REQUIRED`) |
| `payment` | `mada` \| `applepay` \| `visa` | `payment: INVALID` otherwise. The mock never declines (payments always succeed) |
| `promo` | string, optional | `422 PROMO_INVALID` |
| `contactPhone` | Saudi mobile | `contactPhone: INVALID` |

Response `Order` (status `paid`, one ticket per seat, new unique code `SD-XXXXXXXX` each, order code `SO-<10400 + n>`). The hold is consumed.
Errors in order: hold errors → `422 VALIDATION` (field map above) → `409 EVENT_PAST` → `409 NOT_ON_SALE` → `422 PROMO_INVALID`. The sale is recorded by `recordSale` (`src/mock/seed.ts`), which asserts that none of the seats is already sold.

**Refund rules** (`POST /orders/:id/refund`, no body → `Order` with status `refunded`)

- **Normal events:** allowed until **48 hours before `startsAt`** (`refundCutoffHours`); `order.refundable` and `order.refundUntil` say so up front.
- **Normal events: tickets are returned in full (net of any promo) and the service fee and its VAT are not refundable**: `refund.amount = subtotal − discount`.
- **Cancelled event** (stored status `cancelled`): refundable **at any time** (the 48 h window does not apply, `order.refundable` is true), and the buyer gets the **full `total` including the service fee and its VAT**: `refund.amount = total`, `refund.reason = 'event_cancelled'`.
- Refunds are **all-or-nothing per order** (no partial refund of single tickets).
- All tickets become `refunded`, their seats are released (standing counts decremented) and any pending transfer is cancelled.
- Errors: `404 ORDER_NOT_FOUND`, `409 ALREADY_REFUNDED`, `409 TICKET_TRANSFERRED` (a ticket of the order now belongs to someone else), `409 REFUND_CLOSED`
  (a ticket was used, or past the cutoff of a non-cancelled event). Only the buyer can refund (not a ticket recipient); another fan's order is `404 ORDER_NOT_FOUND`.

### Hold to order

```mermaid
sequenceDiagram
  participant U as Fan
  participant A as API
  participant DB as Inventory
  U->>A: POST /events/:id/best (optional)
  A-->>U: seats
  U->>A: POST /holds { eventId, seats, group }
  A->>DB: check seats free, family, companion, max 6
  alt a seat was taken
    A-->>U: 409 SEAT_TAKEN { taken }
  else ok
    A->>DB: replace this fan's hold, TTL 8 min
    A-->>U: Hold { expiresAt, lines, warnings }
  end
  U->>A: POST /quote { holdId, promo }
  A-->>U: Quote (fee 5% + VAT 15% on the fee)
  U->>A: POST /orders { holdId, holders, payment, contactPhone }
  alt hold lapsed
    A-->>U: 410 HOLD_EXPIRED
  else ok
    A->>DB: seats sold, order + tickets, hold removed
    A-->>U: Order (tickets)
  end
```

## Tickets and QR

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `GET /tickets?status=` | fan | Tickets you own; `status=upcoming` (not refunded, event not ended) \| `past` (everything else), omit for all. Upcoming sorts by event start ascending, past descending |
| `GET /tickets/:id` | fan | One ticket with its current rotating QR; `404 TICKET_NOT_FOUND` if it is not yours |

**Rotating QR** (`src/api/qr.ts`): `payload = SD1.<ticketId>.<window>.<sig>`, where `window = floor(now / 30 s)` in base 36 and
`sig` is 6 hex characters of a hash of `ticketId | code | window` (the ticket's current `code`). The response carries
`{ payload, windowSeconds: 30, secondsLeft, expiresAt }`; the client re-fetches (or re-renders) at the rotation.
The scanner accepts the **current and the previous 30-second window** (so a scan just as the code rotates still passes); older windows are
`expired_qr`; a bad signature, another ticket, a window in the future, or the old code after a transfer is `invalid`.
The picture is a decorative QR-look matrix derived from the payload (`qrMatrix`), not a decodable QR.

### Ticket lifecycle

A ticket's stored `status` is `valid`, `used` or `refunded`. A transfer is a separate record: the ticket stays `valid` (and still scans) while a
transfer is pending, and its `transfer` field shows it.

```mermaid
stateDiagram-v2
  [*] --> valid: order paid
  valid --> used: scan result valid at the right gate
  valid --> refunded: order refund (48 h cut-off, any time if the event is cancelled)
  valid --> valid: transfer requested (stays valid and scannable, `transfer` shows the pending record)
  valid --> valid: decline / cancel / refund cancels the pending transfer
  valid --> valid: recipient accepts (new owner, new code, old QR now invalid)
  used --> [*]
  refunded --> [*]
```

There is no `pending` or `transferred` ticket status: only `valid`, `used` and `refunded` are stored, and a pending or accepted transfer is a `transfers[]` record next to a `valid` ticket.

## Transfers

| Method & path | Auth | Body | Response |
| --- | --- | --- | --- |
| `POST /tickets/:id/transfer` | fan (owner) | `{ phone, name }` | `TransferView` (`pending`) |
| `GET /transfers/incoming` | fan | none | `IncomingTransfer[]` — pending transfers addressed to your phone |
| `GET /transfers/outgoing` | fan | none | `TransferView[]` — your pending sent transfers |
| `POST /transfers/:id/accept` | fan (recipient) | none | `Ticket` |
| `POST /transfers/:id/decline` | fan (recipient) | none | `TransferView` (`declined`) |
| `POST /transfers/:id/cancel` | fan (sender) | none | `TransferView` (`cancelled`) |

- Create checks, in order: `404 TICKET_NOT_FOUND` (not yours) → `422 VALIDATION` (`phone: INVALID`, `name: REQUIRED` for < 2 chars) → `422 SELF_TRANSFER` →
  `409 TICKET_NOT_VALID` → `409 EVENT_PAST` → `409 TRANSFER_PENDING`. The recipient is addressed by phone; they do not need an account yet (the transfer waits for that phone).
- **Accept** moves ownership: `ownerId` and `holderName` change to the recipient (`holderName` = the `name` the sender typed, `idLast4` from the recipient's profile),
  `transferredFrom` is set to the sender's name and **a new ticket code is issued, so the sender's QR stops verifying**. Errors: `404 TRANSFER_NOT_FOUND`,
  `409 TRANSFER_CLOSED`, `409 TICKET_NOT_VALID`.
- A ticket that has been transferred away makes its order non-refundable (`409 TICKET_TRANSFERRED`); refunding an order first cancels pending transfers.

## Virtual queue

For `hot` events (the demo's `e2`, Nabd Al-Ufuq Winter Tour, on sale from 12 minutes ago). Holds on a hot event require a `ready` entry.

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `POST /events/:id/queue/join` | fan | Join (idempotent: returns your current entry unless it expired) → `QueueState` |
| `GET /events/:id/queue/me` | fan | Your position → `QueueState`; `404 NOT_IN_QUEUE` |

- Errors on join: `404 EVENT_NOT_FOUND`, `409 QUEUE_NOT_NEEDED`, `409 EVENT_PAST`, `409 NOT_ON_SALE`.
- Ticket numbers start at 18,400 and count up; the start position is `1800 + (ticket × 131) mod 900` (1,800–2,699 people ahead). The mock queue drains at
  **400 positions per minute**; `etaSeconds = ceil(position / 400 × 60)`.
- At position 0 the status is `ready` with `readyUntil` (epoch ms): a **10-minute window** to create a hold. After that the status is `expired`; joining again starts a new entry.
- A real queue is server-side with randomised admission (see `architecture.md`); this one is a deterministic simulation. The queue is checked
  only by `POST /holds`, not by best available or by orders.

## Organizer

All routes need role `organizer`. An event of another organizer company answers `404 EVENT_NOT_FOUND`, exactly like an unknown id (it is never `403`); a fan token gets `403 FORBIDDEN`.

| Method & path | Purpose |
| --- | --- |
| `GET /org/events` | Your company's events by start time → `OrgEventRow[]` |
| `GET /org/events/:id/stats` | → `OrgStats` |
| `POST /org/events/:id/status` | Body `{ status: 'paused' \| 'on_sale' }` → `EventSummary` |
| `GET /org/events/:id/seatmap` | → `OrgSeatMap` (live: free / held / sold / checked in) |
| `POST /org/scan` | Gate scanner → `ScanOutcome` |
| `GET /org/events/:id/demo-tickets` | Simulator helper, your own events only (another company's event is `404 EVENT_NOT_FOUND`): up to 60 real tickets of the event plus one valid ticket of another of your events → `DemoTickets`. Each `DemoTicket` has `code`, `seat`, `gate`, `status` (and `id`, `eventId`, `sectionId`), no holder names |
| `GET /org/events/:id/checkins` | → `Checkins` |

- **Stats.** `revenue` = sold × the section's ticket price (VAT included, before promos and fees). `held` counts active holds. `byDay` is the last 14 Riyadh days
  (oldest first): a deterministic pre-sale baseline plus real orders by day; **refunded orders are excluded**. `byTier` has the price class's capacity, sold and revenue.
- **Status.** `422 VALIDATION { status: INVALID }`, `409 EVENT_PAST`, `409 INVALID_STATUS` (stored status other than `on_sale` / `paused`). A paused event answers `409 NOT_ON_SALE` to holds.
- **Seat map.** Per seated section the seat status string with `f h s` and `u` for a sold seat whose ticket was scanned; the organizer's own view never shows `m`.
  Standing zones have an empty string and appear in `ga`.
- **Checkins.** `byGate` = the demo's earlier check-ins (a baseline; it and the seeded scan log count only once the event's `doorsAt` has passed) + valid scans of this event per gate (every gate of the venue is listed); `total` sums them, `sold` is tickets sold,
  `last` the 20 latest scans, newest first.

### Gate scan

`POST /org/scan` body `{ eventId, gate, payload?, code? }`: scan the QR `payload`, or type the ticket `code` (`SD-XXXXXXXX`, trimmed and upper-cased; the code path skips the rotation check).
Errors: `422 VALIDATION` (`gate: INVALID` for a gate that is not in the venue, `payload: REQUIRED` when neither is sent), `409 EVENT_CANCELLED`, plus the organizer errors above.
Every scan answers **200** with a `result`; every result is logged (the last 400 scans are kept), only `valid` changes the ticket (`used`, `usedAt`).

Result precedence (first match wins):

1. `invalid` — payload unparseable, ticket id unknown, bad signature or old code (after a transfer) or a future window; or an unknown `code`
2. `wrong_event` — the ticket belongs to a different event
3. `refunded` — the ticket was refunded
4. `already_used` — the ticket was scanned before
5. `expired_qr` — genuine payload older than the previous window (QR path only). It comes **after** refunded and already used, so an expired QR is never accepted as valid and a screenshot of a refunded or used ticket reads `refunded` / `already_used`
6. `wrong_gate` — the ticket's section is entered through another gate
7. `valid` — admitted

`ScanOutcome.ticket` (holder, seat, section, gate, `usedAt`) is included whenever the ticket belongs to this event.

## Demo accounts and data

- Fan **ريان الشهراني** `0553817246`, organizer **شركة موجة للفعاليات** (Mawja Events) `0504726183`; code `1234`. Two more fans (`0556203974`, `0539148260`) are seeded as senders.
- 15 events across the 4 venues (one past, one cancelled, one sold out, one coming soon, one hot), pre-sold 35–85% (the fixed seats of the demo accounts' orders are excluded from the pre-sold seats, so they never collide); promo codes `SADA10` and `FAN25`.
- Tonight's concert also has one already-used and one refunded ticket held by the other seeded fans, so each of those scanner results has a real ticket. Seeded order numbers skip ahead, so they are not consecutive.
- **Daily refresh** (`refreshDemo()` in `src/mock/server.ts`): when the Riyadh day changes the mock re-seeds the events, the demo accounts and their orders relative to the new
  day (so there is always an event tonight and a ticket for it) and **keeps** visitor-created accounts, their orders and tickets, pending transfers and their still-valid holds and queue entries.

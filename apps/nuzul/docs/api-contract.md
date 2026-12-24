# Nuzul — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it
(`src/mock/server.ts`). Payments, the SMS code and the door code are simulated there. Switch the frontend to the real API with:

```bash
# apps/nuzul/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.nuzul.example/api/v1
```

Endpoint paths live only in `src/api/services.ts`; wire types in `src/api/types.ts`; the stay maths
(weekend nights, peak dates, VAT, refunds) in `src/api/stay.ts`, shared by the UI preview and the server.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8. Timestamps ISO-8601 UTC. **Stay dates are local Saudi dates `YYYY-MM-DD`**; a night is named by the date it starts on, so a stay is `[checkIn, checkOut)`. |
| Money | Whole SAR. Nightly prices exclude VAT; quotes show VAT 15% on nights + cleaning. The refundable deposit is never part of the total. |
| Localised text | `L = { ar, en }` |
| Auth | `Authorization: Bearer <JWT>` with claims `sub`, `role` (`guest` \| `host`), `name`, `exp`. A host account owns one or more units. |
| Pagination | `page`, `limit` → `{ items, page, limit, total, pages }` |
| Errors | `{ "error": { "code", "message", "details"? } }`. `details` maps a field to a code (`REQUIRED`, `RANGE`, `INVALID`, `MIN_NIGHTS`, `BELOW_WEEKDAY`, `TOO_SHORT`, `PAST`, `phone`); the UI translates codes. `401` clears the session, `403` = wrong role. |

### Shared shapes

```ts
Category = 'chalet' | 'resthouse' | 'camp' | 'farm' | 'apartment'
Audience = 'families' | 'singles' | 'any'
Policy = 'flexible' | 'moderate' | 'strict'
Amenity = 'privatePool' | 'heatedPool' | 'kidsPool' | 'football' | 'volleyball' | 'trampoline' | 'bbq' | 'firepit'
        | 'outdoorMajlis' | 'indoorMajlis' | 'womenSection' | 'kitchen' | 'wifi' | 'screen' | 'parking' | 'view'
UnitSummary = { id, slug, title: L, category, city, cityName: L, area: L, rating, reviews, guests, bedrooms,
  pool: 'private'|'shared'|null, audience, instantBook, fromPrice /* cheapest night in 30 days */, weekday, weekend,
  stayTotal: number|null /* nights + cleaning for the queried dates, before VAT */, palette: [a, b],
  badges: ('superhost'|'new'|'deal')[], favorite }
Unit = UnitSummary & { description: L, beds, baths, amenities: Amenity[],
  rules: { checkIn: 'HH:MM', checkOut: 'HH:MM', minNights, events, pets }, cleaningFee, deposit, policy,
  host: { id, name, superhost, responseMins, joined }, ratingBreakdown: { cleanliness, accuracy, location, value }, licence }
CalendarDay = { date, price, available, reason?: 'booked'|'blocked'|'past', weekend, custom?, bookingId? /* host only */ }
Quote = { unitId, checkIn, checkOut, guests, nights: { date, price, weekend }[], subtotal, discount /* 10% for 7+ nights */,
  coupon: { code, amount } | null, cleaning, vat, total, deposit, instalment /* ceil(total / 4) */ }
Booking = { id, code /* NZ-52010 */, unit: { id, slug, title, category, cityName, area, palette, checkInTime, checkOutTime, policy, hostName },
  guest: { id, name, phone }, checkIn, checkOut, guests, quote: Quote, payment: 'mada'|'applepay'|'tabby', note,
  status: 'pending'|'confirmed'|'declined'|'cancelled'|'completed', accessCode: string|null, accessFrom /* checkIn 12:00 */,
  refund: number|null, review: { rating, text, at } | null, createdAt,
  external? /* entered by the host */, paid? /* deposit (عربون) already received */ }
```

### Pricing rules (`src/api/stay.ts`)

- Weekend nights are **Thursday and Friday**; they use the `weekend` rate.
- Peak dates (National Day, Founding Day, Eid windows) use `weekend × 1.2`.
- A host's per-date price (`custom`) overrides both.
- `discount` = 10% of the nights for stays of 7+ nights; coupons are applied after it.
- `vat` = 15% of (nights − discount − coupon + cleaning). `total` = that base + VAT.

## Identity (phone + one-time code)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `POST /auth/otp` | `{ phone }` Saudi mobile (`05…`, `+9665…`) | `{ requestId, expiresIn: 300, isNew, devCode? /* mock only */ }` | 422 `{phone: INVALID}` · 429 `RATE_LIMITED` (3 per minute) |
| `POST /auth/verify` | `{ requestId, code, name? }` (`name` required for new accounts) | `{ token, user }` | 401 `OTP_INVALID` · 410 `OTP_EXPIRED` · 429 `OTP_LOCKED` (5 tries) · 404 `OTP_NOT_FOUND` |
| `GET /auth/me` | — | `User` | 401 |
| `POST /auth/logout` | — | `null` | |

## Discovery (public)

| Method & path | Query | Response |
| --- | --- | --- |
| `GET /destinations` | — | `{ id, name: L, blurb: L, count }[]` |
| `GET /units` | `city, category (csv), checkIn, checkOut, guests, pool=private, audience, amenities (csv), maxPrice, instant=true, sort, page, limit (12)` | `Page<UnitSummary>` |
| `GET /units/:id` | — (`:id` may be the slug) | `Unit` · 404 `UNIT_NOT_FOUND` |
| `GET /units/:id/calendar` | `from, to` (≤ 92 days) | `CalendarDay[]` |
| `GET /units/:id/reviews` | `page` (4 per page) | `Page<Review>` — `{ id, name, rating, text: L, at, stay: L }` |
| `POST /quote` | `{ unitId, checkIn, checkOut, guests, coupon? }` | `Quote` · 409 `DATES_TAKEN` · 422 `{checkOut: MIN_NIGHTS}` · 422 `{guests: RANGE}` · 422 `COUPON_INVALID` |

- With dates, `/units` returns only places free for **every** night and meeting their minimum stay, and
  fills `stayTotal`; `maxPrice` then compares `stayTotal` divided by the number of nights.
- `sort`: `recommended` (rating weighted by review count) · `price_asc` · `price_desc` (by `stayTotal`,
  else `fromPrice`) · `rating` (pulled toward 4.5 when there are few reviews).
- A review may be stars only (empty `text`); a place without reviews has `rating: 0`.
- `audience=families` hides groups-only places; `audience=singles` hides families-only places.

## Account

| Method & path | Response |
| --- | --- |
| `GET /me/favorites` | `UnitSummary[]` |
| `PUT /me/favorites/:id` / `DELETE /me/favorites/:id` | `string[]` (ids) |

## Bookings (guest)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `POST /bookings` | `{ unitId, checkIn, checkOut, guests, payment, coupon?, note? (≤300) }` | `Booking` — `confirmed` (instant book, with access code) or `pending` | 409 `DATES_TAKEN` · 403 `OWN_UNIT` · 422 `VALIDATION` · 422 `COUPON_INVALID` |
| `GET /bookings` | — | `Booking[]` by check-in |
| `GET /bookings/:id` | — | `Booking` · 404 |
| `GET /bookings/:id/refund` | — | `{ amount, total, policy }` — what cancelling now returns | 409 `NOT_CANCELLABLE` |
| `POST /bookings/:id/cancel` | — | `Booking` (`cancelled`, `refund`) | 409 `NOT_CANCELLABLE` · 409 `STAY_STARTED` |
| `POST /bookings/:id/review` | `{ rating 1–5, text ≥ 10 chars }` | `Booking` (with `review`); updates the unit's rating | 409 `NOT_COMPLETED` · 409 `ALREADY_REVIEWED` · 422 |

- `accessCode` is `null` until 12:00 on the check-in day (`accessFrom`), then visible to the guest.
- Confirmed stays become `completed` once `checkOut` has passed.
- Refunds: a pending request is always fully refunded. Otherwise, by policy, counted to 16:00 on the check-in day:
  `flexible` 100% ≥ 24 h, else 0 · `moderate` 100% ≥ 5 days, else 50% · `strict` 50% ≥ 7 days, else 0 —
  of the nights; cleaning (+ its VAT) is always returned before arrival.

### Booking lifecycle

```mermaid
stateDiagram-v2
  [*] --> confirmed: instant book + payment
  [*] --> pending: request + payment authorised
  pending --> confirmed: host accepts (access code issued, payment captured)
  pending --> declined: host declines (released)
  pending --> cancelled: guest withdraws (released)
  confirmed --> cancelled: guest cancels (refund by policy)
  confirmed --> completed: check-out date passes
  completed --> completed: guest reviews once
```

## Host (role `host`)

| Method & path | Body / query | Response | Errors |
| --- | --- | --- | --- |
| `GET /host/stats` | — | `{ revenueMonth, revenuePrev, occupancy /* 0..1, next 30 days */, nightsBooked, pending, rating, upcoming: Booking[6], monthly: { month: 'YYYY-MM', revenue }[6] }` | 403 |
| `GET /host/units` | — | `(UnitSummary & { cleaningFee, occupancy30 })[]` | |
| `PATCH /host/units/:id` | `{ weekday?, weekend?, cleaningFee?, instantBook? }` | `UnitSummary` | 422 `{weekday|weekend|cleaningFee: RANGE}` · 422 `{weekend: BELOW_WEEKDAY}` · 404 |
| `GET /host/calendar/:unitId` | `from, to` | `{ days: CalendarDay[] /* with bookingId */, bookings: { id, code, guest, checkIn, checkOut, status, total }[] }` | |
| `POST /host/calendar/:unitId` | `{ dates: string[] (1–92), action: 'block'|'unblock'|'price'|'reset', price? (100–50,000) }` | `CalendarDay[]` for the edited span | 409 `HAS_BOOKINGS` (block) · 422 `{dates: PAST}` |
| `GET /host/bookings` | `status=pending|upcoming|completed|cancelled` (includes declined; omit for all), `page` (10) | `Page<Booking>` | |
| `POST /host/external` | `{ unitId, checkIn, checkOut, name, phone? (05…), total /* VAT included */, paid }` | `Booking` (`confirmed`, `external`, no access code) | 409 `DATES_TAKEN` · 422 `{name: REQUIRED, phone, total|paid: RANGE}` · 404 `UNIT_NOT_FOUND` |
| `DELETE /host/external/:id` | — | the removed `Booking` | 404 `BOOKING_NOT_FOUND` |
| `PUT /host/external/:id` | the removed `Booking` (undo) | `Booking` | 409 `DATES_TAKEN` · 404 `UNIT_NOT_FOUND` |
| `POST /host/bookings/:id/:action` | `accept` · `decline` | `Booking` | 409 `INVALID_TRANSITION` |

Revenue counts confirmed and completed bookings by check-in month, excluding VAT. The CSV export on the
bookings page is built in the browser from `GET /host/bookings`. The dashboard shows the hours left of a
request's 24; the mock does not expire requests.

## Realtime

Not required: trips poll every 15–20 s and the host's requests and stats every 15 s. Production can push
`booking.updated` over server-sent events and keep polling as the fallback.

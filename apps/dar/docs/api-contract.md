# Dar — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it
(`src/mock/server.ts`). Identity sign-in and licence checks are simulated there. Switch the frontend to the real API with:

```bash
# apps/dar/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.dar.example/api/v1
```

Endpoint paths live only in `src/api/services.ts`; wire types in `src/api/types.ts`.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8, ISO-8601 UTC timestamps. Viewing dates are `YYYY-MM-DD` + `HH:MM` in Riyadh time (UTC+3). Money: whole SAR. Rent prices are **per year**. |
| Localised text | `L = { ar, en }` |
| Auth | `Authorization: Bearer <JWT>` with claims `sub`, `role` (`seeker` \| `agent`), `name`, `exp`. Agent accounts belong to one brokerage (agency). |
| Location | The mock uses map units `x,y` (0–1000 × 0–700) and `bbox=x0,y0,x1,y1`. **Production uses `lat,lng`** (WGS84) and `bbox=minLng,minLat,maxLng,maxLat`. |
| Pagination | `page`, `limit` → `{ items, page, limit, total, pages }` |
| Errors | `{ "error": { "code", "message", "details"? } }`. `details` maps a field to `REQUIRED` \| `FORMAT` \| `RANGE` \| `INVALID` \| `OUT_OF_AREA` \| `TAKEN`; the UI translates codes and jumps to the field. `401` clears the session, `403` = wrong role. |
| Lists in queries | Comma-separated: `type=villa,floor` |

### Shared shapes

```ts
Point = { x, y }                                        // production: { lat, lng }
Purpose = 'sale' | 'rent'
PropertyType = 'apartment' | 'villa' | 'floor' | 'townhouse' | 'land'
Facing = 'north' | 'south' | 'east' | 'west' | 'corner'
Feature = 'furnished' | 'pool' | 'elevator' | 'parking' | 'maidRoom' | 'driverRoom' | 'annex' | 'basement' | 'garden' | 'centralAC' | 'kitchen'
District = { id, name: L, at: Point, sale, land, rent }   // median SAR per m² (sale, land) and per m² per year (rent)
City = { id, name: L, districts: District[], count /* active listings */ }
Agency = { id, name: L, fal /* REGA brokerage licence */, city, rating, colors: [a, b], agent: L }
ListingSummary = { id, ref /* DR-30122 */, purpose, type, title: L, city, district, districtName: L, location: Point,
  price, rentPayments: (1|2|4)[] | null, area, bedrooms, bathrooms, featured, status: 'active'|'sold'|'rented',
  palette: [a, b], marketDelta /* % vs district median per m², negative = below */, createdAt, favorite }
Listing = ListingSummary & { description: L, livingRooms, floor: number|null, floors: number|null, age, facing,
  streetWidth, landArea: number|null, features: Feature[], agency: Agency, adLicense /* REGA ad licence */, views,
  nearby: { kind: 'mosque'|'school'|'mall'|'hospital'|'park', name: L, meters }[], priceHistory: { at, price }[] }
Viewing = { id, listing: { id, ref, title, type, palette, districtName, price, purpose },
  agency: { id, name, agent, colors }, seeker: { id, name, phone }, date, slot, proposed: { date, slot } | null,
  note, status: 'requested'|'confirmed'|'proposed'|'declined'|'cancelled'|'done', createdAt }
User = { id, name, phone, role, agencyId: string|null, nationalId /* masked 10******21 */, createdAt }
```

`marketDelta` = `round((price / area / districtMedian − 1) × 100)` where the median is `land` for land,
`sale` for other sales and `rent` for rentals. `favorite` is `false` for anonymous callers.

## Identity (national digital ID, number-matching)

| Method & path | Auth | Body / query | Response | Errors |
| --- | --- | --- | --- | --- |
| `POST /auth/nafath/start` | — | `{ nationalId }` 10 digits starting `1` (citizen) or `2` (resident) | `{ requestId, number /* 10–98, shown on screen */, expiresIn: 60 }` | 422 `VALIDATION {nationalId: FORMAT}` |
| `GET /auth/nafath/:requestId` | — | — | `{ status: 'waiting' }` · `{ status: 'approved', token, user }` · `{ status: 'expired' \| 'rejected' }` | 404 `REQUEST_NOT_FOUND` |
| `GET /auth/me` | ✓ | — | `User` | 401 |
| `PATCH /auth/me` | ✓ | `{ name, phone }` (`phone` is `05xxxxxxxx` or empty; stored as `+966…`) | `User` | 422 `{name: REQUIRED}` · `{phone: FORMAT}` |
| `POST /auth/logout` | ✓ | — | `null` | — |

The client polls the status every 1.2 s. The mock approves after 3.5 s and creates a seeker on first
sign-in. Production: the API calls the identity provider, receives the verified name in a callback,
and never stores the full national ID in clear (hash + masked copy).

## Market (public)

| Method & path | Query | Response |
| --- | --- | --- |
| `GET /cities` | — | `City[]` |
| `GET /listings` | `city, purpose, type, district, minPrice, maxPrice, beds, baths, minArea, maxArea, features, sort, bbox, page, limit (12)` | `Page<ListingSummary>` |
| `GET /listings/pins` | same filters, no `bbox`/`page` | `{ id, location, price, purpose, type }[]` — every match, for the map |
| `GET /listings/:id` | — (`:id` may be the `ref`) | `Listing`; increments `views` · 404 `LISTING_NOT_FOUND` |
| `GET /listings/:id/similar` | — | up to 4 `ListingSummary` (same city, type, purpose; nearest price) |
| `GET /listings/:id/slots` | `date=YYYY-MM-DD` | `{ slot: 'HH:MM', available }[]` for 16:00–21:00 every 30 min |

- `sort`: `newest` (featured first) · `price_asc` · `price_desc` · `area_desc` · `deal` (lowest `marketDelta` first).
- Filters: `beds`/`baths` are minimums; `features` must all match; land is never `rent`.
- Slots are unavailable when the agency already has an open viewing at that time, when they are in
  the past, and on Fridays before 17:00.

## Account (seeker)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `GET /me/favorites` | — | `ListingSummary[]` | |
| `PUT /me/favorites/:id` | — | `string[]` (ids) | |
| `DELETE /me/favorites/:id` | — | `string[]` | |
| `GET /me/searches` | — | `SavedSearch[]` | |
| `POST /me/searches` | `{ name, query: ListingQuery, alerts }` | `SavedSearch` | 422 `{name: REQUIRED}` · 409 `LIMIT_REACHED` (10) |
| `DELETE /me/searches/:id` | — | `null` | |
| `POST /me/searches/restore` | the deleted `SavedSearch` (undo) | `null` | |
| `POST /me/searches/:id/seen` | — (sent when the search is opened) | `null`; resets `newCount` | |

`SavedSearch = { id, name, query, alerts, newCount, createdAt }`. `newCount` = matching listings published
since the search was last opened, counted only when `alerts` is on (the mock sends nothing; production: a
job that also sends push/email).

## Viewings (seeker)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `GET /viewings` | — | `Viewing[]` by date | |
| `POST /viewings` | `{ listingId, date, slot, note? (≤300) }` | `Viewing` (`requested`) | 404 `LISTING_NOT_FOUND` · 409 `LISTING_CLOSED` · 422 `VALIDATION` · 409 `ALREADY_BOOKED` (an open viewing for this listing) · 409 `SLOT_TAKEN` |
| `POST /viewings/:id/cancel` | — | `Viewing` (`cancelled`) | 409 `NOT_CANCELLABLE` |
| `POST /viewings/:id/accept-proposal` | — | `Viewing` (`confirmed`, date/slot = proposal) | 409 `INVALID_TRANSITION` |

### Viewing lifecycle

```mermaid
stateDiagram-v2
  [*] --> requested: seeker books
  requested --> confirmed: agent confirms
  requested --> proposed: agent proposes another time
  proposed --> confirmed: seeker accepts
  requested --> declined: agent declines
  proposed --> declined: agent declines
  requested --> cancelled: seeker cancels
  proposed --> cancelled: seeker cancels
  confirmed --> cancelled: seeker cancels
  confirmed --> done: agent marks done
```

## Agent (role `agent`)

| Method & path | Body / query | Response | Errors |
| --- | --- | --- | --- |
| `GET /agent/stats` | — | `{ agency, active, views30d, leads30d, conversion, daily: {date, views, leads}[30], top: {id, title, views, leads}[5] }` | 403 |
| `GET /agent/listings` | `page` (10/page) | `Page<ListingSummary & { views, leads, adLicense }> & { cleared }` (`cleared`: sample listings were removed) | |
| `GET /agent/export` | — | every `ListingSummary & { views, leads, adLicense }` of the agency; the client builds the CSV | |
| `POST /agent/listings` | `ListingInput` | `Listing` | 422 `VALIDATION` (below) · 409 `LICENSE_IN_USE` `{adLicense: TAKEN}` |
| `PATCH /agent/listings/:id` | `{ price?, status?, featured? }` | `ListingSummary` (a price change appends to `priceHistory`) | 404 (also for another agency's listing) · 422 (`sold` only for sales, `rented` only for rentals) |
| `DELETE /agent/listings/:id` | — | `null` (kept for undo) | 404 `LISTING_NOT_FOUND` |
| `POST /agent/listings/:id/restore` | — | `null` | 404 `LISTING_NOT_FOUND` |
| `POST /agent/sample/clear` | — | `null`; removes the agency's listings and their viewings (demo control) | |
| `POST /agent/sample/restore` | — | `null`; brings the seeded ones back (demo control) | |
| `GET /agent/leads` | `status=open` (requested + proposed) \| any status | `Viewing[]` | |
| `POST /agent/leads/:id/:action` | `confirm` · `decline` · `done` · `propose {date, slot}` | `Viewing` | 409 `INVALID_TRANSITION` · 409 `TOO_EARLY` (`done` before the viewing date) · 422 `{slot: REQUIRED}` |

`confirm` and `propose` apply to `requested`, `decline` to `requested` or `proposed`, `done` to `confirmed`.

```ts
ListingInput = { purpose, type, city, district, location: Point, price, rentPayments?: (1|2|4)[],
  area, landArea?, bedrooms, bathrooms, livingRooms, age, facing, streetWidth, features, description: L, adLicense }
```

Validation (`details` keys): `city` must be the agency's city (`OUT_OF_AREA`), `district` must belong to
it, `area` 30–20,000 m², `price` > 0, `adLicense` matches `^71\d{8}$`, land cannot be `rent`, rentals
need `rentPayments`, `description.ar` is required (English falls back to Arabic).

## Realtime

None required: the seeker's viewings list and the agent's lead inbox poll every 8–10 s. Production can
add server-sent events on `viewing.updated` and keep polling as the fallback.

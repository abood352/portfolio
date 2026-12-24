# Sufra — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it
(`src/mock/server.ts`). Payments, SMS codes, couriers, tracking positions and map coordinates are
simulated there. Switch the frontend to the real API with:

```bash
# apps/sufra/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.sufra.example/api/v1
```

Endpoint paths live only in `src/api/services.ts`; wire types in `src/api/types.ts`.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8, ISO-8601 UTC dates. Money: SAR numbers, VAT-inclusive, ≤ 2 decimals. |
| Localised text | `L = { ar, en }` |
| Auth | `Authorization: Bearer <JWT>` with claims `sub`, `role` (`customer` \| `partner`), `name`, `exp`. Partner accounts are linked to one restaurant. |
| Location | The mock uses map units `x,y` (0–1000 × 0–700). **Production uses `lat,lng`** (WGS84) everywhere the mock uses `x,y` / `Point`. `addressId` can always replace raw coordinates for signed-in users. |
| Pagination | `page`, `limit` → `{ items, page, limit, total, pages }` |
| Errors | `{ "error": { "code", "message", "details"? } }`. UI messages come from `code`. `401` clears the session, `403` = wrong role. |
| Success codes | The client accepts any 2xx. The mock answers `200`; the real API should use `201`/`204` where natural. |
| Realtime | The mock syncs tabs through the `storage` event and the client polls live screens (tracking every 2.5 s, partner board every 3 s). Production adds a WebSocket channel (below) and keeps polling as a fallback. |

### Shared shapes

```ts
Point = { x, y }                      // production: { lat, lng }
RestaurantSummary = { id, slug, name: L, tagline: L, cuisine, cuisineName: L, rating, reviews, priceLevel: 1|2|3,
  eta: [min, max] /* minutes for the caller's location */, deliveryFee, minOrder, distanceKm,
  open, opensAt: number|null /* hour */, tags: ('popular'|'offer'|'new'|'free_delivery')[], offer: L|null,
  colors: [bg, fg], art, location: Point, favorite }
OptionGroup = { id, name: L, min, max, options: { id, name: L, price }[] }
MenuItem = { id, name: L, desc: L, price, art, category, popular, available, groups: OptionGroup[] }
Restaurant = RestaurantSummary & { hours: [open, close], categories: { id, name: L }[], menu: MenuItem[] }
CartLine = { key, itemId, qty /* 1..20 */, selections: Record<groupId, optionId[]>, note? }
QuoteLine = CartLine & { name: L, art, unitPrice, lineTotal, optionNames: L[], available }
Address = { id, label, district, street, details, location: Point }
OrderStatus = 'placed'|'accepted'|'preparing'|'ready'|'picked_up'|'delivered'|'cancelled'|'rejected'
Courier = { name, vehicle: L, plate, rating: number|null /* none yet */, phone }
Order = { id, number /* SF-48210 */, userId, customer?: { name, phone? }, restaurant: { id, slug, name, colors, art, location },
  address, lines: QuoteLine[], totals: { subtotal, deliveryFee, serviceFee, discount, tip, total, vat },
  payment: { method: 'card'|'applepay'|'cash', status: 'paid'|'pending'|'refunded' },
  status, timeline: Partial<Record<OrderStatus, isoTime>>, etaAt, prepMinutes, courier: Courier|null,
  route: Point[], rating: { restaurant, courier, comment }|null, rejectReason, createdAt, speed }
```

`speed` is a demo-only field (the mock clock runs 20× faster); the real API always returns `1` or omits it.

---

## Auth — phone + one-time code

| Endpoint | Body | Response / errors |
| --- | --- | --- |
| `POST /auth/otp` | `{ phone }` (05XXXXXXXX or +9665XXXXXXXX) | `{ requestId, expiresIn: 300, isNew }` (+ `devCode` in the mock only). `422 VALIDATION {phone}`, `429 RATE_LIMITED` (3 codes / min / number). |
| `POST /auth/verify` | `{ requestId, code, name? }` (`name` required when `isNew`) | `{ token, user }`. `401 OTP_INVALID`, `410 OTP_EXPIRED`, `429 OTP_LOCKED` (5 attempts), `404 OTP_NOT_FOUND`, `422 VALIDATION {name}`. |
| `GET /auth/me` · auth | — | `User` |
| `POST /auth/logout` · auth | — | `204` |

Codes are 4 digits. The mock sends no SMS (the code is always `1234` and returned as `devCode`). Production: SMS through a Saudi-registered sender ID (Unifonic / Taqnyat / Msegat), codes hashed at rest.

## Discovery (public, location-aware)

| Endpoint | Query | Response |
| --- | --- | --- |
| `GET /cuisines` | — | `{ id, name: L, art, count }[]` |
| `GET /restaurants` | `cuisine`, `filter` (comma list: `open`, `free_delivery`, `offer`, `top_rated`), `sort` (`recommended`\|`rating`\|`eta`\|`fee`), `addressId` or `x,y`, `page`, `limit` (20) | `Page<RestaurantSummary>` — open restaurants first; `recommended` = rating × log(reviews) − distance penalty |
| `GET /restaurants/:slug` | location | `Restaurant` · `404 RESTAURANT_NOT_FOUND` |
| `GET /search` | `q` (≥ 2 chars, Arabic-normalised), location | `{ restaurants: RestaurantSummary[], dishes: { item: MenuItem, restaurant: RestaurantSummary }[] }` |

Delivery terms are computed from the street route between restaurant and customer:
`km = route length`, `fee = clamp(5, 19, round(4 + 1.6·km))` (0 for `free_delivery` restaurants),
`travel = round(6 + 2.4·km)` minutes, `eta = [prep + travel − 3, prep + travel + 7]`.
Production computes route length with a routing engine (OSRM / Mapbox Directions) and caches by H3 cell pair.

## Account · auth

| Endpoint | Body | Response |
| --- | --- | --- |
| `GET /me/favorites` | — | `RestaurantSummary[]` |
| `PUT /me/favorites/:restaurantId` | — | `string[]` (idempotent) |
| `DELETE /me/favorites/:restaurantId` | — | `string[]` |
| `GET /me/addresses` | — | `Address[]` |
| `POST /me/addresses` | `{ label, district, street, details, location }` | `201 Address` · `422 VALIDATION {label, district: REQUIRED; location: OUT_OF_ZONE}` (mock: outside the map bounds; production: outside the delivery polygon) |
| `DELETE /me/addresses/:id` | — | `204` |

## Cart & orders

### `POST /cart/quote` (optional auth)
Body `{ restaurantId, items: CartLine[], addressId?, coupon?, tip?, payment? }` →
`Quote = { restaurantId, lines, subtotal, deliveryFee, serviceFee, discount, tip, total, vat, minOrder, belowMinimum, coupon, couponError, eta, issues: { key, code: 'UNAVAILABLE'|'INVALID_OPTIONS'|'CLOSED' }[] }`

Rules (enforced again on `POST /orders`):
- Option groups: selections must satisfy each group's `min`/`max`; prices add per option.
- `serviceFee = 2`; minimum order by price level: 15 / 25 / 40 SAR.
- Coupons: `SUFRA20` = 20% of subtotal up to 25 SAR, min subtotal 40 (`COUPON_MIN_SUBTOTAL`); `FREEDEL` = free delivery; unknown → `COUPON_INVALID`. Errors come back in `couponError`, not as HTTP errors.
- Restaurant offers apply without a code, on top of one: 15% off the mandi item at Hatab Mandi; the cheapest wrap free at Qalaa Shawarma when the subtotal is over 50; free delivery on the customer's first order from Hala Al-Dar.
- `tip` 0–50 SAR goes 100% to the courier and is **outside VAT**: `vat = round2(taxable − taxable/1.15)` where `taxable = total − tip`.

### `POST /orders` · auth
Body `Quote request & { addressId, payment: 'card'|'applepay'|'cash' }` → `201 Order` (status `placed`).
Errors: `422 VALIDATION {addressId}`, `422 CART_EMPTY`, `409 RESTAURANT_CLOSED`, `409 ITEMS_CHANGED` (details `{ lineKey: code }`), `422 BELOW_MINIMUM`, `422 COUPON_*`, `422 VALIDATION {payment}`.
The mock charges nothing: it marks card and Apple Pay orders `paid` and cash orders `pending`.
Production: card and Apple Pay are **authorised** at placement (Moyasar/Tap/Checkout.com) and **captured** on `delivered`; voided on `rejected`/`cancelled`. Cash orders are marked paid by the courier app. Require an `Idempotency-Key` header.

### `GET /orders?page=` · auth → `Page<Order>` (newest first, 10)
### `GET /orders/:id` · auth → `Order` (customer: own orders; partner: own restaurant's orders). `:id` may also be the order number.
### `POST /orders/:id/cancel` · auth
Only while `placed` → `Order` (`cancelled`, payment `refunded`). Otherwise `409 NOT_CANCELLABLE`.
### `POST /orders/:id/rate` · auth
Body `{ restaurant: 1..5, courier: 1..5, comment? }`, only when `delivered` → `Order`. `409 NOT_DELIVERED`.

### Order lifecycle

```
placed ──accept(prepMinutes)──▶ preparing ──ready──▶ ready ──courier pickup──▶ picked_up ──▶ delivered
   │                                                               (dispatch)
   ├──reject(reason)──▶ rejected            (restaurant: busy | closing | item_unavailable)
   └──cancel──▶ cancelled                   (customer, only before acceptance)
```

- If the restaurant does not answer within its auto-accept window (mock: 60 s for the demo restaurant,
  15 s for others), the tablet accepts automatically with the default prep time. Production: configurable
  per restaurant, with escalation to an ops agent instead of silent auto-accept for high-value orders.
- Seeded orders on the partner board stay where they are until the restaurant accepts them or marks them ready.
- `accepted` and `preparing` share a timestamp (accepting starts the kitchen timer).
- A courier is assigned at acceptance; pickup ≈ `ready + 3 min`; `etaAt` is re-projected on every change.

## Partner (restaurant) · role `partner`

| Endpoint | Body | Response |
| --- | --- | --- |
| `GET /partner/orders?scope=active\|history&page=` | — | `Page<Order>` (active: placed…picked_up, 50; history: 15) |
| `POST /partner/orders/:id/accept` | `{ prepMinutes: 5..60 }` | `Order` · `409 INVALID_TRANSITION` |
| `POST /partner/orders/:id/reject` | `{ reason: 'busy'\|'closing'\|'item_unavailable' }` | `Order` (refunded) |
| `POST /partner/orders/:id/ready` | — | `Order` (only from `preparing`) |
| `GET /partner/restaurant` | — | `RestaurantSummary` |
| `PATCH /partner/restaurant` | `{ paused: boolean }` | `RestaurantSummary` — paused restaurants show as closed |
| `GET /partner/menu` | — | `MenuItem[]` |
| `PATCH /partner/menu/:itemId` | `{ available?, price? }` | `MenuItem` · `422 {price: RANGE}` |
| `POST /partner/menu/import` | `{ name, items: { name, price, category }[] }` | `RestaurantSummary` · `422 {items: REQUIRED}`. Replaces the menu (and the restaurant name, if given) and removes that restaurant's orders; rows with no name or a price outside 0–1000 are skipped |
| `POST /partner/menu/restore` | — | `RestaurantSummary`. Restores the seeded restaurant, menu and orders |
| `GET /partner/stats` | — | `{ today: { revenue, orders, avgPrep, rating }, hourly: { hour, orders }[24], top: { itemId, name, art, qty }[5] }` |

## Realtime channel (production)

`wss://api…/v1/realtime` authenticated with the same JWT. Server → client events:

| Event | Audience | Payload |
| --- | --- | --- |
| `order.updated` | the order's customer, its restaurant | `Order` |
| `order.created` | restaurant | `Order` (plays the chime on the tablet) |
| `courier.location` | the order's customer | `{ orderId, location: Point, heading, at }` every 5 s while `picked_up` |
| `menu.updated` | anyone viewing that restaurant | `{ restaurantId, itemId, available, price }` |

Clients keep polling at low frequency as a fallback when the socket drops.

## Webhooks the backend accepts

| Source | Endpoint | Purpose |
| --- | --- | --- |
| Payment gateway | `POST /webhooks/payments` | authorised / captured / voided / refunded (signed, idempotent) |
| Courier / dispatch provider | `POST /webhooks/dispatch` | courier assigned, picked up, delivered, location pings (if using a 3PL fleet) |

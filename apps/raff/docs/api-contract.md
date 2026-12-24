# Raff — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it
(`src/mock/server.ts`). Build the real backend to this contract and switch the
frontend with one variable:

```bash
# apps/raff/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.raff.example/api/v1
```

The service layer (`src/api/services.ts`) is the only file that knows these paths; wire
types live in `src/api/types.ts`.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8. Dates are ISO-8601 UTC strings. Money is a JSON number in **SAR, VAT-inclusive**, max 2 decimals. |
| Localised text | `{ "ar": "…", "en": "…" }` (type `L`). The client picks the language. |
| Auth | `Authorization: Bearer <JWT>`. Claims: `sub` (user id), `role` (`customer` \| `admin`), `name`, `exp`. 7-day expiry. |
| Pagination | Query `page` (1-based, default 1), `limit` (default per endpoint, max 100). Response `{ items, page, limit, total, pages }`. Out-of-range `page` is clamped. |
| Multi-value filters | Comma-separated (`category=pottery,palm`). |
| Errors | Non-2xx with body `{ "error": { "code": "STRING", "message": "human text", "details": { "field": "CODE" } } }`. The client shows messages from `code`, never from `message`. |
| Auth errors | `401 UNAUTHENTICATED` (missing/expired token → client clears the session), `403 FORBIDDEN` (wrong role). |
| Validation | `422 VALIDATION` with `details` keyed by field path (`name.ar`, `email`) and values `REQUIRED`, `INVALID`, `TOO_SHORT`, `TAKEN`, `RANGE`, `FORMAT`, `MUST_EXCEED_PRICE`. |
| Success codes | The client accepts any 2xx and reads the body when present. The mock answers every success with `200`; the real API should use `201`/`204` where listed below. |
| Rate limits | Recommended: 10/min on `/auth/*`, 30/min on `/checkout`, 5/min on `/payments/*/confirm`. Respond `429 RATE_LIMITED`. |

### Shared shapes

```ts
L        = { ar: string; en: string }
Artisan  = { id; name: L; city: L; since: number }
Variant  = { id; color: string; name: L; hex: string; stock: number }
Product  = { id; slug; category; artisan: Artisan; art: ArtKind; name: L; blurb: L; material: L; size: L;
             price: number; compareAt: number | null; rating: number; reviewCount: number;
             tags: ('new'|'bestseller'|'sale')[]; variants: Variant[]; status: 'active'|'draft'; createdAt }
CartLine = { productId; variantId; qty }                         // qty 1..10
QuoteLine= CartLine & { slug; name: L; art; variantName: L; hex; unitPrice; lineTotal; available }
Totals   = { subtotal; discount; shipping; codFee; total; vat }  // vat = total − total/1.15
Address  = { id; label; name; phone /* +9665XXXXXXXX */; city; district; street; building; postal; shortCode? }
Order    = { id; number /* RF-10240 */; userId | null; email; lines: QuoteLine[]; totals: Totals; coupon: string | null;
             address: Address without id/label; shipping: 'standard'|'express'|'pickup';
             payment: { method: 'mada'|'card'|'applepay'|'installments'|'cod';
                        status: 'requires_action'|'paid'|'cod'|'failed'|'refunded'; last4?;
                        installments?: { due; amount; paid }[] };
             status: OrderStatus; timeline: { status; at }[]; trackingCode: string | null; createdAt }
OrderStatus = 'pending_payment'|'paid'|'processing'|'shipped'|'delivered'|'cancelled'
User     = { id; name; email; phone; role; createdAt }
Coupon   = { id; code; type: 'percent'|'fixed'|'shipping'; value; minSubtotal; label: L; active; uses; maxUses | null; expiresAt | null }
```

`ArtKind` is the illustration key the storefront draws (`vase`, `jar`, `dallah`, …). A real
catalogue can add `images: { url, alt: L }[]` alongside it; the frontend falls back to the art.

---

## Auth

### `POST /auth/register`
Body `{ name, email, phone?, password }` — password ≥ 8 chars. The client sends `phone` as `+9665…` or `""`; the mock stores it as sent.
→ `201 { token, user }`. Errors: `422 VALIDATION`, `409 EMAIL_TAKEN`.

### `POST /auth/login`
Body `{ email, password }` → `200 { token, user }`. Errors: `401 INVALID_CREDENTIALS` (same error for unknown email and wrong password).

### `GET /auth/me` · auth
→ `200 User`. Used on app start to validate a stored token.

### `POST /auth/logout` · auth
→ `204`. Revoke the refresh token / add the JWT `jti` to a deny-list until expiry.

## Catalogue (public)

### `GET /categories`
→ `200 { id; name: L; story: L; count }[]` — `count` = active products in the category.

### `GET /products`
| Query | Meaning |
| --- | --- |
| `q` | Search across name, blurb and material in both languages. Arabic is normalised: أ/إ/آ→ا, ة→ه, ى→ي, diacritics stripped. |
| `category` | One or more category ids. |
| `color` | One or more colour ids; matches if **any** variant has the colour. |
| `minPrice`, `maxPrice` | SAR, inclusive. |
| `inStock` | `true` → at least one variant with stock > 0. |
| `tag` | `new` \| `bestseller` \| `sale`. |
| `sort` | `popular` (default, units sold desc) \| `newest` \| `price_asc` \| `price_desc` \| `rating`. |
| `page`, `limit` | Default limit 12. |

→ `200 Page<Product>`. Only `status = active` and not soft-deleted.

### `GET /products/:slug`
→ `200 Product` · `404 PRODUCT_NOT_FOUND`. `:slug` also accepts the product id.

### `GET /products/:slug/related`
→ `200 Product[]` — up to 4 popular products from the same category.

### `GET /products/:slug/reviews?page=`
→ `200 Page<Review> & { breakdown: { star; count }[]; rating; reviewCount }`. Default limit 4, newest first.
`Review = { id; productId; author; city; rating 1-5; body; verified; createdAt }`. `body` is `""` for a rating-only review; `Product.rating` and `reviewCount` are computed from the reviews (both `0` when there are none).

### `POST /products/:slug/reviews` · auth
Body `{ rating: 1..5, body: string ≥ 4 }` → `201 Review`. `verified` is `true` when the user has a **delivered** order containing the product.

### `GET /search/suggest?q=`
→ `200 { slug; name: L; art; hex; price }[]` (≤ 6). Empty array when `q` < 2 characters. Debounced 220 ms on the client.

## Cart & checkout

The cart is stored on the device; the server is the single source of truth for prices, stock, shipping, coupons and VAT.

### `POST /cart/quote`
Body `{ items: CartLine[]; coupon?; shipping?: 'standard'|'express'|'pickup'; payment?; city? }`
→ `200 Quote = Totals & { lines: QuoteLine[]; coupon: { code; label } | null; couponError: string | null; freeShippingFrom: 300; issues: { variantId; code: 'OUT_OF_STOCK'|'INSUFFICIENT_STOCK'|'UNAVAILABLE'; available }[] }`

Business rules (enforce identically in `POST /checkout`):

- Prices are VAT-inclusive; `vat = round2(total − total / 1.15)`.
- Shipping: standard 25 SAR, **free when subtotal ≥ 300**; express 45 SAR (only Riyadh, Jeddah, Dammam, Khobar); pickup 0.
- Cash on delivery adds a 15 SAR fee.
- Coupons: `percent` (of subtotal), `fixed` (capped at subtotal), `shipping` (free shipping). Rejections returned in `couponError`, not as HTTP errors: `COUPON_INVALID` (unknown, inactive, expired), `COUPON_EXHAUSTED`, `COUPON_MIN_SUBTOTAL`, `COUPON_FIRST_ORDER` (`WELCOME` for signed-in users with previous orders).
- Quantities are clamped to 1..10.

### `POST /checkout` · optional auth
Body `Quote request & { email; address; shipping; payment; card?: { last4; brand: 'mada'|'visa'|'mastercard' }; saveAddress? }`

The browser **never** sends card numbers to this API. In production, the card form is the payment
gateway's hosted fields (Moyasar / Tap); the backend receives a gateway token instead of `card`.

→ `201 { order: Order; nextAction: { type: '3ds'; paymentId } | null }`

- `mada` / `card` → order `pending_payment`, payment `requires_action`, `nextAction` returned.
- `applepay` → `paid` immediately (simulated in the mock; in production the Apple Pay token is verified with the gateway).
- `installments` → `paid`; `payment.installments` holds 4 equal parts every 30 days, first marked paid (simulated: nothing is charged). Requires total ≥ 100 SAR (`422 INSTALLMENTS_MIN`).
- `cod` → order `processing`, payment `cod`.
- **Stock is reserved** (decremented) when the order is created and released if payment fails or the order is cancelled. Do this in one DB transaction with `SELECT … FOR UPDATE` on the variant rows.

Errors: `422 VALIDATION` (field details), `422 CART_EMPTY`, `409 STOCK_CHANGED` (details `{ variantId: code }` → client re-quotes and opens the cart), `422 COUPON_*`, `422 EXPRESS_UNAVAILABLE`.

### `POST /payments/:paymentId/confirm`
Body `{ otp }` (mock only — in production this is the gateway's 3-D Secure redirect/callback, see architecture.md).
→ `200 Order` (now `paid`). The mock accepts the code `1234`; no OTP is sent. Unknown id → `404 PAYMENT_NOT_FOUND`. Wrong code → `402 PAYMENT_DECLINED`; the order becomes `cancelled`, payment `failed`, stock released.

## Orders

### `GET /orders?page=` · auth
→ `200 Page<Order>` — the caller's orders, newest first, limit 10.

### `GET /orders/:number?email=`
→ `200 Order`. Allowed when the caller is the owner or an admin, **or** `email` matches the order's email (guest tracking). Otherwise `404 ORDER_NOT_FOUND` (never 403, to avoid confirming that an order number exists).

### `POST /orders/:number/cancel` · auth (owner)
Allowed while `pending_payment`, `paid` or `processing` → `200 Order` (`cancelled`, paid payments become `refunded`, stock released). Otherwise `409 NOT_CANCELLABLE`.

## Account · auth

| Method & path | Body | Response |
| --- | --- | --- |
| `GET /me/wishlist` | — | `Product[]` |
| `PUT /me/wishlist/:productId` | — | `string[]` (ids), idempotent |
| `DELETE /me/wishlist/:productId` | — | `string[]` |
| `GET /me/addresses` | — | `Address[]` |
| `POST /me/addresses` | `Address` without `id` | `201 Address` |
| `DELETE /me/addresses/:id` | — | `204` |

Guests keep a local wishlist; on sign-in the client `PUT`s each id to merge it.

## Merchant dashboard · auth `admin`

### `GET /admin/stats?range=7d|30d|90d`
→ `200 AdminStats`:
```ts
{ range; revenue; orders; aov; customers;
  deltas: { revenue; orders; aov; customers };          // vs the previous period of equal length, fraction
  series: { date: 'YYYY-MM-DD'; revenue; orders }[];   // one point per day, oldest first
  byCategory: { category; revenue }[];
  topProducts: { productId; slug; name: L; art; hex; units; revenue }[];  // top 5 by revenue
  lowStock: { productId; slug; name: L; variantId; variantName: L; stock }[]; // stock ≤ 3, max 8
  statusCounts: Record<OrderStatus, number> }
```
Revenue excludes `cancelled` and `pending_payment`. Back this with a daily materialised view (see database-schema.md).

### `GET /admin/orders?status=&q=&page=`
→ `Page<Order>`, limit 12. `q` matches order number, email, recipient name, city.

### `PATCH /admin/orders/:number`
Body `{ status }`. Allowed transitions:

```
pending_payment → cancelled
paid            → processing | cancelled
processing      → shipped | cancelled
shipped         → delivered
```
→ `200 Order`. Moving to `shipped` assigns a `trackingCode` (from the courier API, e.g. SPL / Aramex / SMSA). Cancelling refunds paid orders and restocks. Invalid → `409 INVALID_TRANSITION`.
Each transition should emit an event (email/SMS to the customer, webhook).

### Products
| Method & path | Body | Response |
| --- | --- | --- |
| `GET /admin/products?q=&category=&stock=low&page=` | — | `Page<Product & { sold }>`, limit 10, includes drafts |
| `POST /admin/products` | `ProductInput` | `201 Product`; slug generated from `name.en`, or the new id when it has no Latin letters (`409 SLUG_TAKEN`); tagged `new` |
| `PATCH /admin/products/:id` | `Partial<ProductInput>` | `Product`. `compareAt ≤ price` is cleared; `sale` tag follows `compareAt` |
| `DELETE /admin/products/:id` | — | `204` — **soft delete** (`deletedAt`), order history keeps referencing it |
| `POST /admin/products/:id/restore` | — | `Product` — undo for the delete toast |

`ProductInput = { name: L; blurb: L; category; art; price > 0; compareAt: number | null; status; variants: { id?; color; stock ≥ 0 integer }[]; material?: L; size?: L }`

### Coupons
| Method & path | Body | Response |
| --- | --- | --- |
| `GET /admin/coupons` | — | `Coupon[]` |
| `POST /admin/coupons` | `Coupon` without `id`, `uses` | `201 Coupon`. Code `^[A-Z0-9]{3,20}$`, unique (`409 CODE_TAKEN`). Percent 1-90. |
| `PATCH /admin/coupons/:id` | `Partial<Coupon>` | `Coupon`. `id`, `code` and `uses` are ignored; `maxUses: null` removes the limit. Percent 1-90, fixed > 0 (`422 VALIDATION`) |
| `DELETE /admin/coupons/:id` | — | `204` |

### `GET /admin/customers?q=&sort=spent|recent&page=`
→ `Page<User & { orders; spent; lastOrderAt; city }>`, limit 12. `q` matches name, email, phone; `lastOrderAt` and `city` are `null` without orders.

### Sample data
| Method & path | Body | Response |
| --- | --- | --- |
| `DELETE /admin/sample-data` | — | `204` |

A demo facility: deletes all products, reviews, orders, payments and wishlists, and the seeded customers who have no password. Coupons, categories, addresses and accounts that can sign in stay. A production API should not offer it.

---

## Webhooks the backend must accept (production)

| Source | Endpoint | Purpose |
| --- | --- | --- |
| Payment gateway (Moyasar / Tap) | `POST /webhooks/payments` | Payment `paid` / `failed` / `refunded` → update order. Verify the signature; make it idempotent on the gateway payment id. |
| BNPL provider (Tamara / Tabby, or Qist) | `POST /webhooks/bnpl` | Authorised / captured / cancelled. |
| Courier (SPL, Aramex, SMSA) | `POST /webhooks/shipping` | `delivered` → move the order to `delivered`. |

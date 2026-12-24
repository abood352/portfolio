# Raff — database schema

PostgreSQL 16. Money is `numeric(10,2)` in SAR (VAT-inclusive, as displayed). Bilingual text is
stored as two columns (`name_ar`, `name_en`) so each language can have its own full-text index.
All ids are `uuid` (generated with `gen_random_uuid()`) except the human order number.

```mermaid
erDiagram
  users ||--o{ addresses : has
  users ||--o{ orders : places
  users ||--o{ reviews : writes
  users ||--o{ wishlist_items : saves
  artisans ||--o{ products : makes
  categories ||--o{ products : groups
  products ||--|{ product_variants : "comes in"
  colors ||--o{ product_variants : colours
  products ||--o{ reviews : receives
  products ||--o{ wishlist_items : "saved as"
  orders ||--|{ order_items : contains
  product_variants ||--o{ order_items : "sold as"
  orders ||--o{ order_events : "moves through"
  orders ||--o{ payments : "paid by"
  payments ||--o{ installments : "split into"
  coupons ||--o{ orders : "applied to"
  coupons ||--o{ coupon_redemptions : "redeemed"
  users ||--o{ coupon_redemptions : redeems
```

## Tables

### `users`
| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| name | text not null | |
| email | citext unique not null | lower-cased |
| phone | text | `+9665XXXXXXXX` |
| password_hash | text not null | argon2id |
| role | text not null default `'customer'` | check in (`customer`, `admin`) |
| created_at | timestamptz default now() | |

### `refresh_tokens`
`id uuid PK, user_id → users, token_hash text unique, expires_at timestamptz, revoked_at timestamptz` — index `(user_id)`.

### `addresses`
`id uuid PK, user_id → users on delete cascade, label, name, phone, city, district, street, building, postal varchar(5), short_code varchar(8), created_at` — index `(user_id)`.
`short_code` is the Saudi National Address short address (`^[A-Z]{4}[0-9]{4}$`).

### `categories`
`id text PK` (`pottery`, `palm`, …), `name_ar, name_en, story_ar, story_en, sort int`.

### `artisans`
`id uuid PK, name_ar, name_en, city_ar, city_en, since smallint`.

### `colors`
`id text PK` (`clay`, `sadu`, …), `hex char(7)`, `name_ar`, `name_en`.

### `products`
| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| slug | text unique not null | from `name_en` |
| category_id | text → categories | |
| artisan_id | uuid → artisans | |
| art | text | illustration key; nullable once photos exist |
| name_ar, name_en | text not null | |
| blurb_ar, blurb_en, material_ar, material_en, size_ar, size_en | text | |
| price | numeric(10,2) not null check (price > 0) | |
| compare_at | numeric(10,2) | check (compare_at is null or compare_at > price) |
| tags | text[] default '{}' | `new`, `bestseller`, `sale` |
| status | text default `'draft'` | `active` \| `draft` |
| units_sold | integer default 0 | denormalised for `sort=popular` |
| rating_avg | numeric(2,1) default 0 | maintained by trigger on `reviews` |
| review_count | integer default 0 | same trigger |
| search_ar | tsvector generated | `to_tsvector('simple', normalize_ar(name_ar ‖ blurb_ar ‖ material_ar))` |
| search_en | tsvector generated | `to_tsvector('english', name_en ‖ blurb_en ‖ material_en)` |
| created_at, updated_at | timestamptz | |
| deleted_at | timestamptz | soft delete |

Indexes: `(category_id) where deleted_at is null and status='active'`, `(price)`, `(created_at desc)`, `(units_sold desc)`,
GIN on `search_ar`, GIN on `search_en`, `pg_trgm` GIN on `name_ar`/`name_en` for `/search/suggest` prefix matches.

`normalize_ar(text)` is an immutable SQL function doing the same normalisation as the mock
(أ/إ/آ→ا, ة→ه, ى→ي, strip tashkeel), so search behaves identically.

### `product_variants`
`id uuid PK, product_id → products on delete cascade, color_id text → colors, stock integer not null check (stock >= 0), sku text unique, sort int` — unique `(product_id, color_id)`, index `(stock) where stock <= 3` for the low-stock widget.

### `reviews`
`id uuid PK, product_id → products, user_id → users null, author text, city text, rating smallint check 1..5, body text not null default '' (empty for a rating-only review), verified boolean, created_at` — index `(product_id, created_at desc)`. One review per user per product: unique `(product_id, user_id)`.

### `wishlist_items`
`user_id → users, product_id → products, created_at` — PK `(user_id, product_id)`.

### `coupons`
`id uuid PK, code citext unique, type text check in (percent, fixed, shipping), value numeric(10,2), min_subtotal numeric(10,2) default 0, label_ar, label_en, active boolean, uses integer default 0, max_uses integer null, expires_at timestamptz null, first_order_only boolean default false, deleted_at timestamptz null`. `code` cannot be changed; `DELETE /admin/coupons/:id` soft-deletes, because orders and redemptions reference the row.

### `coupon_redemptions`
`coupon_id → coupons, order_id → orders unique, user_id → users null, created_at` — used to enforce `max_uses` and first-order rules under concurrency.

### `orders`
| Column | Type | Notes |
| --- | --- | --- |
| id | uuid PK | |
| number | text unique | `RF-` + `nextval('order_number_seq')` (starts 10240) |
| user_id | uuid → users null | null for guests |
| email | citext not null | guest lookup |
| status | text | `pending_payment`, `paid`, `processing`, `shipped`, `delivered`, `cancelled` |
| shipping_method | text | `standard`, `express`, `pickup` |
| subtotal, discount, shipping_fee, cod_fee, total, vat | numeric(10,2) | frozen at checkout |
| coupon_id | uuid → coupons null | |
| ship_name, ship_phone, ship_city, ship_district, ship_street, ship_building, ship_postal, ship_short_code | text | address snapshot (addresses can change later) |
| tracking_code | text null | from the courier |
| created_at, updated_at | timestamptz | |

Indexes: `(user_id, created_at desc)`, `(status, created_at desc)`, `(created_at)`, trigram on `ship_name`.

### `order_items`
`id uuid PK, order_id → orders on delete cascade, product_id → products, variant_id → product_variants, qty smallint check 1..10, unit_price numeric(10,2), line_total numeric(10,2), name_ar, name_en, color_name_ar, color_name_en, hex` — snapshot of what was sold. Index `(product_id)` for stats.

### `order_events`
`id bigserial PK, order_id → orders, status text, actor_id uuid null, note text, created_at` — the timeline shown to customers and admins. Index `(order_id, created_at)`.

### `payments`
`id uuid PK, order_id → orders, provider text (moyasar, tap, applepay, bnpl, cod), method text, status text (requires_action, paid, failed, refunded, cod), amount numeric(10,2), provider_payment_id text unique, card_brand text, card_last4 char(4), raw jsonb, created_at, updated_at` — never store PAN or CVC; the gateway tokenises them.

### `installments`
`id uuid PK, payment_id → payments, seq smallint, due_at timestamptz, amount numeric(10,2), paid_at timestamptz null`.

### `idempotency_keys`
`key text PK, user_id uuid null, request_hash text, response jsonb, created_at` — `POST /checkout` and webhooks require an `Idempotency-Key` header so a double-tap never creates two orders.

## Stock reservation (the critical transaction)

```sql
BEGIN;
SELECT id, stock FROM product_variants WHERE id = ANY($1) FOR UPDATE;
-- verify stock ≥ qty for every line, otherwise ROLLBACK → 409 STOCK_CHANGED
UPDATE product_variants SET stock = stock - v.qty FROM (VALUES …) v(id, qty) WHERE product_variants.id = v.id;
INSERT INTO orders …; INSERT INTO order_items …; INSERT INTO order_events …;
INSERT INTO coupon_redemptions …;   -- unique(order_id); count check for max_uses
COMMIT;
```
A scheduled job cancels `pending_payment` orders older than 30 minutes and returns their stock.

## Reporting

`daily_sales` materialised view (refreshed every 10 minutes or on order status change):
`day date, orders int, revenue numeric, by_category jsonb` from orders not in (`cancelled`, `pending_payment`).
`GET /admin/stats` reads this view instead of scanning `orders`.

## Seeding

`apps/raff/src/mock/data/*.json` (categories, artisans, colors, cities, 35 products with 81 variants) is the
seed source. `src/mock/seed.ts` shows how history (47 customers, 90 days of orders, reviews, 4 coupons) is
generated deterministically; port it to a `seed.ts` script in the backend for staging data.

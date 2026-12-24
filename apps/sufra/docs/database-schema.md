# Sufra — database schema

PostgreSQL 16 + **PostGIS** (delivery zones, distance) + Redis (live courier positions, queues).
Money `numeric(10,2)` SAR; bilingual text as `_ar`/`_en` columns; ids `uuid` unless noted.

```mermaid
erDiagram
  users ||--o{ addresses : saves
  users ||--o{ orders : places
  users ||--o{ favorites : likes
  users ||--o| restaurant_staff : "works at"
  restaurants ||--o{ restaurant_staff : employs
  restaurants ||--o{ menu_categories : has
  menu_categories ||--o{ menu_items : lists
  menu_items ||--o{ item_option_groups : offers
  option_groups ||--o{ item_option_groups : "used by"
  option_groups ||--|{ options : contains
  restaurants ||--o{ orders : receives
  orders ||--|{ order_items : contains
  order_items ||--o{ order_item_options : "chosen"
  orders ||--o{ order_events : "moves through"
  orders ||--o| deliveries : "delivered by"
  couriers ||--o{ deliveries : rides
  orders ||--o{ payments : "paid by"
  orders ||--o| ratings : "rated"
  coupons ||--o{ orders : "applied to"
  restaurants ||--o{ restaurant_offers : runs
  delivery_zones ||--o{ restaurants : "serves"
```

## Tables

| Table | Key columns | Notes / indexes |
| --- | --- | --- |
| `users` | `id, name, phone (unique, E.164), role ('customer'\|'partner'\|'courier'\|'ops'), created_at` | Phone is the identity. |
| `otp_requests` | `id, phone, code_hash, expires_at, attempts, created_at, ip` | Index `(phone, created_at desc)` for the 3-per-minute limit; purge after 24 h. |
| `addresses` | `id, user_id, label, district, street, details, location geography(Point), short_code` | GiST on `location`. |
| `restaurants` | `id, slug unique, name_ar/en, tagline_ar/en, cuisine_id, price_level, prep_minutes, location geography(Point), hours jsonb, paused bool, auto_accept_sec, brand_bg, brand_fg, rating_avg, rating_count, tags text[]` | GiST on `location`; `hours` = per-weekday open/close incl. past-midnight. |
| `delivery_zones` | `id, restaurant_id, area geography(Polygon), min_order, base_fee, per_km_fee` | `ST_Contains(area, address.location)` decides deliverability (`OUT_OF_ZONE`). |
| `cuisines` | `id text, name_ar/en, sort` | |
| `restaurant_staff` | `restaurant_id, user_id, role ('owner'\|'cashier')` | PK `(restaurant_id, user_id)`. |
| `menu_categories` | `id, restaurant_id, name_ar/en, sort` | |
| `menu_items` | `id, restaurant_id, category_id, name_ar/en, desc_ar/en, price, image_url, popular, available, sort, deleted_at` | Index `(restaurant_id, category_id, sort)`; trigram on names for search. |
| `option_groups` | `id, restaurant_id, name_ar/en, min_select, max_select` | |
| `options` | `id, group_id, name_ar/en, price, available, sort` | |
| `item_option_groups` | `item_id, group_id, sort` | PK `(item_id, group_id)`. |
| `restaurant_offers` | `id, restaurant_id, kind ('item_percent'\|'free_item'\|'free_first_delivery'), item_id, value, min_subtotal, label_ar/en, active` | Offers applied without a code; in the mock the three rules are hard-coded in `src/mock/server.ts`. |
| `favorites` | `user_id, restaurant_id, created_at` | PK `(user_id, restaurant_id)`. |
| `coupons` | `id, code citext unique, kind ('percent'\|'fixed'\|'free_delivery'), value, max_discount, min_subtotal, starts_at, ends_at, per_user_limit, total_limit, uses, restaurant_id null` | |
| `orders` | `id, number unique ('SF-'+seq), user_id, restaurant_id, address snapshot (jsonb), status, subtotal, delivery_fee, service_fee, discount, tip, total, vat, coupon_id, prep_minutes, eta_at, reject_reason, created_at, updated_at` | Indexes `(restaurant_id, status, created_at desc)` for the board, `(user_id, created_at desc)`. Partial index `WHERE status IN ('placed','preparing','ready','picked_up')`. |
| `order_items` | `id, order_id, item_id, name_ar/en, unit_price, qty, line_total, note` | Snapshot of names/prices at order time. |
| `order_item_options` | `order_item_id, option_id, name_ar/en, price` | Snapshot. |
| `order_events` | `id bigserial, order_id, status, actor_id, at, meta jsonb` | The `timeline`; feeds analytics (prep time, acceptance time). |
| `couriers` | `id (= users.id), vehicle, plate, rating_avg null, status ('offline'\|'idle'\|'busy')` | Live position lives in **Redis GEO**, not Postgres. |
| `deliveries` | `id, order_id unique, courier_id, assigned_at, picked_up_at, delivered_at, route geography(LineString), distance_m` | |
| `payments` | `id, order_id, provider, method, status ('authorised'\|'captured'\|'voided'\|'refunded'\|'cash_pending'\|'cash_collected'), amount, provider_ref unique, created_at` | Capture on `delivered`, void on reject/cancel. |
| `ratings` | `order_id PK, restaurant_score, courier_score, comment, created_at` | Trigger updates `restaurants.rating_avg/count`. |

## Hot paths

- **Restaurant list for a location**: `SELECT … FROM restaurants r JOIN delivery_zones z ON … WHERE ST_Contains(z.area, $point)` then distance/fee via a cached route-length lookup (H3 res-8 cell pair → metres, TTL 1 day in Redis).
- **Partner board**: partial index on active statuses; pushes via WebSocket on every `order_events` insert (Postgres `LISTEN/NOTIFY` → gateway).
- **Courier location**: `GEOADD couriers:{city} lng lat courier_id` every 5 s; the order channel publishes to the customer; positions older than 60 s mark the courier offline.
- **Stats**: `daily_restaurant_stats` materialised view refreshed every 5 minutes (revenue, orders, avg accept → ready).

## Seeding

`apps/sufra/src/mock/data/cuisines.json` (menus, option groups) and `restaurants.json` (12 restaurants)
are the seed source; `src/mock/seed.ts` shows how order history and the live board orders are generated
for staging.

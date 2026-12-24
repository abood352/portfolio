# Dar — database schema

PostgreSQL 16 + **PostGIS** (listing points, district polygons, map-viewport queries).
Money `bigint` whole SAR; bilingual text as `_ar`/`_en` columns; ids `uuid` unless noted.

```mermaid
erDiagram
  cities ||--o{ districts : contains
  districts ||--o{ listings : "located in"
  agencies ||--o{ agents : employs
  users ||--o| agents : "is a"
  agencies ||--o{ listings : publishes
  listings ||--o{ listing_features : has
  listings ||--o{ listing_media : shows
  listings ||--o{ price_changes : "price history"
  listings ||--o{ viewings : "booked for"
  users ||--o{ viewings : books
  users ||--o{ favorites : likes
  listings ||--o{ favorites : "liked in"
  users ||--o{ saved_searches : saves
  listings ||--o{ listing_views_daily : counted
  districts ||--o{ district_prices : "median by month"
```

## Tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `cities` | `id text pk` (`riyadh`), `name_ar`, `name_en` | |
| `districts` | `id text pk`, `city_id fk`, `name_ar`, `name_en`, `boundary geometry(MultiPolygon, 4326)`, `centroid geometry(Point)` | Boundaries from municipal / national-address data |
| `district_prices` | `district_id`, `month date`, `sale_per_m2`, `land_per_m2`, `rent_per_m2_year`, `sample_size` | Monthly medians from closed deals + active listings; feeds `marketDelta` and the wizard's suggested price |
| `users` | `id`, `name`, `phone`, `national_id_hash bytea unique`, `national_id_masked`, `role` (`seeker`/`agent`), `created_at` | Full ID never stored in clear (PDPL); hash = HMAC-SHA256 with a KMS key |
| `agencies` | `id`, `name_ar`, `name_en`, `fal_licence unique`, `fal_expires_at`, `city_id`, `rating numeric(2,1)`, `colors text[2]` | FAL licence checked with REGA on onboarding and nightly |
| `agents` | `user_id pk fk`, `agency_id fk`, `display_name_ar/en`, `active` | |
| `listings` | `id`, `ref text unique` (`DR-30122`), `agency_id`, `purpose`, `type`, `city_id`, `district_id`, `location geometry(Point, 4326)`, `price bigint`, `rent_payments smallint[]`, `area int`, `land_area int`, `bedrooms`, `bathrooms`, `living_rooms`, `floor`, `floors`, `age`, `facing`, `street_width`, `title_ar/en`, `description_ar/en`, `ad_licence text unique`, `ad_licence_expires_at`, `featured`, `status` (`draft`/`active`/`sold`/`rented`/`expired`), `views int`, `leads int`, `created_at`, `updated_at`, `deleted_at` (soft delete, so a delete can be undone) | `CHECK (purpose = 'sale' OR type <> 'land')`; GIST index on `location`; B-tree `(city_id, purpose, status, price)` |
| `listing_features` | `listing_id`, `feature` (enum) | pk (`listing_id`, `feature`) |
| `listing_media` | `id`, `listing_id`, `kind` (`photo`/`plan`/`video`/`tour`), `url`, `sort`, `alt_ar/en` | R2 / Images |
| `price_changes` | `id`, `listing_id`, `price`, `at` | Written by a trigger on `listings.price` |
| `viewings` | `id`, `listing_id`, `agency_id`, `seeker_id`, `date date`, `slot time`, `proposed_date`, `proposed_slot`, `note`, `status`, `created_at`, `updated_at` | Partial unique index `(agency_id, date, slot) WHERE status IN ('requested','proposed','confirmed')` makes double-booking impossible; another on `(listing_id, seeker_id)` for open statuses (`ALREADY_BOOKED`) |
| `viewing_events` | `id`, `viewing_id`, `from_status`, `to_status`, `actor_id`, `at` | Audit trail and notifications |
| `favorites` | `user_id`, `listing_id`, `created_at` | pk (`user_id`, `listing_id`) |
| `saved_searches` | `id`, `user_id`, `name`, `query jsonb`, `alerts bool`, `last_alert_at`, `last_seen_at`, `created_at` | ≤ 10 per user (checked in the service) |
| `listing_views_daily` | `listing_id`, `day`, `views`, `leads` | Rolled up from events; drives the agent chart |

## Key queries

```sql
-- map viewport ("search this area"), with filters
SELECT id, ST_Y(location) AS lat, ST_X(location) AS lng, price, purpose, type
FROM listings
WHERE status = 'active' AND deleted_at IS NULL AND city_id = $1 AND purpose = $2
  AND location && ST_MakeEnvelope($3, $4, $5, $6, 4326)
  AND ($7::text[] IS NULL OR type = ANY($7));

-- price vs. district median (marketDelta)
SELECT l.id, round((l.price::numeric / l.area / p.sale_per_m2 - 1) * 100) AS market_delta
FROM listings l
JOIN LATERAL (SELECT * FROM district_prices WHERE district_id = l.district_id ORDER BY month DESC LIMIT 1) p ON true;

-- new matches per saved search (alerts job and the badge)
SELECT s.id, count(l.*) AS new_count
FROM saved_searches s JOIN listings l ON l.created_at > coalesce(s.last_seen_at, s.created_at) AND l.status = 'active' AND l.deleted_at IS NULL
  AND l.city_id = s.query->>'city' AND l.purpose = s.query->>'purpose'
WHERE s.alerts GROUP BY s.id;
```

The mock keeps a simplified version in localStorage (`src/mock/seed.ts`, `Db` interface): `listings`, `users`,
`viewings`, `favorites`, `searches`, short-lived `nafath` requests, deleted listings (`trash`) and the
agencies that removed the sample data (`cleared`). The seed has 81 listings in 20 districts of 3 cities,
6 brokerages, 2 demo users, 9 viewings, 3 favourites and 1 saved search, all invented.

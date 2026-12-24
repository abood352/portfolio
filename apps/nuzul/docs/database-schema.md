# Nuzul — database schema

PostgreSQL 16. Money `integer` whole SAR; bilingual text as `_ar`/`_en` columns; ids `uuid` unless noted;
stay dates are `date` (local Saudi calendar), never timestamps.

```mermaid
erDiagram
  users ||--o| hosts : "may be"
  hosts ||--o{ units : owns
  destinations ||--o{ units : "located in"
  units ||--o{ unit_amenities : has
  units ||--o{ unit_media : shows
  units ||--o{ unit_prices : "custom price on"
  units ||--o{ unit_blocks : "closed on"
  units ||--o{ bookings : "booked for"
  users ||--o{ bookings : makes
  bookings ||--|{ booking_nights : "holds"
  bookings ||--o{ payments : "paid by"
  bookings ||--o{ booking_events : "moves through"
  bookings ||--o| reviews : "reviewed in"
  users ||--o{ favorites : saves
  coupons ||--o{ bookings : "applied to"
```

## Tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | `id`, `name`, `phone unique` (E.164), `role` (`guest`/`host`), `created_at` | Phone OTP sign-in |
| `hosts` | `user_id pk fk`, `display_name`, `superhost bool`, `response_mins`, `payout_iban` (encrypted), `joined_at` | Payout details stored encrypted (KMS) |
| `destinations` | `id text pk` (`alula`), `name_ar/en`, `blurb_ar/en`, `sort` | |
| `units` | `id`, `slug unique`, `host_id`, `destination_id`, `area_ar/en`, `category`, `title_ar/en`, `description_ar/en`, `guests`, `bedrooms`, `beds`, `baths`, `pool` (`private`/`shared`/null), `audience`, `check_in time`, `check_out time`, `min_nights`, `events`, `pets`, `weekday_price`, `weekend_price`, `cleaning_fee`, `deposit`, `policy`, `instant_book`, `licence` (tourism licence), `rating numeric(3,2)`, `reviews_count`, `location geography(Point)`, `status`, `created_at` | `CHECK (weekend_price >= weekday_price)` |
| `unit_amenities` | `unit_id`, `amenity` (enum) | pk (`unit_id`, `amenity`) |
| `unit_media` | `id`, `unit_id`, `kind` (`photo`/`video`), `url`, `sort`, `alt_ar/en` | R2 / Images |
| `unit_prices` | `unit_id`, `night date`, `price` | pk (`unit_id`, `night`); host overrides |
| `unit_blocks` | `unit_id`, `night date`, `reason` | pk (`unit_id`, `night`) |
| `bookings` | `id`, `code unique` (`NZ-…`), `unit_id`, `guest_id` (null for external), `external bool`, `guest_name`, `guest_phone`, `paid`, `check_in date`, `check_out date`, `guests`, `status`, `subtotal`, `discount`, `coupon_code`, `coupon_amount`, `cleaning`, `vat`, `total`, `deposit`, `payment_method`, `note`, `access_code` (encrypted), `refund`, `expires_at` (pending requests: +24 h), `created_at` | `CHECK (check_out > check_in)` |
| `booking_nights` | `booking_id`, `unit_id`, `night date`, `price`, `weekend bool`, `active bool` | **Unique (`unit_id`, `night`) WHERE `active`** — the database itself refuses a double booking; `active` turns false on cancel/decline |
| `payments` | `id`, `booking_id`, `provider` (`moyasar`/`tabby`/`applepay`), `provider_ref`, `kind` (`authorize`/`capture`/`refund`/`void`), `amount`, `status`, `created_at` | Idempotent on `provider_ref` |
| `booking_events` | `id`, `booking_id`, `from_status`, `to_status`, `actor_id`, `at` | Audit + notifications |
| `reviews` | `id`, `booking_id unique`, `unit_id`, `rating smallint`, `cleanliness/accuracy/location/value smallint`, `text` (nullable), `created_at` | One per completed booking; may be stars only |
| `favorites` | `user_id`, `unit_id`, `created_at` | pk (`user_id`, `unit_id`) |
| `coupons` | `code pk`, `kind` (`fixed`/`percent`), `value`, `cap`, `valid_from`, `valid_to`, `max_uses`, `used` | |
| `peak_dates` | `night date pk` | National Day, Founding Day, Eid windows |

## Key queries

```sql
-- availability for a stay: no active night and no block in [check_in, check_out)
SELECT u.*
FROM units u
WHERE u.destination_id = $1 AND u.guests >= $2 AND u.min_nights <= ($4::date - $3::date)
  AND NOT EXISTS (SELECT 1 FROM booking_nights n WHERE n.unit_id = u.id AND n.active AND n.night >= $3 AND n.night < $4)
  AND NOT EXISTS (SELECT 1 FROM unit_blocks b WHERE b.unit_id = u.id AND b.night >= $3 AND b.night < $4);

-- nightly price for a date (custom > peak > weekend > weekday)
SELECT COALESCE(p.price,
  CASE WHEN pk.night IS NOT NULL THEN round(u.weekend_price * 1.2, -1)
       WHEN extract(dow FROM d) IN (4, 5) THEN u.weekend_price
       ELSE u.weekday_price END) AS price
FROM units u CROSS JOIN generate_series($2::date, $3::date - 1, '1 day') d
LEFT JOIN unit_prices p ON p.unit_id = u.id AND p.night = d
LEFT JOIN peak_dates pk ON pk.night = d
WHERE u.id = $1;
```

Booking creation inserts the `booking_nights` rows in the same transaction as the booking: if any night
is taken the unique index fails and the API answers `409 DATES_TAKEN`.

The mock keeps a simpler shape in localStorage (`src/mock/seed.ts`, `Db` interface): `units` (with
`custom` prices and `blocked` nights), `hosts`, `users`, `bookings`, `reviews`, `favorites`, `otps`, `seq`.
Destinations, coupons (`NUZUL50`, `SUMMER10`) and peak dates are constants in code; there are no payment,
media or location records.

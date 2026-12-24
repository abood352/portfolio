# Sada — database schema

PostgreSQL 16 (recommendation). **Money is stored as integer halalas** (`bigint`, 1 SAR = 100) and converted to SAR with
two decimals at the API edge, so VAT, fee and refund sums are exact. Bilingual text as `_ar`/`_en` columns; ids `uuid`
unless noted; every event instant is a `timestamptz` shown in `Asia/Riyadh`; money and personal data stay in a Saudi region (PDPL).
Ticket prices are stored **VAT-inclusive**, exactly as the API shows them.

```mermaid
erDiagram
  organizers ||--o{ users : "staff"
  organizers ||--o{ events : produces
  venues ||--o{ sections : has
  sections ||--o{ seat_rows : has
  seat_rows ||--o{ seats : has
  venues ||--o{ events : hosts
  events ||--o{ price_tiers : "priced by"
  events ||--o{ event_seats : "claims on"
  seats ||--o{ event_seats : "claimed as"
  events ||--o{ event_zone_stock : "standing stock"
  users ||--o{ holds : takes
  events ||--o{ holds : "held on"
  holds ||--o{ hold_seats : contains
  event_seats ||--o| hold_seats : "reserved by"
  users ||--o{ orders : places
  events ||--o{ orders : "sold for"
  holds ||--o| orders : "paid from"
  promo_codes ||--o{ orders : "discounts"
  orders ||--o{ order_items : contains
  order_items ||--|| tickets : "becomes"
  event_seats ||--o| tickets : "seat of"
  tickets ||--o{ ticket_transfers : "moved by"
  tickets ||--o{ qr_secrets : "signed with"
  tickets ||--o{ scans : "scanned as"
  events ||--o{ scans : "checked in at"
  events ||--o{ queue_entries : "queued for"
  users ||--o{ queue_entries : waits
  orders ||--o{ refunds : "reversed by"
  orders ||--o{ payments : "paid by"
  refunds ||--o{ payments : "paid back by"
  users ||--o{ audit_log : "acts in"
```

## Tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | `id`, `name`, `phone unique` (E.164), `role` (`fan`/`organizer`), `organizer_id` null, `id_last4` char(4) null, `created_at` | Phone OTP sign-in (codes live in Redis, not here); only the **last 4** of the national ID is kept for named tickets, full ID verification is a Nafath result stored as a hash |
| `organizers` | `id`, `name_ar/en`, `cr_number`, `vat_number`, `payout_iban`, `status` | The company that produces events; an `organizer` user belongs to exactly one |
| `venues` | `id`, `slug`, `name_ar/en`, `city`, `kind` (`stadium`/`theatre`/`arena`/`open_air`), `address_ar/en`, `gates text[]`, `viewbox int[2]`, `focal jsonb` | Physical venue, reused by many events |
| `sections` | `id` (text, e.g. `orc`), `venue_id`, `name_ar/en`, `kind` (`seats`/`ga`), `level`, `price_tier smallint` (1..4), `audience` (`families`/`any`), `gate`, `rank int`, `svg_path`, `label_x/y`, `capacity` | `rank` is the best-available tiebreaker (lower is better); `ga` sections are standing zones with only a capacity. **Unique (`venue_id`, `id`)** |
| `seat_rows` | `id`, `section_id`, `label` (`A`…), `row_idx`, `seat_count`, `col_offset numeric` | Row geometry; the generated seat numbers are `1..seat_count` |
| `seats` | `id`, `section_id`, `row_id`, `n`, `idx` (position in the section's seat order), `is_wheelchair`, `is_companion` | Materialised from the row definitions when a venue is created (the mock generates them on demand). **Unique (`section_id`, `idx`)** and (`row_id`, `n`). The API seat ref is `<section_id>.<row label>-<n>` |
| `events` | `id`, `slug unique`, `venue_id`, `organizer_id`, `title_ar/en`, `category`, `starts_at`, `doors_at`, `duration_min`, `age_rule`, `languages text[]`, `status` (`on_sale`/`coming_soon`/`cancelled`/`paused`), `on_sale_at`, `hot bool`, `max_per_order` (6), `service_fee_bps` (500), `refund_cutoff_hours` (48), `description_ar/en`, `palette text[2]` | **Stored status only**: `sold_out` and `coming_soon → on_sale` are derived (`on_sale_at <= now()`, free seats = 0) like the mock's `statusOf` |
| `price_tiers` | `event_id`, `tier smallint` (1..4), `name_ar/en`, `price bigint` (halalas, VAT incl.) | **pk (`event_id`, `tier`)**; `price = 0` means that class is not sold. A section is priced through its `price_tier` |
| `event_seats` | `id`, `event_id`, `seat_id`, `state` (`held`/`sold`/`released`), `claimed_at`, `released_at` | **The inventory, as claims.** A seat that is free has *no* active row. See the partial unique index below |
| `event_zone_stock` | `event_id`, `section_id`, `capacity`, `sold`, `held` | Standing zones: counters with `CHECK (sold + held <= capacity)`; row-locked on update |
| `holds` | `id`, `event_id`, `user_id`, `group` (`adults`/`families`), `status` (`active`/`consumed`/`released`/`expired`), `zone_section_id` null, `zone_qty` null, `created_at`, `expires_at` | 8 minutes (`expires_at = now() + interval '8 minutes'`). **Unique (`user_id`, `event_id`) WHERE `status = 'active'`**: a re-hold releases the previous one |
| `hold_seats` | `hold_id`, `event_seat_id`, `tier smallint`, `unit_price bigint` | pk (`hold_id`, `event_seat_id`); the price snapshot used by the quote |
| `orders` | `id`, `code unique` (`SO-…`, from a sequence), `user_id`, `event_id`, `hold_id`, `status` (`paid`/`refunded`), `group`, `payment_method` (`mada`/`applepay`/`visa`), `promo_code` null, `contact_phone`, `subtotal`, `discount`, `fee`, `fee_vat`, `total`, `vat_included` (all bigint halalas), `created_at` | `CHECK (total = subtotal - discount + fee + fee_vat)`. Prices are copied from the tiers at checkout, never read back |
| `order_items` | `id`, `order_id`, `tier smallint`, `unit_price bigint`, `event_seat_id` null, `zone_section_id` null | One row per ticket; exactly one of the seat or the zone is set |
| `tickets` | `id`, `code unique` (`SD-XXXXXXXX`), `order_item_id unique`, `event_id`, `owner_id`, `holder_name`, `holder_id_last4`, `event_seat_id` null, `section_id`, `tier`, `status` (`valid`/`used`/`refunded`), `used_at`, `transferred_from` null, `created_at` | The named admission. A pending transfer does not change `status` (the ticket stays `valid`; the pending `ticket_transfers` row is the only marker). `owner_id` changes on a transfer, `order_items`/`orders` keep the buyer. `code` is the typed fallback and changes on a transfer |
| `ticket_transfers` | `id`, `ticket_id`, `from_user_id`, `to_phone`, `to_name`, `status` (`pending`/`accepted`/`declined`/`cancelled`), `created_at`, `resolved_at` | **Unique (`ticket_id`) WHERE `status = 'pending'`**: one pending transfer per ticket. The recipient is addressed by phone and need not have an account yet |
| `qr_secrets` | `ticket_id`, `version int`, `secret bytea` (wrapped by KMS), `created_at`, `revoked_at` | One active secret per ticket (**unique (`ticket_id`) WHERE `revoked_at IS NULL`**); a transfer revokes it and creates version + 1, so the old QR stops verifying. The QR is `SD1.<ticketId>.<30 s window>.<HMAC-SHA256(secret, ticketId|window)[:6]>` |
| `scans` | `id`, `event_id`, `ticket_id` null, `gate`, `result` (`valid`/`already_used`/`wrong_gate`/`wrong_event`/`invalid`/`expired_qr`/`refunded`), `scanned_at`, `scanner_device_id`, `staff_user_id`, `offline bool`, `payload_hash` | Append-only log of every scan, including failures (the mock keeps the last 400). Only `valid` flips `tickets.status` |
| `queue_entries` | `id`, `event_id`, `user_id`, `ticket_no bigint` (sequence per event), `joined_at`, `admitted_at`, `window_ends_at`, `status` (`waiting`/`admitted`/`used`/`expired`) | **Unique (`event_id`, `user_id`) WHERE `status IN ('waiting','admitted')`**. In production the live queue sits in Redis and this table is the audit/fairness record |
| `promo_codes` | `code pk`, `kind` (`percent`/`fixed`), `value int`, `cap bigint` null, `category` null, `organizer_id` null, `valid_from`, `valid_until`, `max_uses`, `used` | `SADA10` = percent 10, cap 15000; `FAN25` = fixed 2500 with `category = 'football'` (the mock keeps these as constants in `pricing.ts`) |
| `refunds` | `id`, `order_id unique`, `amount bigint`, `fee_retained bigint`, `reason`, `created_by`, `created_at` | `amount = orders.subtotal - orders.discount` and `fee_retained = fee + fee_vat` (the service fee is non-refundable) for a normal refund inside the 48 h window; for a **cancelled event** (any time) `amount = orders.total`, `fee_retained = 0`, `reason = 'event_cancelled'` (the mock stores it as `refund.reason`). One full refund per order, all-or-nothing and by the buyer only (the mock has no partial refunds) |
| `payments` | `id`, `order_id`, `refund_id` null, `kind` (`charge`/`refund`), `amount bigint`, `status` (`succeeded`/`declined`/`failed`), `provider` (`moyasar`/`hyperpay`/`applepay`), `provider_ref`, `idempotency_key unique`, `created_at` | **Ledger, append-only**: never updated or deleted; a mistake is a compensating row |
| `audit_log` | `id`, `actor_id`, `actor_role`, `action`, `entity`, `entity_id`, `meta jsonb`, `ip`, `at` | Transfers, refunds, event pauses, manual check-ins, every read of identity data (PDPL) |

## Key constraints

```sql
-- THE rule: a seat can have at most ONE active claim (held or sold) per event.
-- Free seats have no active row; released claims stay as history.
CREATE UNIQUE INDEX event_seats_one_active
  ON event_seats (event_id, seat_id) WHERE state IN ('held', 'sold');

-- one active hold per fan per event: a re-hold replaces the old one (done in one transaction)
CREATE UNIQUE INDEX holds_one_active
  ON holds (user_id, event_id) WHERE status = 'active';

-- one pending transfer per ticket; one live QR secret per ticket
CREATE UNIQUE INDEX transfers_one_pending ON ticket_transfers (ticket_id) WHERE status = 'pending';
CREATE UNIQUE INDEX qr_secret_one_live    ON qr_secrets (ticket_id) WHERE revoked_at IS NULL;

-- standing zones never oversell
ALTER TABLE event_zone_stock ADD CHECK (sold >= 0 AND held >= 0 AND sold + held <= capacity);

-- a ticket is either seated or standing, and a seated ticket owns exactly one claim
ALTER TABLE order_items ADD CHECK ((event_seat_id IS NULL) <> (zone_section_id IS NULL));
ALTER TABLE tickets ADD CONSTRAINT tickets_seat_uq UNIQUE (event_seat_id);

-- money adds up, in halalas
ALTER TABLE orders ADD CHECK (total = subtotal - discount + fee + fee_vat AND discount >= 0 AND discount <= subtotal);

-- the ledger and the scan log are append-only
CREATE FUNCTION append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END $$;
CREATE TRIGGER payments_no_update BEFORE UPDATE OR DELETE ON payments FOR EACH ROW EXECUTE FUNCTION append_only();
CREATE TRIGGER scans_no_update    BEFORE UPDATE OR DELETE ON scans    FOR EACH ROW EXECUTE FUNCTION append_only();
REVOKE UPDATE, DELETE, TRUNCATE ON payments, scans FROM app_role;

-- a retried payment request or re-delivered webhook cannot charge twice
ALTER TABLE payments ADD CONSTRAINT payments_idem_uq UNIQUE (idempotency_key);
```

**Claiming seats (hold).** The unique index makes the claim itself the lock: one statement either gets every seat or rolls back.

```sql
BEGIN;
-- 1. lazily release lapsed holds on these seats, so an expired hold never blocks a fan
UPDATE event_seats es SET state = 'released', released_at = now()
FROM hold_seats hs JOIN holds h ON h.id = hs.hold_id
WHERE hs.event_seat_id = es.id AND es.state = 'held' AND h.expires_at <= now()
  AND es.event_id = $1 AND es.seat_id = ANY($2);
-- 2. replace this fan's previous hold (releases its claims first)
-- 3. claim: seats are inserted in sorted order so two overlapping requests cannot deadlock
INSERT INTO event_seats (event_id, seat_id, state)
SELECT $1, s, 'held' FROM unnest($2::uuid[]) AS s ORDER BY s
ON CONFLICT (event_id, seat_id) WHERE state IN ('held', 'sold') DO NOTHING
RETURNING id, seat_id;
-- fewer rows than requested -> ROLLBACK and answer 409 SEAT_TAKEN with the missing refs
COMMIT;
```

**Hold expiry job.** A BullMQ job every few seconds marks `holds.status = 'expired'` and releases their `event_seats` (and
decrements `event_zone_stock.held`) in batches with `FOR UPDATE SKIP LOCKED`, so several workers never fight over the same rows:

```sql
WITH due AS (
  SELECT id FROM holds WHERE status = 'active' AND expires_at <= now()
  ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED
), gone AS (UPDATE holds SET status = 'expired' WHERE id IN (SELECT id FROM due) RETURNING id)
UPDATE event_seats es SET state = 'released', released_at = now()
FROM hold_seats hs WHERE hs.hold_id IN (SELECT id FROM gone) AND hs.event_seat_id = es.id AND es.state = 'held';
```

Reads never trust the job alone: availability counts a held claim only while `holds.expires_at > now()` (the mock does the same by ignoring lapsed
holds on every read). Paying converts the claim (`held → sold`), marks the hold `consumed`, and writes the order, items, tickets, `qr_secrets` and the
`payments` ledger row in **one transaction**; a refund turns the claims `sold → released`, tickets `refunded`, and adds the refund and a compensating ledger row.

**Why row-level locking or `SKIP LOCKED` is needed.** The mock is a single-threaded JavaScript object: a request reads the sold bitsets and writes them back in the same tick,
so two requests can never interleave. A real API has many concurrent requests and an on-sale is a thundering herd on the *same* few best seats. A plain
"read the free seats, then update them" races and sells a seat twice. The unique index is the correctness guarantee (the loser gets `23505` →
`SEAT_TAKEN`); `SELECT … FOR UPDATE SKIP LOCKED` is the throughput tool: best-available picks candidate seats with `FOR UPDATE SKIP LOCKED` so parallel requests
get *different* adjacent runs instead of queueing on one, and the expiry job and queue admission use it the same way. Standing zones lock the single
`event_zone_stock` row (`FOR UPDATE`) before incrementing `held`.

## Key queries

```sql
-- best available: the longest adjacent runs of free, usable seats, best price class and rows first ($1 event, $2 count, $3 'adults'|'families', $4 accessible)
WITH free AS (
  SELECT s.id, s.section_id, r.id AS row_id, r.row_idx, r.seat_count, s.n, sec.rank,
         s.n - row_number() OVER (PARTITION BY r.id ORDER BY s.n) AS island          -- consecutive seats share an island id
  FROM seats s
  JOIN seat_rows r ON r.id = s.row_id
  JOIN sections sec ON sec.id = s.section_id AND sec.kind = 'seats'
  JOIN events e ON e.id = $1 AND e.venue_id = sec.venue_id
  JOIN price_tiers pt ON pt.event_id = e.id AND pt.tier = sec.price_tier AND pt.price > 0
  WHERE (sec.audience = 'any' OR $3 = 'families')
    AND ($4 OR NOT s.is_wheelchair)                                                -- wheelchair spaces only on request
    AND NOT EXISTS (SELECT 1 FROM event_seats es
                    WHERE es.event_id = e.id AND es.seat_id = s.id AND es.state IN ('held', 'sold'))
), runs AS (
  SELECT section_id, row_idx, seat_count, rank, island,
         min(n) AS first_n, max(n) AS last_n, array_agg(id ORDER BY n) AS seat_ids
  FROM free GROUP BY section_id, row_idx, seat_count, rank, island
  HAVING count(*) >= $2
)
SELECT section_id, row_idx,
       -- the window of $2 seats closest to the middle of the row, clamped to the run
       greatest(first_n, least(last_n - $2 + 1, ((seat_count - $2) / 2)::int + 1)) AS start_n,
       rank * 1000 + row_idx * 20
         + abs(greatest(first_n, least(last_n - $2 + 1, ((seat_count - $2) / 2)::int + 1)) - 1 + ($2 - 1) / 2.0 - (seat_count - 1) / 2.0) AS score
FROM runs
ORDER BY score LIMIT 1;
-- no row -> fall back to a split across two neighbouring rows (service code), or 409 NO_ADJACENT_SEATS.
-- The orphan-seat penalty and the wheelchair-companion rule are applied in the service, as in src/api/seats.ts.

-- section sell-through heat-map for the organizer ($1 event): sold / held / capacity per section
SELECT sec.id AS section_id, sec.capacity,
       count(*) FILTER (WHERE es.state = 'sold')                                 AS sold,
       count(*) FILTER (WHERE es.state = 'held' AND h.expires_at > now())        AS held,
       round(100.0 * count(*) FILTER (WHERE es.state = 'sold') / sec.capacity, 1) AS pct_sold
FROM events e
JOIN sections sec ON sec.venue_id = e.venue_id AND sec.kind = 'seats'
JOIN seats s ON s.section_id = sec.id
LEFT JOIN event_seats es ON es.seat_id = s.id AND es.event_id = e.id AND es.state IN ('held', 'sold')
LEFT JOIN hold_seats hs ON hs.event_seat_id = es.id
LEFT JOIN holds h ON h.id = hs.hold_id
WHERE e.id = $1
GROUP BY sec.id, sec.capacity
UNION ALL                                                                         -- standing zones
SELECT z.section_id, z.capacity, z.sold, z.held, round(100.0 * z.sold / z.capacity, 1)
FROM event_zone_stock z WHERE z.event_id = $1
ORDER BY section_id;

-- door check-ins per gate vs tickets sold for that gate ($1 event)
SELECT sec.gate,
       count(*) FILTER (WHERE t.status = 'used')                 AS checked_in,
       count(*) FILTER (WHERE t.status IN ('valid', 'used'))     AS expected,
       max(t.used_at)                                            AS last_scan
FROM tickets t
JOIN sections sec ON sec.id = t.section_id
JOIN events e ON e.id = t.event_id AND e.venue_id = sec.venue_id
WHERE t.event_id = $1
GROUP BY sec.gate ORDER BY sec.gate;
-- rejected scans per gate: SELECT gate, result, count(*) FROM scans WHERE event_id = $1 AND result <> 'valid' GROUP BY 1, 2;
```

## How the mock mirrors it

The mock keeps the same shape in localStorage (`pf-db:sada`, `src/mock/seed.ts`, `Db` interface), refreshed by `seededOn`:

| Real | Mock |
| --- | --- |
| `venues`/`sections`/`seat_rows`/`seats` | **Not stored**: generated deterministically by `src/api/venues.ts`, shared by the UI and the server. A seat's `idx` is its bit position |
| `event_seats` with `state = 'sold'` | `inv[eventId].sold[sectionId]`: **one hex bitset per section** (`src/api/bits.ts`; seat `i` is bit `i & 3` of hex digit `i >> 2`), so 6,000 seats are about 1.5 KB. Standing zones are a count in `inv[eventId].ga[sectionId]` |
| `event_seats` with `state = 'held'`, `holds`, `hold_seats` | `holds[]` (`seats` as refs, `ga`, `group`, `expiresAt`). Held seats are **derived on every read** from non-lapsed holds (a `held` state is never stored, never written to the bitsets); lapsed holds are swept on writes. A fan has at most one hold per event, and at most 12 seats per event across non-refunded orders plus the new hold (no schema column; a service check in `POST /holds`) |
| `events`, `price_tiers` | `events[]` (`EventRecord`: `prices` is the four class prices; `palette` is stored but the current poster art does not use it; the status is stored and `statusOf` derives `sold_out` / `on_sale`) |
| `orders`, `order_items`, `tickets` | `orders[]` (`ticketIds`, `lines`, totals in SAR, `refund: { amount, at, reason? }`) and `tickets[]` (`seat` ref, `ownerId`, `code`, `status`: only `valid` / `used` / `refunded`). Sales go through `recordSale` in `seed.ts`, which throws if a seat is already sold |
| `ticket_transfers` | `transfers[]` |
| `qr_secrets` | None: the QR signature is a small hash of `ticketId | code | window`, so changing `tickets.code` on a transfer rotates it |
| `scans` | `scans[]` capped at 400, plus `checkinBase[eventId][gate]` for check-ins that happened "before" the demo (both seeded histories count only after the doors open) |
| `queue_entries` | `queue[]` (`ticket`, `joinedAt`, `startPos`; the position is computed from elapsed time) |
| `users`, OTP | `users[]`, `otps[]` (code is always `1234`) |
| `promo_codes`, `refunds`, `payments`, `audit_log`, `organizers` | Constants in `pricing.ts` and `ORGANIZERS` in `seed.ts`; the refund is a `refund: { amount, at }` field on the order; there is no ledger or audit trail |
| Organizer guest list (no table in this schema) | A separate localStorage key, `sada-guests`, written by the page itself (`src/pages/organizer/Guests.tsx`), outside the mock server |
| `orders.code` sequence | `seq` counter (`SO-<10400 + seq>`; the seed starts it high and skips numbers between demo orders) |

Payments, refunds, the one-time code, QR verification and the queue are all simulated by this mock.

`refreshDemo()` rebuilds the events, demo accounts and their orders when the Riyadh day changes and re-applies visitors' sold seats onto the fresh bitsets,
which is the mock's version of a migration. One difference to keep in mind: the mock's single bitset write is atomic by construction; the schema above
gets the same guarantee from `event_seats_one_active`.

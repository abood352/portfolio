# Mawid — database schema

PostgreSQL 16 (recommendation). Money `numeric(10,2)` SAR; bilingual text as `_ar`/`_en` columns; ids `uuid` unless
noted; appointments are stored as one `starts_at timestamptz` (the API splits it into the clinic-local Riyadh `date` +
`time` the frontend uses). Health data stays in a Saudi region (PDPL).

```mermaid
erDiagram
  users ||--o{ family_members : "books for"
  clinics ||--o{ clinic_insurers : accepts
  clinics ||--o{ doctors : employs
  clinics ||--o{ users : "reception staff of"
  doctors ||--o{ doctor_schedules : "works"
  doctors ||--o{ schedule_blocks : "off during"
  doctors ||--o{ appointments : sees
  family_members |o--o{ appointments : "patient in"
  users |o--o{ appointments : "booked by"
  appointments ||--o{ appointment_events : "moves through"
  appointments ||--o{ payments : "paid by"
  appointments ||--o| reviews : "reviewed in"
  appointments ||--o| queue_tickets : "queued as"
  doctors ||--o{ reviews : receives
```

## Tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `users` | `id`, `name`, `phone unique` (E.164), `role` (`patient`/`reception`), `clinic_id` (reception only), `created_at` | Phone OTP sign-in; `CHECK (role = 'reception' = (clinic_id IS NOT NULL))` |
| `family_members` | `id`, `user_id`, `name`, `relation` (`self`/`child`/`parent`/`spouse`), `birth_year` (nullable), `gender` (nullable), `deleted_at` | One `self` per user; at most 10 per user; soft delete keeps history |
| `clinics` | `id`, `name_ar/en`, `city`, `district_ar/en`, `rating`, `palette text[2]`, `location geography(Point)`, `status` | |
| `clinic_insurers` | `clinic_id`, `insurer` (`bupa`/`tawuniya`/`medgulf`/`alrajhi_takaful`) | pk (`clinic_id`, `insurer`); self-pay is always accepted |
| `doctors` | `id`, `slug unique`, `clinic_id`, `name_ar/en`, `gender`, `title_ar/en`, `specialty` (enum), `years`, `fee`, `video_fee` (null = no video), `languages text[]`, `about_ar/en`, `rating numeric(2,1)`, `reviews_count`, `status` | Rating and count are maintained by the review insert |
| `doctor_schedules` | `doctor_id`, `weekday smallint` (0 = Sunday), `opens time`, `closes time`, `slot_minutes` (20) | pk (`doctor_id`, `weekday`); a missing weekday is a day off |
| `schedule_blocks` | `id`, `clinic_id`, `doctor_id`, `during tstzrange`, `reason`, `created_by` | Reception time off; the mock stores `date` + `from`/`to` |
| `appointments` | `id`, `code unique` (`MW-…`), `user_id` (nullable), `member_id` (nullable), `patient_name`, `doctor_id`, `clinic_id`, `starts_at timestamptz`, `ends_at timestamptz`, `visit_type` (`clinic`/`video`), `reason`, `status`, `fee`, `vat`, `copay`, `total`, `payment_method`, `insurer`, `approval_no`, `cancel_reason`, `rescheduled_from timestamptz`, `contact_phone`, `created_at` | `status` ∈ `booked`, `checked_in`, `in_progress`, `completed`, `cancelled`, `no_show`; `ends_at = starts_at + 20 min`; phone and walk-in bookings made at the desk have no account, so `user_id` and `member_id` are null and `contact_phone` may be empty |
| `appointment_events` | `id`, `appointment_id`, `from_status`, `to_status`, `actor_id`, `at`, `meta jsonb` | Audit trail (`checked_in_at` and `started_at` are derived from it, or denormalised on `appointments`) |
| `queue_tickets` | `id`, `appointment_id unique`, `clinic_id`, `day date`, `number int`, `issued_at`, `called_at` | **Unique (`clinic_id`, `day`, `number`)**; the number is issued at check-in |
| `payments` | `id`, `appointment_id`, `provider` (`moyasar`/`applepay`/`nphies`/`cash`), `provider_ref`, `kind` (`authorize`/`capture`/`refund`/`void`/`claim`), `amount`, `status`, `created_at` | Idempotent on `provider_ref`; insurance rows hold the NPHIES approval |
| `reviews` | `id`, `appointment_id unique`, `doctor_id`, `rating smallint` (1–5), `text`, `created_at` | One per completed appointment |
| `otps` | `request_id`, `phone`, `code_hash`, `expires_at`, `attempts` | Or Redis keys with a TTL |

## Key constraints

```sql
-- double booking is impossible: one live appointment per doctor per start time
CREATE UNIQUE INDEX appointments_doctor_slot_uq
  ON appointments (doctor_id, starts_at)
  WHERE status IN ('booked', 'checked_in', 'in_progress');

-- a patient (family member) cannot be in two places at once
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE appointments ADD CONSTRAINT member_not_busy
  EXCLUDE USING gist (member_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
  WHERE (status IN ('booked', 'checked_in', 'in_progress'));

-- reception blocks cannot overlap for the same doctor
ALTER TABLE schedule_blocks ADD CONSTRAINT block_no_overlap
  EXCLUDE USING gist (doctor_id WITH =, during WITH &&);

CHECK (ends_at = starts_at + interval '20 minutes')
CHECK (copay = 0 OR payment_method = 'insurance')
```

The API maps the unique violation to `409 SLOT_TAKEN` and the exclusion violation to `409 MEMBER_BUSY`. A cancelled,
completed or no-show appointment leaves both indexes, so cancelling frees the slot at once. Prayer breaks, working
hours and blocks are not constraints: the slot generator never offers them and the booking handler re-checks them.

## Key queries

```sql
-- free slots for a doctor on a day ($1 doctor, $2 date in Asia/Riyadh)
SELECT s.starts_at
FROM doctor_schedules ds
CROSS JOIN LATERAL generate_series(
  ($2::date + ds.opens) AT TIME ZONE 'Asia/Riyadh',
  ($2::date + ds.closes - interval '20 minutes') AT TIME ZONE 'Asia/Riyadh',
  interval '20 minutes') AS s(starts_at)
WHERE ds.doctor_id = $1 AND ds.weekday = extract(dow FROM $2::date)
  AND s.starts_at > now()
  AND NOT EXISTS (SELECT 1 FROM prayer_breaks p                       -- computed per city and date, cached
                  WHERE p.city = $3 AND p.day = $2::date
                    AND tstzrange(s.starts_at, s.starts_at + interval '20 minutes') && p.during)
  AND NOT EXISTS (SELECT 1 FROM schedule_blocks b
                  WHERE b.doctor_id = $1 AND b.during && tstzrange(s.starts_at, s.starts_at + interval '20 minutes'))
  AND NOT EXISTS (SELECT 1 FROM appointments a
                  WHERE a.doctor_id = $1 AND a.starts_at = s.starts_at
                    AND a.status IN ('booked', 'checked_in', 'in_progress'))
ORDER BY s.starts_at;

-- today's queue position for an appointment ($1): the same doctor's checked-in tickets up to and including mine
SELECT count(*) AS position, count(*) * 12 AS wait_minutes
FROM queue_tickets t
JOIN appointments a ON a.id = t.appointment_id AND a.status = 'checked_in'
WHERE a.doctor_id = (SELECT doctor_id FROM appointments WHERE id = $1)
  AND t.day = (now() AT TIME ZONE 'Asia/Riyadh')::date
  AND t.number <= (SELECT number FROM queue_tickets WHERE appointment_id = $1);

-- clinic no-show rate over the last 7 days ($1 clinic)
SELECT round(count(*) FILTER (WHERE status = 'no_show')::numeric
           / NULLIF(count(*) FILTER (WHERE status IN ('completed', 'no_show')), 0), 2) AS no_show_rate
FROM appointments
WHERE clinic_id = $1
  AND starts_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Riyadh') - interval '6 days';
```

Booking inserts the appointment (and its first `appointment_events` row) in one transaction; the indexes above decide
races. Check-in inserts the `queue_tickets` row with `number = coalesce(max(number), 0) + 1` for the clinic and day
inside the same transaction (or from a per-clinic-day sequence).

The mock keeps the same shape in localStorage (`pf-db:mawid`, `src/mock/seed.ts`, `Db` interface): `users`, `members`
(= `family_members`), `clinics`, `doctors` (with the weekday `schedule` inline), `appointments` (payment, queue number and
timestamps inline; a desk booking has `userId = 'u-ext'` and its patient only inside the appointment), `reviews`, `blocks` (`date` + `from`/`to`), `otps`, a `seq` counter for `MW-` codes, and `busy`,
a compact `doctorId → date → HH:MM[]` of other patients' booked times so the seed does not need thousands of rows,
and `seedDate`, the day the data was seeded (an older database is reseeded on load).
Availability is always computed, never stored.

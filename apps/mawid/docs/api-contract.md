# Mawid — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it
(`src/mock/server.ts`). Switch the frontend to the real API with:

```bash
# apps/mawid/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.mawid.example/api/v1
```

Endpoint paths live only in `src/api/services.ts`; wire types in `src/api/types.ts`; the clinic maths
(slots, prayer breaks, copay, VAT, cancel rule, `.ics`) in `src/api/clinic.ts`, shared by the UI preview and the server.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8. Timestamps (`createdAt`, `checkedInAt`, `startedAt`, review `at` on appointments) ISO-8601 UTC. **Appointment dates are clinic-local Riyadh dates `YYYY-MM-DD` and times local `HH:MM`** (UTC+3, no DST); they are never converted. |
| Money | SAR. Fees are whole riyals; `vat` and `total` may carry two decimals (`172.5`). |
| Localised text | `L = { ar, en }` |
| Auth | `Authorization: Bearer <JWT>` with claims `sub`, `role` (`patient` \| `reception`), `name`, `exp`. A reception user also has a `clinicId` and only ever sees that clinic. |
| Pagination | `page`, `limit` (max 100) → `{ items, page, limit, total, pages }`; `page` is clamped into range |
| Errors | `{ "error": { "code", "message", "details"? } }`. `details` maps a field to a code (`REQUIRED`, `INVALID`, `PAST`, `TOO_FAR`, `CLOSED`, `PRAYER`, `NO_VIDEO`, `NOT_ACCEPTED`, `TOO_LONG`, `RANGE`, `NOT_TODAY`, `FUTURE`, …); the UI translates codes. `401` clears the session, `403` = wrong role. |

### Error codes

| HTTP | `code` | When |
| --- | --- | --- |
| 401 | `UNAUTHENTICATED` | No/invalid token, or the user no longer exists |
| 401 | `OTP_INVALID` | Wrong one-time code (`details: { code: INVALID }`) |
| 403 | `FORBIDDEN` | Wrong role (patient on a reception route and vice versa) |
| 404 | `ROUTE_NOT_FOUND` | Unknown path or unknown reception action |
| 404 | `OTP_NOT_FOUND` | Unknown `requestId` |
| 404 | `DOCTOR_NOT_FOUND` | Unknown doctor id/slug, or (blocks) a doctor of another clinic |
| 404 | `APPOINTMENT_NOT_FOUND` | Unknown id/code, or not yours / not your clinic's |
| 404 | `MEMBER_NOT_FOUND` | Unknown family member |
| 404 | `BLOCK_NOT_FOUND` | Unknown block, or another clinic's |
| 409 | `SLOT_TAKEN` | The slot was booked by someone else |
| 409 | `MEMBER_BUSY` | The same patient already has a live appointment at that date and time |
| 409 | `INVALID_STATE` | Cancel/reschedule of an appointment that is not `booked` |
| 409 | `TOO_LATE` | Cancel/reschedule less than 2 hours before the start |
| 409 | `NOT_COMPLETED` / `ALREADY_REVIEWED` | Review of a visit that is not completed / already reviewed |
| 409 | `NOT_IN_QUEUE` | Queue position of an appointment that is not checked in today |
| 409 | `INVALID_TRANSITION` | Reception action not allowed from the current status (`details.status`, plus `NOT_TODAY`, `VIDEO` or `FUTURE`) |
| 409 | `MEMBER_LIMIT` | More than 10 family members |
| 409 | `CANNOT_DELETE_SELF` | Removing the `self` member |
| 409 | `MEMBER_HAS_APPOINTMENTS` | Removing a member with a live appointment |
| 410 | `OTP_EXPIRED` | Code older than 5 minutes |
| 422 | `VALIDATION` | Field errors in `details` |
| 422 | `INSURER_NOT_ACCEPTED` | The clinic does not accept the chosen insurer (`{ insurer: NOT_ACCEPTED }`) |
| 429 | `RATE_LIMITED` | 3 codes requested within a minute for one phone |
| 429 | `OTP_LOCKED` | 5 wrong tries |

The client also raises `NETWORK` (status 0) when the API is unreachable.

### Shared shapes

```ts
City = 'riyadh' | 'jeddah' | 'dammam'
SpecialtyId = 'family' | 'dental' | 'pediatrics' | 'dermatology' | 'cardiology' | 'ophthalmology' | 'obgyn' | 'orthopedics'
Insurer = 'bupa' | 'tawuniya' | 'medgulf' | 'alrajhi_takaful' | 'none'
Language = 'ar' | 'en' | 'ur' | 'tl'
VisitType = 'clinic' | 'video'
PayMethod = 'insurance' | 'mada' | 'applepay' | 'cash'
Relation = 'self' | 'child' | 'parent' | 'spouse'
AppointmentStatus = 'booked' | 'checked_in' | 'in_progress' | 'completed' | 'cancelled' | 'no_show'
ReceptionAction = 'check_in' | 'start' | 'complete' | 'no_show'

Specialty = { id, name: L, icon }
Clinic = { id, name: L, city, district: L, rating, insurers: Insurer[] /* 'none' (self-pay) is always accepted */, palette: [a, b] }
ClinicRef = { id, name, city, district, palette }
Schedule = { [weekday 0=Sun..6=Sat]: [start 'HH:MM', end 'HH:MM'] }   // a missing weekday is a day off
DoctorSummary = { id, slug, name: L, gender, title: L, specialty, years, rating, reviews, fee, videoFee: number|null,
  languages: Language[], nextAvailable: 'YYYY-MM-DDTHH:MM'|null /* next 14 days */, clinic: ClinicRef }
DoctorDetail = DoctorSummary & { about: L /* may be empty strings */, schedule: Schedule, clinic: Clinic }
Review = { id, doctorId, name, rating, text: L /* may be empty strings */, at: 'YYYY-MM-DD' }
FamilyMember = { id, name, relation, birthYear?, gender? }   // both absent for new accounts' `self` member and desk bookings
Slot = { time, available, reason?: 'past'|'taken'|'prayer'|'closed' }
SlotsResponse = { date, open: boolean /* false = doctor does not work that weekday, slots is [] */, slots: Slot[] }
Quote = { doctorId, type, payment, insurer?, fee, vat, copay, total }
Appointment = { id, code /* MW-48153 */, doctor: { id, slug, name, title, specialty, gender }, clinic: ClinicRef,
  patient: FamilyMember, contactPhone /* '' if none */, date, time, type, reason,
  payment: { method, insurer?, approval? /* AP-1234567 */, fee, vat, copay, total },
  status, queueNumber: number|null /* set at check-in, per clinic per day */, cancelReason: string|null, createdAt,
  rescheduledFrom?: { date, time }, review: { rating, text, at }|null, checkedInAt: string|null, startedAt: string|null }
QueueInfo = { position, waitMinutes, nowServing: number|null }
Block = { id, clinicId, doctorId, date, from, to }
ClinicDay = { date, clinic: Clinic, doctors: DoctorSummary[], appointments: Appointment[], blocks: Block[] }
ClinicStats = { today: { total, [status]?: number }, week: { date, booked, noShow }[7], noShowRate /* 0..1 */, avgWaitMinutes }
User = { id, name, phone /* +9665… */, role: 'patient'|'reception', clinicId: string|null, createdAt }
```

## Slot rules (`src/api/clinic.ts`)

- **Working week.** Sunday–Thursday; some doctors also Saturday; Friday is closed (the demo clinic `c1` is
  the one exception, opening Friday 16:00–22:00 so the reception timeline is never empty). Each doctor's hours
  are their `schedule`; a day without hours returns `open: false` and no slots.
- **Slots are 20 minutes** (`SLOT_MINUTES`), generated from the opening time while the whole slot fits before closing.
- **Prayer breaks.** A slot that overlaps a window is unavailable with `reason: 'prayer'`:
  Dhuhr `12:00–12:40`, Asr `15:20–15:50`, Maghrib `17:50–18:20`. The windows are fixed and approximate; production
  should compute real prayer times per city and date (e.g. an Umm al-Qura based service) and cache them.
- **Reason precedence** for an unavailable slot: `past` (start <= now) → `prayer` → `closed` (inside a reception block) → `taken`.
- **Blocks** are reception time-off ranges per doctor per date; slots overlapping one are `closed`. Creating a block
  does not cancel existing appointments; it reports how many it overlaps (`conflicts`).
- **Booking window.** Today up to 60 days ahead (`date: PAST` / `TOO_FAR`); `nextAvailable` looks 14 days ahead.
- **Cancel / reschedule** is allowed only while `status = booked` and at least **2 hours** before the start
  (`CANCEL_HOURS`); later calls fail with `409 TOO_LATE`.
- **Fees.** Insurance: `copay = min(100, round(fee × 20%))`, no VAT, `total = copay`. Cash, mada and Apple Pay:
  `vat = fee × 15%` (2 decimals), `total = fee + vat`. A video visit uses `videoFee` (a doctor without one has `videoFee: null`).
  Insurance bookings get an `approval` number (`AP-…`).

## Identity (phone + one-time code)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `POST /auth/otp` | `{ phone }` Saudi mobile (`05…`, `+9665…`, `009665…`, spaces/dashes ignored) | `{ requestId, expiresIn: 300, isNew, devCode? /* mock only, 1234 */ }` | 422 `VALIDATION {phone: INVALID}` · 429 `RATE_LIMITED` |
| `POST /auth/verify` | `{ requestId, code, name? }` (`name` required for new accounts) | `{ token, user }`; a new account is a `patient` with a `self` member | 404 `OTP_NOT_FOUND` · 410 `OTP_EXPIRED` · 429 `OTP_LOCKED` · 401 `OTP_INVALID` · 422 `{name: REQUIRED}` |
| `GET /auth/me` | — | `User` | 401 |
| `POST /auth/logout` | — | `null` | 401 |

## Directory (public)

| Method & path | Query / body | Response | Errors |
| --- | --- | --- | --- |
| `GET /specialties` | — | `(Specialty & { doctors })[]` | |
| `GET /clinics` | — | `Clinic[]` | |
| `GET /doctors` | `city, specialty, gender, type=video, insurer, language, q, sort, page, limit (12)` | `Page<DoctorSummary>` | |
| `GET /doctors/:id` | — (`:id` may be the slug) | `DoctorDetail` | 404 `DOCTOR_NOT_FOUND` |
| `GET /doctors/:id/slots` | `date` (default today), `exceptAppt?` (ignores that appointment's own slot, used when rescheduling) | `SlotsResponse` | 422 `{date: INVALID}` · 404 |
| `GET /doctors/:id/reviews` | `page` (6 per page) | `Page<Review>` | 404 |
| `POST /quote` | `{ doctorId, type, payment, insurer? }` | `Quote` | 404 · 422 `{type: INVALID\|NO_VIDEO}` · 422 `{payment: INVALID}` · 422 `{insurer: REQUIRED}` · 422 `INSURER_NOT_ACCEPTED` |

- `q` is split into words; each must appear in the doctor's name, specialty, clinic, district or city. Matching is
  Arabic-friendly (diacritics and tatweel dropped; alef, ta marbuta, ya and waw-hamza unified).
- `insurer` filters to clinics that accept it (`none` is ignored); `type=video` keeps doctors with a `videoFee`.
- `sort`: `recommended` (`rating × log10(reviews + 10)`, default) · `rating` · `fee_asc` · `soonest` (by `nextAvailable`).

## Family members (role `patient`)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `GET /me/members` | — | `FamilyMember[]` | |
| `POST /me/members` | `{ name (2–60), relation: child\|parent\|spouse, birthYear (1920–this year), gender }` | `FamilyMember` | 422 `VALIDATION` with `details` per field (`INVALID`) · 409 `MEMBER_LIMIT` (10) |
| `DELETE /me/members/:id` | — | `null` | 404 `MEMBER_NOT_FOUND` · 409 `CANNOT_DELETE_SELF` · 409 `MEMBER_HAS_APPOINTMENTS` |

## Appointments (patient)

| Method & path | Body | Response | Errors |
| --- | --- | --- | --- |
| `POST /appointments` | `{ doctorId, memberId, date, time, type, reason? (≤300), payment, insurer? }` | `Appointment` (`booked`) | 404 · 422 `VALIDATION` (`memberId REQUIRED`, `type`, `reason TOO_LONG`, `payment`, `insurer`, `date INVALID\|PAST\|TOO_FAR\|CLOSED`, `time INVALID\|PAST\|PRAYER\|CLOSED`) · 422 `INSURER_NOT_ACCEPTED` · 409 `SLOT_TAKEN` · 409 `MEMBER_BUSY` |
| `GET /appointments` | — | `Appointment[]`, newest first | |
| `GET /appointments/:id` | — (`:id` may be the `MW-` code; also readable by reception of the same clinic) | `Appointment` | 404 `APPOINTMENT_NOT_FOUND` |
| `POST /appointments/:id/reschedule` | `{ date, time }` | `Appointment` with `rescheduledFrom` | 409 `INVALID_STATE` · 409 `TOO_LATE` · 422 / 409 as for booking |
| `POST /appointments/:id/cancel` | `{ reason? (≤200) }` | `Appointment` (`cancelled`, `cancelReason`) | 409 `INVALID_STATE` · 409 `TOO_LATE` · 422 `{reason: TOO_LONG}` |
| `POST /appointments/:id/review` | `{ rating 1–5, text? (≤500) }` | `Appointment` (with `review`); also adds a doctor review and updates the doctor's rating | 409 `NOT_COMPLETED` · 409 `ALREADY_REVIEWED` · 422 `{rating: RANGE}` · 422 `{text: TOO_LONG}` |
| `GET /appointments/:id/queue` | — | `QueueInfo` | 409 `NOT_IN_QUEUE` · 404 |

- Booking validates in this order: doctor → member (must be the caller's) → visit type → reason → payment/insurer → slot → member free.
  The slot is re-checked on the server, so two patients racing for the same slot get one `409 SLOT_TAKEN`.
- Queue: `position` = checked-in appointments of the same doctor that day with a queue number up to and including
  yours; `waitMinutes = position × 12`; `nowServing` = that doctor's highest queue number currently `in_progress`
  (queue numbers themselves are issued per clinic per day).
- Payment is simulated: no card is charged and no insurer is contacted; the approval number is generated by the mock.
- The `.ics` calendar file is generated client-side from the appointment (`icsFor`): 20-minute event, floating local
  time, a reminder one hour before. No endpoint is needed.

### Appointment lifecycle

```mermaid
stateDiagram-v2
  [*] --> booked: patient books (slot reserved)
  booked --> booked: patient reschedules (2 h or more before)
  booked --> cancelled: patient cancels (2 h or more before)
  booked --> checked_in: reception checks in (today, clinic visit), queue number issued
  [*] --> booked: reception books by phone or at the desk
  [*] --> checked_in: walk-in booked and checked in at once (today)
  booked --> no_show: reception marks no-show (today or past)
  checked_in --> in_progress: reception starts the visit
  checked_in --> no_show: reception marks no-show
  in_progress --> completed: reception completes
  completed --> completed: patient reviews once
  cancelled --> [*]
  no_show --> [*]
  completed --> [*]
```

A cancelled appointment frees its slot; `booked`, `checked_in` and `in_progress` hold it. Statuses only change through
the calls above: nothing auto-completes or auto-marks no-shows.

## Reception (role `reception`, one clinic)

| Method & path | Body / query | Response | Errors |
| --- | --- | --- | --- |
| `GET /clinic/today` | `date?` (default today) | `ClinicDay`: the clinic, its doctors, that day's appointments by time, that day's blocks | 403 · 422 `{date: INVALID}` |
| `POST /clinic/appointments` | `{ doctorId, name (2–60), phone? (`05…`), date, time, reason? (≤300), checkIn? }` | `Appointment`: a clinic visit paid by `cash` (fee + VAT). With `checkIn` and `date` today it is `checked_in` with a queue number, otherwise `booked` | 403 · 404 `DOCTOR_NOT_FOUND` · 422 `{name\|phone: INVALID}` · 422 `{reason: TOO_LONG}` · 422 slot errors as for booking · 409 `SLOT_TAKEN` |
| `POST /clinic/appointments/:id/:action` | `:action` = `check_in` \| `start` \| `complete` \| `no_show` | `Appointment` | 403 · 404 `APPOINTMENT_NOT_FOUND` · 404 `ROUTE_NOT_FOUND` (unknown action) · 409 `INVALID_TRANSITION` |
| `GET /clinic/stats` | — | `ClinicStats` | 403 |
| `GET /clinic/blocks` | — | `Block[]` from today on, by date and time | 403 |
| `POST /clinic/blocks` | `{ doctorId, date (today or later), from, to }` (`from` < `to`) | `Block & { conflicts }` — booked appointments overlapping the range | 404 `DOCTOR_NOT_FOUND` (not this clinic's) · 422 `{date: INVALID}` · 422 `{from: INVALID}` |
| `DELETE /clinic/blocks/:id` | — | `null` | 404 `BLOCK_NOT_FOUND` |

Action rules (`INVALID_TRANSITION` carries `details.status`, plus the reason code where relevant):

| Action | From | Also requires | Effect |
| --- | --- | --- | --- |
| `check_in` | `booked` | the appointment is today (`NOT_TODAY`) and a clinic visit (`VIDEO`) | `checked_in`, `queueNumber` = last number of the day + 1, `checkedInAt` |
| `start` | `checked_in` | — | `in_progress`, `startedAt` |
| `complete` | `in_progress` | — | `completed` |
| `no_show` | `booked`, `checked_in` | not in the future (`FUTURE`) | `no_show` |

`ClinicStats`: `today` counts today's appointments by status plus `total`; `week` is the last 7 days (today included)
with `booked` (not cancelled) and `noShow`; `noShowRate` = no-shows ÷ (completed + no-shows) over those 7 days,
rounded to 2 decimals; `avgWaitMinutes` = mean of `startedAt − checkedInAt` over visits that have both, in whole minutes.

## Realtime

Not required: the reception day polls every 10 s, stats every 15 s and blocks every 20 s; a patient's appointment
detail polls every 10 s, the list every 20 s and the queue position every 5 s while checked in. Production can push
`appointment.updated` and `queue.updated` over server-sent events and keep polling as the fallback.

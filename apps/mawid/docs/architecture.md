# Mawid — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| App | React 19 + TypeScript + Vite, hash routing, served at `/projects/mawid/` | Static hosting; every search, doctor and appointment is a shareable URL |
| Shared core | `@pf/core`: service layer with `VITE_USE_MOCK`, query cache (stale-while-revalidate, polling, invalidation), i18n, theme, lazy pages, mock server | Same plumbing as the other projects |
| Search | URL-driven: `/doctors?specialty=&city=&gender=&type=video&insurer=&language=&q=&sort=&page=` is the single source of truth; filters write the URL, the page reads it | Back button, reload and shared links all work; Arabic-friendly text matching |
| Clinic rules | `src/api/clinic.ts` — 20-minute slots, prayer breaks, copay, VAT, the 2-hour cancel rule, `.ics` — imported by the UI and the mock | The preview a patient sees and the server's answer can't disagree |
| Booking | A 4-step wizard (who → time → pay → review) at `/book?step=n`; the draft (`mawid-booking`: specialty, doctor, date, time, visit type, member) persists in localStorage and survives reloads; steps that aren't reachable yet redirect back | Pick once, never lose progress; the server re-validates everything |
| Slots | Day strip + slot grid; prayer, taken, closed and past slots are shown disabled with the reason | Patients understand why a time is missing |
| Family | Book for yourself, a child, a parent or a spouse; one place to manage members | Saudi households book for others constantly |
| Appointment page | Status, check-in and queue position (polls every 5 s while checked in), reschedule, cancel (blocked inside 2 h), review, copy details, `.ics` export; check-in and queue shown as a paper-style slip; video visits state that the call link is not enabled in the demo | The day-of experience in one screen |
| Reception | `/clinic` timeline per doctor with a now-line (refreshed each minute) and 10 s polling; actions check in / start / complete / no-show; `/clinic/schedule` for time-off blocks (with a conflict count); `/clinic/stats` for a one-line summary and a 7-day table with the no-show rate; phone / walk-in booking (optionally checked in at once), CSV export, a printable day sheet, and a WhatsApp reminder link with a prepared message (opens WhatsApp; the app sends nothing) | One screen to run the clinic |
| Imagery | Plain monograms: the doctor's initials on a neutral square, never photos or silhouettes | Zero image bytes, reads the same for every doctor |
| Type | Noto Kufi Arabic (600) headings, IBM Plex Sans Arabic (400/500/600) text, Arabic + Latin subsets, served as files | Both cover Arabic and Latin and stay clear at small sizes on phones |
| Visual style | White (or dark grey) surfaces, grey rules, one blue accent, status colours for status only; small radii (`src/styles/tokens.css`) | Reads like a reception desk tool |
| Perf | The Arabic home screen is prerendered and hydrated; its page chunk, the mock chunk and the two Arabic fonts it paints with are preloaded | The first screen is in the HTML before any data arrives |

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 + Redis + BullMQ**, containerised.

Why for clinic booking:

- **Availability is a uniqueness problem.** A partial unique index (`appointments (doctor_id, starts_at) WHERE status` is
  live) makes double booking impossible at the database level, and an exclusion constraint on member + `tstzrange` stops
  a patient from being in two places at once.
- **Slots are computed**, not stored: schedule − prayer breaks − blocks − live appointments, cached per doctor and day in Redis.
- **Time-based jobs** (BullMQ): reminders **24 h and 2 h before** by SMS/WhatsApp (the 2-hour one doubles as the cancel
  cut-off warning), mark long-past `booked` appointments as `no_show`, ask for a review after completion, expire
  unpaid card holds.
- One language end to end: `src/api/types.ts` becomes the shared DTO package.

| Concern | Production choice |
| --- | --- |
| Auth | Phone OTP via **Unifonic / Taqnyat** (Saudi sender ID); JWT access + rotating refresh token. **Nafath / Absher**-style national identity is a production option for verified accounts and for booking on behalf of dependants |
| Insurance | **NPHIES** eligibility check and prior approval at booking; the approval number is stored on the appointment (the mock invents `AP-…`) |
| Video visits | **Sehhaty / Seha Virtual Hospital**-style integration, or a licensed video provider, issuing a join link at the appointment time |
| Payments | **Moyasar** or **Tap** (mada, cards, **Apple Pay**) for self-pay; insurance patients pay the copay only; webhooks idempotent on provider ref |
| E-invoicing | **ZATCA Fatoora** simplified invoice per paid visit (VAT 15% on self-pay) |
| Notifications | SMS (Unifonic / Taqnyat), WhatsApp Business, **FCM** push; reminders from BullMQ |
| Compliance | **PDPL**: health data hosted in a Saudi region, explicit consent per purpose, minimal retention, encryption at rest (KMS), role-based access so reception sees only their clinic, an **audit log** of every read and change of an appointment (`appointment_events` plus access logs) |
| Prayer times | A prayer-time service per city and date (Umm al-Qura calendar) replacing the fixed windows in `clinic.ts` |
| Search | Postgres (trigram + Arabic normalisation) until the directory outgrows it; then OpenSearch |
| Observability | OpenTelemetry → Grafana; Sentry on web + API |

Alternative: **Laravel 11 + MySQL 8** with the same contract if the client team is PHP (the exclusion constraint then
becomes a locked check inside the booking transaction).

The diagrams below describe this proposed backend, not the running demo, which has no server: booking, payment,
insurance approval and queue updates are simulated in the browser.

## System diagram

```mermaid
flowchart LR
  subgraph Clients
    P["Patient web/app\n(this frontend)"]
    R["Reception dashboard\n(#/clinic)"]
  end
  P & R -- "REST /api/v1" --> API["NestJS API"]
  API --> PG[("PostgreSQL\nappointments · schedules · queue")]
  API --> RD[("Redis\nslot cache · queues")]
  RD --> WK["BullMQ workers\nreminders · no-shows · reviews"]
  API <--> NPH["NPHIES\neligibility · approval"]
  API <--> PAY["Moyasar / Tap · Apple Pay"]
  PAY -- webhooks --> API
  API --> VID["Sehhaty / Seha\nvideo visits"]
  WK --> MSG["Unifonic / Taqnyat SMS\nWhatsApp · FCM"]
  API --> ZATCA["ZATCA Fatoora"]
  API --> AUD[("Audit log\nPDPL")]
```

## Booking flow

```mermaid
sequenceDiagram
  participant U as Patient
  participant A as API
  participant N as NPHIES
  participant P as Payments
  participant W as Workers
  U->>A: GET /doctors/:id/slots?date
  A-->>U: slots (prayer, taken, closed, past marked)
  U->>A: POST /quote (type, payment, insurer)
  A-->>U: fee, VAT or copay, total
  U->>A: POST /appointments (Idempotency-Key)
  alt insurance
    A->>N: eligibility + approval
    N-->>A: approval number
  else self-pay
    A->>P: authorise (mada / Apple Pay)
  end
  A->>A: insert appointment (unique index + member exclusion)
  alt slot or member already taken
    A-->>U: 409 SLOT_TAKEN / MEMBER_BUSY
  else booked
    A-->>U: appointment (booked)
    W-->>U: reminder 24 h and 2 h before (SMS / WhatsApp)
  end
```

## Check-in and queue

```mermaid
sequenceDiagram
  participant U as Patient
  participant R as Reception
  participant A as API
  participant DB as PostgreSQL
  R->>A: POST /clinic/appointments/:id/check_in
  A->>DB: status booked → checked_in, next queue number for the clinic and day
  A-->>R: appointment with queueNumber
  loop every 5 s
    U->>A: GET /appointments/:id/queue
    A-->>U: position, waitMinutes, nowServing (for the same doctor)
  end
  R->>A: POST /clinic/appointments/:id/start
  A-->>U: status in_progress (next poll or push)
  R->>A: POST /clinic/appointments/:id/complete
  A->>DB: completed, event logged
  A-->>U: review prompt
```

Video visits are never checked in (`INVALID_TRANSITION`, `VIDEO`); in production the video provider would report join
and leave events that complete them.

## Moving from mock to real

1. Build the API to `docs/api-contract.md`; seed clinics, doctors and schedules from `src/mock/seed.ts`.
2. Keep `src/api/clinic.ts` as the single rules module on the server (or port it verbatim), replacing the fixed prayer
   windows with real prayer times.
3. Set `VITE_USE_MOCK=false`, `VITE_API_URL`, and add the API origin to the CSP `connect-src`.
4. Replace the mock OTP (`1234`) with a real SMS provider and drop `devCode` from the response.
5. Add real insurance eligibility (NPHIES), payment capture and the reminder jobs; the UI already shows
   approval numbers and the copay/VAT breakdown.
   Add a real video-call link (the video card only states that none is enabled).
6. Decide how video visits are completed (the mock offers no path from `booked` to `completed` for a video visit, only
   `no_show` or cancellation) and how status changes without reception are handled.

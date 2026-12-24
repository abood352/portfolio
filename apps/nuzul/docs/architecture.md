# Nuzul — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| App | React 19 + TypeScript + Vite, hash routing, served at `/projects/nuzul/` | Static hosting; every place, search and trip is a shareable URL |
| Shared core | `@pf/core`: service layer with `VITE_USE_MOCK`, query cache (stale-while-revalidate, polling, invalidation), i18n (now with plural forms), theme, lazy pages, mock server | Same plumbing as the other projects |
| Stay maths | `src/api/stay.ts` — weekend nights, peak dates, weekly discount, VAT, refunds — imported by the UI and the mock | The preview a guest sees and the server's quote can't disagree |
| Calendar | One `RangeCalendar` for search, the place page (nightly prices, booked nights, min stay) and the host (any range for bulk edits); Hijri months, roving-focus keyboard | One mental model across the product |
| Trip state | Dates + guests remembered (`nuzul-trip`) and carried in the URL from search to place to checkout | Pick dates once |
| Imagery | Procedural flat-colour SVG scenes per type (chalet + pool, rest house with a bait al-sha'ar tent and pitch, AlUla camp with rocks and fire, farm with palms, mountain or sea apartment) plus pool, majlis and bedroom views | Zero image bytes; the sky follows light/dark |
| Visual design | A classifieds board: paper background, olive accent, blue listing titles, flat surfaces, square corners; Tajawal text with Noto Kufi Arabic headings; `NightStrip` shows the rate for each day of the week | Places are easy to compare |
| Motion | CSS only: short colour transitions and a loading spinner | Reduced-motion respected |
| Perf | Prerendered + hydrated home, the home and mock-server chunks and two Arabic font files preloaded, other pages loaded on demand | Fast first paint on mid-range phones |

Everything behind the service layer is simulated in this build: the OTP (no SMS), mada / Apple Pay /
Tabby payments, the self check-in code and the data itself. The stack below is a proposal and is not built.

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 + Redis + BullMQ**, containerised.

Why for short-term rentals:

- **Availability is a uniqueness problem.** One row per booked night with a partial unique index
  (`booking_nights (unit_id, night) WHERE active`) makes double booking impossible at the database level,
  even with two guests paying at the same second.
- **Payments are two-step.** Requests authorise and only capture when the host accepts; instant bookings
  capture immediately. Refunds follow the policy table in `src/api/stay.ts`.
- **Time-based jobs** (BullMQ): expire unanswered requests after 24 h (void the authorisation), release the
  door code at 12:00 on arrival day, mark stays completed, ask for a review the next morning, return deposits.
- One language end to end: `src/api/types.ts` becomes the shared DTO package.

Alternative: **Laravel 11 + MySQL 8** with the same contract if the client team is PHP.

| Concern | Production choice |
| --- | --- |
| Auth | Phone OTP via **Unifonic / Taqnyat** (Saudi sender ID); JWT access + rotating refresh token |
| Payments | **Moyasar** (mada, cards, Apple Pay: authorise → capture/void), **Tabby** for split payments; webhooks idempotent on provider ref |
| Deposits | Card pre-authorisation at check-in, released after check-out (or captured on a damage claim) |
| Smart locks | Door codes from the lock vendor's API (e.g. Igloohome / TTLock) generated per booking, valid check-in → check-out |
| Licensing | Tourism licence number per unit, validated with the Ministry of Tourism / Saudi Tourism Authority systems |
| E-invoicing | **ZATCA Fatoora** simplified invoices per booking |
| Notifications | FCM / APNs push, SMS fallback, WhatsApp Business for arrival instructions |
| Search | Postgres until ~50k units; then OpenSearch with availability bitmaps per unit-month |
| Media | Cloudflare R2 + Images |
| Observability | OpenTelemetry → Grafana; Sentry on web + API |
| Hosting | API on Fly.io / Railway or a Saudi cloud region (PDPL data residency) |

## System diagram

```mermaid
flowchart LR
  subgraph Clients
    G["Guest web/app\n(this frontend)"]
    H["Host dashboard\n(#/host)"]
  end
  G & H -- "REST /api/v1" --> API["NestJS API"]
  API --> PG[("PostgreSQL\nunits · nights · bookings")]
  API --> RD[("Redis\ncache · queues")]
  RD --> WK["BullMQ workers\nexpire requests · door codes · reviews · deposits"]
  API <--> PAY["Moyasar · Tabby"]
  PAY -- webhooks --> API
  WK --> LOCK["Smart-lock API"]
  WK --> MSG["SMS · push · WhatsApp"]
  API --> ZATCA["ZATCA Fatoora"]
  API --> R2["R2 / Images"]
```

## Booking flow

```mermaid
sequenceDiagram
  participant G as Guest
  participant A as API
  participant P as Payments
  participant H as Host
  participant W as Workers
  G->>A: POST /quote (dates, guests, coupon)
  G->>A: POST /bookings (Idempotency-Key)
  A->>A: insert booking + booking_nights (unique per night)
  alt instant book
    A->>P: capture
    A-->>G: confirmed
  else request
    A->>P: authorise
    A-->>H: push "new request"
    W-->>A: expire after 24 h if unanswered (void)
    H->>A: POST /host/bookings/:id/accept
    A->>P: capture
    A-->>G: confirmed
  end
  W->>W: 12:00 on arrival day: create door code
  W-->>G: door code (app + SMS)
  W->>A: after check-out: completed, release deposit, ask for review
```

## Moving from mock to real

1. Build the API to `docs/api-contract.md`; seed destinations and units from `src/mock/seed.ts`.
2. Keep `src/api/stay.ts` as the single pricing module on the server (or port it verbatim).
3. Set `VITE_USE_MOCK=false`, `VITE_API_URL`, and add the API origin to the CSP `connect-src`.

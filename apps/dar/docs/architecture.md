# Dar — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| App | React 19 + TypeScript + Vite, hash routing, served at `/projects/dar/` | Static hosting, deep links and shareable searches work |
| Shared core | `@pf/core`: service layer with `VITE_USE_MOCK`, query cache (stale-while-revalidate, polling, invalidation), i18n, theme, lazy pages, mock server | Same plumbing as Raff and Sufra |
| Search state | The whole query (filters, sort, page, map box) lives in the URL | Back button, sharing and saved searches come free; a saved search is just its query |
| Map | Hand-drawn SVG city map: pan (drag, arrow keys), zoom (wheel, +/−), price pins sized in screen pixels, district highlight, "search this area", pin-drop picker for agents | No map SDK or key, ~2 KB gzipped, themed for dark mode |
| Imagery | Procedural SVG façades (Najdi crenellations, mashrabiya windows, palms), interiors and a generated floor plan per listing | Every listing has a gallery with zero image bytes |
| Saudi rules | Mortgage under SAMA loan-to-value (90% first home, 70% otherwise), 5% real-estate transaction tax with the first-home exemption up to SAR 1M, brokerage cap 2.5%, rent in 1/2/4 instalments, REGA ad licence and FAL brokerage licence on every listing, Hijri dates for viewings | What buyers in KSA actually check |
| Sign-in | Simulated national digital ID with number-matching (start → show number → poll) | Matches how Saudi users sign in to property services; labelled as a simulation |
| Motion | CSS + View Transitions: pin drop, card stagger, market-bar slide, tray spring, chart grow, phone "tap" pulse | Zero animation libraries; reduced-motion respected |
| Perf | Prerendered + hydrated home, route chunks preloaded, Arabic + Latin font subsets only | Fast first paint on mid-range phones |

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 / PostGIS + Redis + OpenSearch (optional)**, containerised.

Why for real estate:

- **PostGIS** answers the viewport query (`&&` on a GIST index) and district membership; district
  medians come from a monthly materialised view.
- Search stays in Postgres until the catalogue passes ~100k listings; then **OpenSearch** with a
  `geo_point` field takes over `/listings` and `/listings/pins`, and Postgres stays the source of truth.
- Viewing slots are protected by a **partial unique index**, so two seekers can't book the same agent
  time even under load.
- One language end to end: `src/api/types.ts` becomes the shared DTO package.

Alternative: **Laravel 11 + MySQL 8 spatial + Meilisearch** if the client team is PHP — same contract.

| Concern | Production choice |
| --- | --- |
| Identity | Nafath through an approved integrator (the API receives the verified name by callback); JWT access + rotating refresh token |
| Licensing | REGA: validate the advertising licence and the broker's FAL licence on publish and nightly; expire listings whose licence lapses |
| Rentals | Ejar for the actual lease contract once a rental is agreed |
| Maps | **MapLibre GL** + a tile provider (MapTiler / Stadia), same props as the SVG `CityMap`; district boundaries from municipal / national-address data |
| Media | Cloudflare R2 + Images (photos, floor plans), optional 360° tours |
| Notifications | FCM / APNs push + email for viewing updates and saved-search alerts; SMS (Unifonic / Taqnyat) for viewing reminders |
| Jobs | BullMQ: saved-search alerts, licence checks, reminder 2 h before a viewing, daily view roll-ups |
| Analytics | Listing views and leads as events → daily roll-up table for the agent dashboard |
| Observability | OpenTelemetry → Grafana; Sentry on web + API |
| Hosting | API on Fly.io / Railway or a Saudi cloud region (PDPL data residency) |

## System diagram

```mermaid
flowchart LR
  subgraph Clients
    S["Seeker web/app\n(this frontend)"]
    A["Agent dashboard\n(#/agent)"]
  end
  S & A -- "REST /api/v1" --> API["NestJS API"]
  API --> PG[("PostgreSQL + PostGIS\nlistings · viewings · users")]
  API --> RD[("Redis\ncache · queues")]
  API -. "> 100k listings" .-> OS[("OpenSearch\ngeo search")]
  RD --> WK["BullMQ workers\nalerts · licence checks · reminders"]
  API <--> ID["National digital ID\n(approved integrator)"]
  WK <--> REGA["REGA licences"]
  WK --> MSG["FCM push · email · SMS"]
  API --> R2["R2 / Images"]
```

## Viewing flow

```mermaid
sequenceDiagram
  participant S as Seeker
  participant API as API
  participant A as Agent
  participant W as Workers
  S->>API: GET /listings/:id/slots?date=…
  S->>API: POST /viewings {date, slot, note}
  API->>API: unique (agency, date, slot) → requested
  API-->>A: push "new viewing request"
  alt agent confirms
    A->>API: POST /agent/leads/:id/confirm
  else proposes another time
    A->>API: POST /agent/leads/:id/propose {date, slot}
    API-->>S: push "new time proposed"
    S->>API: POST /viewings/:id/accept-proposal
  end
  API-->>S: confirmed
  W-->>S: reminder 2 h before (SMS / push)
  A->>API: POST /agent/leads/:id/done
```

## Moving from mock to real

1. Build the API to `docs/api-contract.md` (swap `x,y` for `lat,lng` and the bbox order), seed from `src/mock/data/*.json`.
2. Replace `CityMap` internals with MapLibre (same props: districts, pins, active, onViewChange, onPick).
3. Point the sign-in page at the real identity flow; the screen already shows the number and polls.
4. Set `VITE_USE_MOCK=false`, `VITE_API_URL`, and add the API origin to the CSP `connect-src`.

# Sufra — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| App | React 19 + TypeScript + Vite, hash routing, served at `/projects/sufra/` | Static hosting, deep links work |
| Shared core | `@pf/core`: service layer with `VITE_USE_MOCK`, query cache with **polling** (`refetchMs`), optimistic updates, i18n, theme, lazy pages, mock server with **cross-tab sync** | Same plumbing as Raff, extended for realtime |
| Realtime (demo) | Mock DB in localStorage + `storage` event → every other tab refetches; live screens also poll | A restaurant tab and a customer tab see each other instantly, with no server |
| Two sessions in one browser | Tabs opened on `#/partner` use their own token key | Be the customer and the restaurant side by side |
| Maps | Schematic SVG district map (not real geography), street-routed paths, simulated courier marker eased with `requestAnimationFrame` | No map SDK or API key; themed |
| Imagery | No photos or illustrations: restaurants and menus are typeset like a printed listing, with price leaders | Nothing to load; readable on small screens |
| Motion | Short CSS transitions + View Transitions; WebAudio chime on the partner board | Zero animation libraries; reduced-motion respected |
| Perf | Prerendered + hydrated first screen, first-route and mock-server chunks preloaded, Noto Naskh Arabic 700 and IBM Plex Sans Arabic 400/600, Arabic + Latin subsets | Fast first paint on mid-range phones |

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 / PostGIS + Redis + a WebSocket gateway**, containerised.

Why for delivery:

- **PostGIS** answers "which restaurants deliver here?" (zone polygons) and stores routes; Redis **GEO** holds live courier positions that change every few seconds without touching Postgres.
- **NestJS Gateways (Socket.IO)** with the Redis adapter fan out `order.updated`, `order.created` and `courier.location` events across instances; REST stays the source of truth, polling is the fallback.
- **BullMQ** drives the order clock in production: auto-accept / escalation timers, dispatch retries, payment capture on delivery, SMS.
- One language end to end: `src/api/types.ts` becomes the shared DTO package.

Alternative: **Laravel 11 + Reverb (WebSockets) + MySQL 8 spatial** if the client team is PHP — same contract.

| Concern | Production choice |
| --- | --- |
| Auth | Phone OTP via **Unifonic / Taqnyat / Msegat** (Saudi sender ID), JWT access + rotating refresh token |
| Payments | **Moyasar / Tap / Checkout.com**: authorise at order, capture on delivery, void on reject; mada, cards, Apple Pay, STC Pay |
| Maps & routing | **MapLibre GL** + tile provider (MapTiler / Stadia) on the client; **OSRM** (self-hosted, Saudi OSM extract) or Mapbox Directions for route length & ETA; H3 cells for caching |
| Dispatch | In-house assignment (nearest idle courier by Redis `GEOSEARCH`, scored by ETA) or a 3PL fleet API via webhooks |
| Courier app | Separate React Native app sending location every 5 s (out of scope here) |
| Notifications | FCM / APNs push for order status, SMS fallback |
| E-invoicing | **ZATCA Fatoora** simplified invoices per order |
| Files | Cloudflare R2 + Images for menu photos |
| Observability | OpenTelemetry → Grafana; Sentry on web + API; per-restaurant SLA dashboards (accept time, prep time) |
| Hosting | API + gateway on Fly.io / Railway or a Saudi cloud region (PDPL data residency) |

## System diagram

```mermaid
flowchart LR
  subgraph Clients
    C["Customer web/app\n(this frontend)"]
    P["Restaurant tablet\n(#/partner)"]
    K["Courier app"]
  end
  C & P -- "REST /api/v1" --> API["NestJS API"]
  C & P -- "WebSocket" --> GW["Realtime gateway\n(Socket.IO + Redis adapter)"]
  K -- "location every 5 s" --> GW
  API --> PG[("PostgreSQL + PostGIS\nrestaurants · menus · orders")]
  API --> RD[("Redis\nGEO couriers · cache · queues")]
  GW <--> RD
  RD --> WK["BullMQ workers\nauto-accept · dispatch · capture · SMS"]
  API <--> PAY["Moyasar / Tap"]
  API --> ROUTE["OSRM routing"]
  WK --> SMS["Unifonic SMS · FCM push"]
  API --> ZATCA["ZATCA Fatoora"]
  PAY -- webhook --> API
```

## Order flow

```mermaid
sequenceDiagram
  participant C as Customer
  participant A as API
  participant R as Restaurant tablet
  participant Q as Workers
  participant D as Courier
  C->>A: POST /cart/quote (live while editing)
  C->>A: POST /orders (Idempotency-Key)
  A->>A: authorise payment, status = placed
  A-->>R: order.created (chime)
  A->>Q: schedule auto-accept / escalation
  R->>A: POST /partner/orders/:id/accept {prepMinutes}
  A-->>C: order.updated (preparing, ETA)
  A->>Q: dispatch courier (GEOSEARCH nearest idle)
  R->>A: POST /partner/orders/:id/ready
  D-->>A: picked up, location pings
  A-->>C: courier.location (map moves)
  D-->>A: delivered
  A->>A: capture payment, ZATCA invoice
  A-->>C: order.updated (delivered → rate)
```

In the mock, the restaurant tablet and customer are two browser tabs; `simulate()` in
`src/mock/server.ts` plays the workers' role (auto-accept, pickup, travel) on a 20× clock.

## Moving from mock to real

1. Build the API to `docs/api-contract.md` (swap `x,y` for `lat,lng`), seed from `src/mock/data/*.json`.
2. Replace `MapView` internals with MapLibre (same props: pins, route, courier progress).
3. Replace polling-only screens with a socket subscription in `@pf/core/react/query` (invalidate on events).
4. Set `VITE_USE_MOCK=false`, `VITE_API_URL`, and add the API + WebSocket origins to the CSP `connect-src`.

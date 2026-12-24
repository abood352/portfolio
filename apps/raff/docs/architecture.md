# Raff — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | React 19 + TypeScript, Vite 7 | Small runtime, fast builds, same stack as the portfolio |
| Routing | Hash router from `@pf/core` | Static hosting under `/projects/raff/` with no rewrite rules; deep links and back/forward work |
| Data | `@pf/core` query cache (stale-while-revalidate, invalidation, optimistic updates) | The part of TanStack Query this app needs |
| Service layer | `src/api/services.ts` → `@pf/core/http` | One place for every endpoint; `VITE_USE_MOCK` switches mock ↔ real API |
| Mock backend | `src/mock/server.ts` + JSON seed, localStorage persistence | Same routes, rules and error codes as the contract; artificial latency and failure injection |
| Styling | CSS Modules + design tokens, logical properties | RTL/LTR from one stylesheet; light/dark via `data-theme` |
| Motion | Short CSS transitions, View Transitions API | No animation library; disabled under `prefers-reduced-motion` |
| Imagery | Procedural SVG illustrations | No photo downloads, sharp at any size, recolourable per variant |
| Fonts | Baloo Bhaijaan 2 (display) + Almarai (body), Arabic + Latin subsets only | Correct Arabic shaping; unicode-range means each visitor downloads only the scripts on screen |

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 + Redis**, deployed as one container behind Cloudflare.

Why this fits Raff:

- **TypeScript end to end.** `src/api/types.ts` becomes the shared DTO package; contract drift shows up as a compile error.
- **NestJS modules** map one-to-one to the contract sections (auth, catalog, cart, checkout, orders, account, admin), with guards for `@Roles('admin')` and pipes (class-validator) for the `422 VALIDATION` details format.
- **PostgreSQL** gives the transactional stock reservation (`SELECT … FOR UPDATE`), Arabic + English full-text search, `pg_trgm` for suggestions and materialised views for the dashboard. One database is enough for this traffic profile.
- **Redis** for rate limiting, the quote cache (cart → totals, 30 s), sessions deny-list and BullMQ job queues (emails, SMS, webhook retries, abandoned `pending_payment` cleanup).

Alternative with the same contract: **Laravel 11 + MySQL 8** if the client's hosting or team is PHP-based (Salla/Zid partner agencies often are). The contract and schema port unchanged.

| Concern | Production choice |
| --- | --- |
| Auth | JWT access token (15 min) + rotating refresh token in an httpOnly cookie; argon2id password hashing; optional Nafath / OTP-by-SMS sign-in later |
| Payments | **Moyasar** or **Tap Payments** — mada, Visa/Mastercard, Apple Pay, STC Pay; hosted card fields (PCI SAQ-A); 3-D Secure redirect + webhook |
| Buy now, pay later | **Tamara** or **Tabby** (or the Qist prototype from this portfolio) via their checkout session APIs |
| Shipping | SPL (Saudi Post) / Aramex / SMSA APIs for labels and tracking; National Address API to validate short codes |
| E-invoicing | **ZATCA Fatoora phase 2** — generate a simplified tax invoice (QR + XML, cryptographic stamp) for every paid order |
| Notifications | Email (Amazon SES / Postmark), SMS (Unifonic / Taqnyat — Saudi sender IDs), WhatsApp templates for order status |
| Files | Cloudflare R2 (S3-compatible) for product photos, served through Cloudflare Images with AVIF/WebP resizing |
| Search | PostgreSQL FTS first; Meilisearch when the catalogue passes ~20k products (good Arabic tokenisation) |
| Observability | OpenTelemetry → Grafana Cloud; Sentry for both frontend and API |
| Hosting | API on Fly.io / Railway (Jeddah/Dammam region when available) or a Saudi cloud (STC Cloud / Oracle Jeddah) if data-residency is required by the client (PDPL) |
| CI/CD | GitHub Actions: typecheck → tests → contract tests against the mock fixtures → deploy |

## System diagram

```mermaid
flowchart LR
  subgraph Client["Browser — abdulhadi.review/projects/raff"]
    UI["React UI<br/>pages · components"]
    SL["Service layer<br/>src/api/services.ts"]
    MOCK["Mock server<br/>(VITE_USE_MOCK=true)"]
    UI --> SL
    SL -. mock mode .-> MOCK
  end

  SL -- "HTTPS JSON · Bearer JWT" --> CF["Cloudflare<br/>WAF · rate limit · cache"]
  CF --> API["NestJS API<br/>auth · catalog · cart · checkout<br/>orders · account · admin"]

  API --> PG[("PostgreSQL 16<br/>orders · stock · FTS")]
  API --> RD[("Redis<br/>rate limits · quote cache · queues")]
  API --> R2[("Cloudflare R2<br/>product photos")]
  RD --> WK["Workers (BullMQ)<br/>emails · SMS · webhooks · cleanup"]

  API <--> PAY["Moyasar / Tap<br/>mada · cards · Apple Pay · 3DS"]
  API <--> BNPL["Tamara / Tabby / Qist"]
  API <--> SHIP["SPL · Aramex · SMSA"]
  API --> ZATCA["ZATCA Fatoora<br/>e-invoices"]
  WK --> MSG["SES · Unifonic SMS · WhatsApp"]

  PAY -- webhook --> API
  SHIP -- webhook --> API
```

## Checkout sequence (card / mada with 3-D Secure)

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Raff API
  participant G as Gateway (Moyasar)
  participant DB as PostgreSQL
  B->>A: POST /cart/quote
  A-->>B: totals, VAT, issues
  B->>G: card in hosted fields → token
  B->>A: POST /checkout {token, address, shipping} + Idempotency-Key
  A->>DB: BEGIN · lock variants · reserve stock · create order (pending_payment)
  A->>G: create payment (token, amount, callback_url)
  G-->>A: status=initiated, 3DS url
  A-->>B: {order, nextAction: 3ds url}
  B->>G: 3-D Secure challenge (bank OTP)
  G->>A: webhook payment.paid (signed)
  A->>DB: order → paid · event · e-invoice job
  G-->>B: redirect back → /#/order/RF-…
  B->>A: GET /orders/RF-…
```

In the mock, the OTP dialog stands in for the bank page and `POST /payments/:id/confirm`
stands in for the webhook; the order states and stock behaviour are the same. Everything external is
simulated in the mock: no card is charged, Apple Pay is a confirmation dialog, the instalment schedule is
only recorded on the order, no SMS or OTP is sent, and tracking codes are generated locally.

## Moving from mock to real

1. Build the API to `docs/api-contract.md`; seed it from `src/mock/data/*.json`.
2. Replace the mock card form with the gateway's hosted fields (`CardForm` in `src/pages/Checkout.tsx`) and send the token instead of `card.last4`; remove the demo test-card note on the payment step.
3. Replace the OTP dialog with a redirect to the 3-D Secure URL from `nextAction`, and the Apple Pay dialog with the gateway's Apple Pay session.
4. Set `VITE_USE_MOCK=false` and `VITE_API_URL`, add the API origin to `connect-src` in the site's `_headers` CSP, rebuild.
5. The demo-login buttons and the dev panel disappear automatically when the mock is off. The "Clear sample data" action on the dashboard's products page does not; remove it or guard `DELETE /admin/sample-data`.
6. The storefront, account and dashboard also import `src/mock/data/{artisans,categories,cities,colors}.json` directly (makers list, category links, city and colour names). Serve these from the API or keep the files in sync.

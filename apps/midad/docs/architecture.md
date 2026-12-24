# Midad — architecture

## Frontend (built)

| Concern | Choice | Why |
| --- | --- | --- |
| App | React 19 + TypeScript + Vite, hash routing, served at `/projects/midad/` | Static hosting; every chat, template and document is a shareable URL |
| Shared core | `@pf/core`: `http` service layer with `VITE_USE_MOCK`, query cache, i18n, theme, mock server and db | Same plumbing as the other projects |
| Service layer | `src/api/services.ts` is the only file that knows paths; it also holds the guest id and the stream iterator | Swapping the mock for a real API touches nothing else |
| Pure logic | `src/api/*` (generator, compose, blocks, banks, tone, templates, safety, text) has no DOM and no storage; the mock server imports it, so the UI could run any rule locally (e.g. `validatePrompt`, `LIMITS`) | One definition of the limits and the validation |
| Mock "AI" | `generator.ts` composes Arabic answers deterministically from prompt intent, tone, length and dialect; a follow-up such as "اختصرها" acts on the previous answer in the branch; `tone.ts` implements the nine actions. It runs in the browser and calls no language model | Reproducible demo, no model cost, real streaming UX |
| Streaming | `api.chat.stream` is an async iterator over `POST /chat/stream` chunks paced client-side; `state/chat.ts` holds the single running answer (`idle · streaming · interrupted · stopped · done · error`) with a generation counter | Stop, resume and branch switching cannot interleave writes |
| Branching | Messages form a tree (`parentId`); regenerate and edit add siblings; `siblings` drives the `2 / 3` switcher and `POST /conversations/:id/branch` moves the active leaf | The user never loses an earlier answer |
| Documents | Editor with debounced autosave (`PATCH`), a version panel, a diff view, and an AI preview (`AiPreview`) that shows original vs replacement before it is accepted | AI edits are reversible: a version is saved first |
| Quota UI | `UsageBrief` rides on every send; the composer shows remaining messages and the reset time, and turns `429` / `403 GUEST_LIMIT` into a sign-in or wait state | The limit is never a surprise |
| i18n | `src/i18n/ar.ts`, `en.ts` (+ parts), Arabic (RTL) first, light/dark/system; instants shown in `Asia/Riyadh` | Saudi users expect Arabic by default |
| Visual design | `styles/tokens.css`: paper and black ink with red marks, square corners, light and dark; Noto Kufi Arabic for headings, IBM Plex Sans Arabic for text | One source for colour, type and shape |
| Perf | Route chunks per page, the mock as a separate lazy chunk, a prerendered first screen (`entry-server.tsx`, `scripts/prerender.mjs`), first-screen fonts preloaded and small stylesheets inlined; in the production build the app script is listed in `<meta name="midad-entry">` and `public/theme.js` loads it after first contentful paint (at once on other routes and in English) | Fast first paint on phones |
| Reviewer tools | `DevPanel` (mock only): slow the stream down, drop the connection once to see resume, make calls fail | Every state can be shown on purpose |

### Frontend modules

```mermaid
flowchart TB
  subgraph Pages
    Home & Chat & Templates & Docs & History & Usage & Settings & Login
  end
  Chat --> CC["components/chat\nComposer · Messages · Sidebar · GenControls"]
  Docs --> DC["components/docs\nAiPreview · VersionPanel · diff"]
  CC --> ST["state/chat\none running stream"]
  CC & DC & Pages --> SV["api/services.ts\nonly place with paths"]
  ST --> SV
  SV --> SES["state/session · prefs · profile · guard"]
  SV -->|"VITE_USE_MOCK=true"| MK["mock/server.ts\n+ seed · localStorage db"]
  SV -->|"VITE_USE_MOCK=false"| RB["real API\nVITE_API_URL"]
  MK --> PL["api/ pure logic\ngenerator · tone · safety · templates · text"]
```

### Mock vs real

`@pf/core/http` picks the transport at build time from `VITE_USE_MOCK`. With `true` (the default for the demo), requests are
handled by `createMidadServer()` in a lazy chunk (`src/mock/server.ts`) on a localStorage database; with `false`, `src/mock/none.ts`
(an empty stand-in) is bundled and requests go to `VITE_API_URL` with the same paths, the same JSON, and the same error shape.
Sign-in, quotas, plans and billing are simulated by the mock: no SMS or email is sent and switching plan takes no payment.
The dev-only calls (`POST /dev/quota`, the plan toggle `POST /plan`, `devCode` in the OTP reply, fixed code `1234`) must not exist
in production.

### Streaming sequence

```mermaid
sequenceDiagram
  participant U as User
  participant C as Chat UI (state/chat)
  participant S as services.stream
  participant API as API
  U->>C: send "اكتب بريدًا رسميًا"
  C->>API: POST /chat/send
  API-->>C: StreamHandle (userMessage, message pending, usage)
  alt refused
    API-->>C: refused true, complete message (no stream, not charged)
  else accepted
    C->>S: stream(messageId, from 0)
    S->>API: POST /chat/stream {messageId, from}
    API-->>S: chunks[], total, paceMs, interrupted?
    loop each chunk, paced by paceMs
      S-->>C: chunk (text grows)
    end
    alt finished
      S->>API: POST /chat/commit {received, status done}
    else user pressed stop
      S->>API: POST /chat/commit {received, status stopped}
    else interrupted
      S->>API: POST /chat/commit {received, status error}
      S-->>C: StreamInterrupted(received)
      U->>C: Resume
      C->>S: stream(messageId, from received)
    end
  end
```

With SSE in production the same flow is `POST /chat/send`, then one `GET /chat/stream` event stream with `Last-Event-ID` for
resume and the server owning the final state (see "SSE equivalent" in `api-contract.md`).

## Backend (to build) — recommended stack

**NestJS (Node 22, TypeScript) + PostgreSQL 16 + Redis**, containerised, in a Saudi region.

```mermaid
flowchart LR
  W["Midad web\n(this frontend)"] -- "REST + SSE /api/v1" --> GW["NestJS API\nauth · guards · DTOs"]
  GW --> RL["Redis\nrate limits · quota counters\nOTP · stream state · pub/sub"]
  GW --> PG[("PostgreSQL\nusers · conversations · messages\ndocuments · usage_daily")]
  GW --> SF["Safety filter\ninput + output"]
  SF --> LG["LLM gateway\nModelProvider interface"]
  LG --> A["ALLaM"]
  LG --> B["Claude"]
  LG --> M["Token metering\nper user · per day · per model"]
  M --> PG
  GW --> Q["Worker (BullMQ)\nstale-stream sweep · retention · usage rollups"]
```

| Concern | Production choice |
| --- | --- |
| LLM gateway | A `ModelProvider` interface (`stream(messages, settings, signal) → AsyncIterable<Delta>`, `usage()`), with adapters for **ALLaM** (Arabic-first, hosted in-Kingdom) and **Claude**; routing by plan, language and task (actions and tashkeel vs long drafts), timeouts, one retry, fallback to the other provider, per-provider circuit breaker. Tone, length and dialect become a system prompt; the `GenSettings` stay the public contract |
| Streaming | The gateway's deltas are written to the SSE stream and persisted in batches (every ~500 ms) to `messages.content`; the message flips to `done` / `stopped` / `error` on the server, so a dropped or closed tab still ends with a complete message. A client disconnect aborts the upstream request (stop = stop paying) |
| Safety filter | A two-stage filter around the gateway: **input** (the category list from `safety.ts` as a fast pre-filter, then a moderation classifier) returns a refused message with a safe alternative and charges nothing; **output** scanning of the completed text before it is committed. Self-harm gets the emergency-help response. Every refusal is logged with its category (not the text) |
| Rate limiting and quota | Redis counters: per-IP and per-guest-id sliding windows (abuse), per-user daily counter keyed `quota:{user}:{riyadh-day}` with expiry at the next Riyadh midnight (`resetAt`), atomic `INCR` guarded by a Lua script so a refused call never counts. Postgres `usage_daily` is the durable record. `429` carries `Retry-After` |
| Token metering | Provider-reported prompt and completion tokens stored on each assistant message and rolled into `usage_daily`; plan caps (`daily_messages`, optionally a monthly token budget) read from `plans`; a per-request `max_tokens` derived from `length` |
| Auth | Phone or email OTP via an SMS provider (**Unifonic / Taqnyat**) and email; JWT access + rotating refresh token. Guests are identified by a signed, server-issued `g-` id (not a client-made one) plus IP/device throttling |
| Guest merge | Implemented exactly as in `api-contract.md`: only an existing guest record is adopted, in one transaction (move conversations, add `used − merged` to today's usage, set `merged_into`), the guest counter is retained |
| Documents | Postgres text with `CHECK` on length; autosave debounced on the client; optional CRDT/real-time collaboration is out of scope |
| Billing | Plans through **Moyasar / HyperPay** (mada, Apple Pay) with webhooks idempotent on provider reference; `POST /plan` disappears; ZATCA e-invoices for subscriptions |
| Data protection | **PDPL**: Saudi region, consent for any training use (off by default), content encryption at rest (KMS), PII masking in logs, account deletion erases conversations and documents, retention as in `database-schema.md` |
| Observability | OpenTelemetry → Grafana; Sentry on web + API; dashboards for time-to-first-token, tokens per answer, refusal rate, `429` rate, stream interruption/resume rate, provider error and fallback rate, cost per user per day |

## Decisions and known limits

| Topic | Decision / limit |
| --- | --- |
| No real model | Answers are template-driven and deterministic: the same prompt, settings and variant give the same text. It is a demo of the product and the streaming contract, not of language quality |
| Translation | `translate` uses a built-in dictionary of about **150 phrases and words** (Arabic ↔ English); unknown words are left as they are |
| Tashkeel | Diacritics are added to **known words only** (a built-in list); other words come back unmarked and `changes` counts only what was marked |
| Grammar fix | `fix` corrects a fixed list of common mistakes (hamza and ta marbuta cases, spacing, punctuation), not a full grammar engine |
| Dialects | `msa`, `saudi`, `shami` are word-level substitutions over the generated text |
| Safety | A short regex list in seven categories over normalised Arabic and English; it is a demonstration of the pattern, not moderation (the real filter is a classifier) |
| Code and comparisons | Code requests are answered from a fixed list of snippets; anything else gets the list of supported tasks. A comparison request returns a table with blank cells to fill in |
| My details | Name, job title, employer and mobile are stored in localStorage (`state/profile.ts`) to prefill template forms; there is no endpoint for them |
| Deleting documents | The documents list waits 6 s before calling `DELETE /docs/:id`, so the delete can be undone |
| Folders | Conversations have only `pinned` and `archived`; there are **no folders or tags** |
| Usage history | The usage page shows **7 days**; the mock keeps the last 8 days of usage rows |
| Daily reset | By Riyadh calendar day; the free counter is derived from usage rows of that day (a demo user can lose the "today" rows via `/dev/quota`) |
| Guest limit | 3 messages **in total** per guest id, kept in the guest record; clearing browser storage creates a new guest id in the mock (a real backend adds IP/device throttling) |
| Guest merge | The guest counter is **kept after verify**; `merged:<id>` records how much was carried, so repeating the login does not double count; only a guest id with an existing record is merged |
| Branching | Branch switch lands on the newest leaf below the chosen sibling; deleting is per conversation, not per message |
| Streaming | Client-paced chunks over plain JSON (no server push) in the demo; an unfinished answer is completed by the server after 60 s; a stopped answer cannot be completed later |
| Actions | `POST /messages/:id/action` returns text and does not save a message; each call costs 1 |
| Versions | 50 per document, full snapshots, pruned autosave-first; `docMax` 60,000 characters |
| Daily demo refresh | The mock stores `seededOn`; on a new day the demo accounts and their data are rebuilt relative to today, while visitor accounts, conversations, documents, settings and the last 8 days of usage are kept (`refreshDemo()`). A change of `SEED_VERSION` in `seed.ts` rebuilds the whole database |
| Storage | The whole mock database is one localStorage document; a very large history will eventually hit the browser quota |

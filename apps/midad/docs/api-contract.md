# Midad — API contract (v1)

Every endpoint the frontend calls, exactly as the in-browser mock implements it (`src/mock/server.ts`): **35 routes**
(auth 5, conversations 6, chat 7, templates 3, settings 2, usage/plan/dev 3, documents 9). Switch the frontend to the real API with:

```bash
# apps/midad/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.midad.example/api/v1
```

Endpoint paths live only in `src/api/services.ts`; wire types and limits in `src/api/types.ts`; the shared rules in
`src/api/safety.ts` (refusals, prompt validation), `src/api/templates.ts` (fields, validation), `src/api/tone.ts` (actions) and
`src/api/text.ts` (word chunks, token count), used by both the UI and the mock server.

> **Everything below is a DEMO model.** There is no LLM: answers come from a deterministic generator, the refusal list is a
> short regex list, tokens are an estimate, and the one-time code is always `1234`. Sign-in, quotas, plans and billing are
> simulated: no SMS or email is sent and no payment is taken. `architecture.md` describes the real backend.

## Conventions

| Topic | Rule |
| --- | --- |
| Base URL | `/api/v1` |
| Format | JSON, UTF-8. `DELETE` and logout answer `null`. |
| Instants | ISO-8601 UTC (`2026-11-18T09:30:00.000Z`) for every `createdAt` / `updatedAt` / `resetAt`. The UI shows `Asia/Riyadh` (UTC+3, no DST). Day boundaries (quota, the 7-day usage table) are **Riyadh calendar days** (`YYYY-MM-DD`). |
| Auth | `Authorization: Bearer <JWT>` (claims `sub`, `role`, `name`, `exp`). |
| Guest identity | A visitor without a token sends a client-generated `guest` id (`^g-[a-z0-9]{6,24}$`), in the **query** for GET/DELETE and in the **body** for POST/PATCH; a signed-in request never sends it. Neither token nor valid guest id gives `401 UNAUTHENTICATED`. |
| Pagination | `page`, `limit` → `{ items, page, limit, total, pages }` (default 30 per page). Only `GET /conversations`. |
| Errors | `{ "error": { "code", "message", "details"? } }`. `details` is a flat map of **strings**: field → code (`REQUIRED`, `INVALID`, `TOO_LONG`, `EMPTY`) plus numbers as strings (`max`, `length`, `limit`, `used`); the UI translates codes. |
| Route modes | **Public**: `POST /auth/otp`, `POST /auth/verify`, `GET /templates`, `GET /templates/:id`. **Token or guest**: `GET /guest`, all `/conversations*`, `/chat/*`, `/messages/*`, `POST /templates/:id/run`. **Token only**: `/auth/me`, `/auth/logout`, `/settings`, `/usage`, `/plan`, `/dev/quota`, `/docs*`. |
| Ownership | A conversation or message that is not yours answers `403 FORBIDDEN` (ids are random); a document of someone else `403 FORBIDDEN` too. |

### Limits (`LIMITS` in `types.ts`)

| Limit | Value |
| --- | --- |
| `promptMax` | 4000 characters per prompt (also the longest selection for a document AI action) |
| `guest` | 3 messages **in total**, never resetting |
| `free` / `pro` | 20 / 500 messages per **Riyadh day**; the counter resets at the next Riyadh midnight (`resetAt`) |
| `titleMax` | 80 characters (conversation and document titles); names up to 60 |
| `docMax` | 60,000 characters per document |
| Versions | 50 per document; oldest `autosave` go first, then `restore`, then everything else |

**What counts as a message:** `/chat/send`, `/messages/:id/regenerate`, `/messages/:id/edit`, `/templates/:id/run` (kind `chat`,
`regenerate`, `edit`, `template`), `/messages/:id/action` (`action`) and `/docs/:id/ai` (`doc-ai`) each cost 1. A prompt that is
**refused by the safety rule, invalid (empty or too long) or unauthenticated costs nothing.**

**Refusal rule:** `checkSafety(prompt)` normalises the Arabic text and tests it against a short list of categories (`weapons`,
`hacking`, `malware`, `fraud`, `drugs`, `selfharm`, `hate`). A match is **not an HTTP error**: the call succeeds with
`refused: true`, the answer message is already complete (`status: "refused"`, polite text with a safe alternative; the
`selfharm` text points to emergency help), and nothing is streamed or charged. Regenerating a refusal rotates the wording.

### Error codes

| HTTP | `code` | When |
| --- | --- | --- |
| 401 | `UNAUTHENTICATED` | No token and no valid guest id, or the token's user no longer exists |
| 401 | `OTP_INVALID` | Wrong code (`details: { code: INVALID }`); 5 wrong tries lock the request |
| 403 | `GUEST_LIMIT` | A guest used all 3 messages (`details: { limit: "3", used: "3" }`) |
| 403 | `FORBIDDEN` | Someone else's conversation, message or document |
| 404 | `ROUTE_NOT_FOUND`, `OTP_NOT_FOUND`, `CONVERSATION_NOT_FOUND`, `MESSAGE_NOT_FOUND`, `TEMPLATE_NOT_FOUND`, `DOC_NOT_FOUND`, `VERSION_NOT_FOUND` | Unknown id / path |
| 409 | `NOT_READY` | `/messages/:id/action` on an answer that is `pending` / `streaming` / empty, or `/chat/stream` on a `stopped` answer |
| 409 | `NOT_APPLICABLE` | An action on a `refused` answer |
| 409 | `ORPHAN_MESSAGE` | Regenerate of an answer with no prompt message |
| 410 | `OTP_EXPIRED` | Code older than 5 minutes |
| 422 | `VALIDATION` | Field errors in `details` (see per endpoint) |
| 429 | `QUOTA_EXCEEDED` | Daily limit reached: `details: { plan, limit, used, resetAt }`, `resetAt` = ISO instant of the next Riyadh midnight. Also send a `Retry-After` header in a real backend |
| 429 | `RATE_LIMITED` | 3 live codes already requested for this identifier |
| 429 | `OTP_LOCKED` | 5 wrong tries |

The client also raises `NETWORK` (status 0) when the API is unreachable and `STREAM_INTERRUPTED` (status 0, client side) when a stream
drops (see Streaming). The dev panel can simulate `503` (mock mode only).

### Shared shapes

```ts
Plan = 'free' | 'pro';  Tone = 'formal' | 'friendly' | 'persuasive' | 'simple';  Length = 'short' | 'medium' | 'long';
Dialect = 'msa' | 'saudi' | 'shami';  GenSettings = { tone, length, dialect }   // default friendly / medium / msa
MessageStatus = 'pending' | 'streaming' | 'done' | 'stopped' | 'error' | 'refused'
ChatAction = 'shorten' | 'expand' | 'formalize' | 'casual' | 'rephrase' | 'translate' | 'fix' | 'tashkeel' | 'continue'

User = { id, name, phone? /* +9665xxxxxxxx */, email?, plan, createdAt }
Message = {
  id, conversationId, parentId: string|null, role: 'user'|'assistant',
  content /* '' while pending/streaming */, status, createdAt, variant /* 0, +1 per regenerate/edit */,
  settings: GenSettings, feedback: { value: 'up'|'down', reason? }|null, tokens, templateId?,
  siblings: string[]            // ids with the same parent and role, oldest first ("2 / 3")
}
Conversation = { id, title, pinned, archived, createdAt, updatedAt, messageCount, preview /* ≤110 chars, plain text */ }
ConversationDetail = Conversation & { messages: Message[] /* the active branch, root first */, activeLeafId }
StreamHandle = { conversationId, userMessage, message /* status pending */, refused?: true, usage: UsageBrief }
StreamChunks = { messageId, from, chunks: string[], total, interrupted?: true, paceMs }
ActionResult = { action, text, changes /* fix/tashkeel corrections, else 0 */, tokens }

Template = { id, category, icon, name: L, description: L, fields: TemplateField[] }
  category = 'email'|'marketing'|'academic'|'code'|'summary'|'bio'|'letter'
  TemplateField = { key, type: 'text'|'textarea'|'select'|'number', label: L, placeholder?: L, required?, options?: {value,label:L}[], max?, default? }

Doc = { id, title, content, createdAt, updatedAt, words, versions }
DocVersion = { id, docId, createdAt, label, source: 'autosave'|'manual'|'ai'|'restore', words, content }
DocAiResult = { action, start, end /* of the replacement */, original, replacement, changes, doc: Doc, usage }
DocExport = { filename, mime, content }
UserSettings = { language: 'ar'|'en', theme: 'light'|'dark'|'system', tone, length, dialect }

UsageBrief = { plan: Plan|'guest', limit, used, remaining, resetAt? /* absent for guests */ }
Usage = UsageBrief & { days: {date,count}[7], tokens, byKind: Record<string,number>, conversations, documents }
GuestStatus = { limit, used, remaining }
Paged<T> = { items: T[], page, limit, total, pages }
```

`L = { ar, en }` (localised text).

## Guest merge rule

A guest chats with a client id `g-…`. On `POST /auth/verify` the body carries that `guest` id. The server **adopts** the guest's
data into the account only if a guest record exists for that id (created the first time that browser started a conversation), so a
guessed id steals nothing:

1. every conversation owned by the guest id becomes the user's;
2. the guest's message count is added to **today's usage** of the user (one `chat` usage row per message), so a guest who sent 3
   messages signs up with 3 of 20 used;
3. the guest counter is **kept, not deleted**, so logging out and chatting as a guest again does not hand back fresh free
   messages (the guest is still at 3 / 3 and gets `403 GUEST_LIMIT`);
4. a record `merged:<guestId>` stores how many messages were already carried over; a second login with the same guest id adds only
   `used − merged` (normally 0), so nothing is counted twice.

## Endpoints

### Auth

| Method and path | Auth | Request | Response |
| --- | --- | --- | --- |
| `POST /auth/otp` | public | `{ identifier }`, a Saudi mobile (`05…`, `5…`, `+9665…`, `009665…`) or an email | `{ requestId, expiresIn: 300, devCode?, isNew }`. `devCode` and the fixed `1234` are **mock only**. Errors: `422 VALIDATION { identifier: INVALID }`, `429 RATE_LIMITED` |
| `POST /auth/verify` | public | `{ requestId, code, name?, guest? }`; `name` (1-60 chars) is required when `isNew` | `{ token, user }`. Creates the account on first use (plan `free`, default settings), then applies the **guest merge**. Errors: `404 OTP_NOT_FOUND`, `410 OTP_EXPIRED`, `401 OTP_INVALID`, `429 OTP_LOCKED`, `422 VALIDATION { name: REQUIRED \| TOO_LONG }` |
| `GET /auth/me` | token | none | `User` |
| `POST /auth/logout` | token | none | `null` (a real backend revokes the refresh token) |
| `GET /guest` | token or guest | none | `GuestStatus` (for a signed-in user: their daily limit / used / remaining) |

### Conversations

| Method and path | Auth | Request | Response |
| --- | --- | --- | --- |
| `GET /conversations` | token or guest | query `q?` (every word must appear in the title or any message, Arabic-normalised), `archived?=true`, `page?`, `limit?` | `Paged<Conversation>`, pinned first then `updatedAt` desc |
| `POST /conversations` | token or guest | `{ title? }` (default "محادثة جديدة") | `Conversation`. `422 VALIDATION { title: REQUIRED \| TOO_LONG }` |
| `GET /conversations/:id` | token or guest | none | `ConversationDetail`. Also completes any answer left `pending`/`streaming` for over a minute (the user closed the tab) as `done` |
| `PATCH /conversations/:id` | token or guest | `{ title?, pinned?, archived? }`; archiving unpins | `Conversation`. `422 VALIDATION { pinned \| archived: INVALID }` |
| `DELETE /conversations/:id` | token or guest | none | `null` (messages go with it) |
| `POST /conversations/:id/branch` | token or guest | `{ messageId }` | `ConversationDetail` with `activeLeafId` moved to the **newest leaf below that message**: this is how the `2 / 3` switcher changes branch. `404 MESSAGE_NOT_FOUND` |

### Chat

| Method and path | Auth | Request | Response |
| --- | --- | --- | --- |
| `POST /chat/send` | token or guest | `{ content, conversationId?, parentId?, settings? }`. Without `conversationId` a conversation titled from the prompt is created (only after the message is accepted). `parentId` omitted = the active leaf; `null` = a new root | `StreamHandle`. Stores the user message and a `pending` answer, charges 1. Errors: `422 VALIDATION { content: REQUIRED \| TOO_LONG, max, length }`, `422 VALIDATION { tone \| length \| dialect: INVALID }`, `403 GUEST_LIMIT`, `429 QUOTA_EXCEEDED`, `404 MESSAGE_NOT_FOUND` (unknown `parentId`). A refusal returns `refused: true` and charges nothing |
| `POST /chat/stream` | token or guest | `{ messageId, from? }` (`from` = chunk offset, default 0) | `StreamChunks`: the answer's word chunks from `from` (`chunkWords`, each chunk is a word plus its trailing space), `total`, `paceMs`, and `interrupted: true` when the connection "dropped" after `chunks`. Moves `pending → streaming`. Errors: `422 { messageId: INVALID }` (not an answer), `422 { from: INVALID }` (past the end), `409 NOT_READY` (answer was stopped) |
| `POST /chat/commit` | token or guest | `{ messageId, received, status: 'done' \| 'stopped' \| 'error' }` | the final `Message`. `done` stores the whole answer; `stopped` / `error` keep the first `received` chunks. A `stopped` answer never completes later (a later `done` returns it unchanged). `422 { status: INVALID }` |
| `POST /messages/:id/regenerate` | token or guest | none | `StreamHandle`: a new answer to the same prompt, sibling with `variant + 1`. Charges 1 (kind `regenerate`). `422 { id: INVALID }` on a user message |
| `POST /messages/:id/edit` | token or guest | `{ content }` on a **user** message | `StreamHandle`: a sibling user message (new branch) and its answer. Same validation as send. `422 { id: INVALID }` on an answer |
| `POST /messages/:id/feedback` | token or guest | `{ value: 'up' \| 'down' \| null, reason? }` (`reason` ≤ 300; `null` clears) | `Message`. `422 { value: INVALID }`, `{ reason: TOO_LONG, max }` |
| `POST /messages/:id/action` | token or guest | `{ action: ChatAction }` | `ActionResult`, **not saved as a message** (the UI shows it and may insert it). `409 NOT_READY`, `409 NOT_APPLICABLE`, `422 { action: INVALID }`, plus the quota errors. Charges 1 |

### Templates

| Method and path | Auth | Request | Response |
| --- | --- | --- | --- |
| `GET /templates` | public | query `category?`, `q?` (searches Arabic name and description and the English name) | `Template[]` |
| `GET /templates/:id` | public | none | `Template`. `404 TEMPLATE_NOT_FOUND` |
| `POST /templates/:id/run` | token or guest | `{ values: Record<field key, string>, conversationId?, settings? }` | `StreamHandle` (the stored prompt is built from the values; the conversation is titled with the template name). `422 VALIDATION` with a map of field key → `REQUIRED` / `TOO_LONG` / `INVALID`. The safety rule and quota apply as for send |

### Settings, usage, plan

| Method and path | Auth | Request | Response |
| --- | --- | --- | --- |
| `GET /settings` | token | none | `UserSettings` |
| `PUT /settings` | token | partial `UserSettings` | `UserSettings` (merged). `422 VALIDATION` with the invalid keys → `INVALID` |
| `GET /usage` | token | none | `Usage`: `UsageBrief` plus `days` (the last 7 Riyadh days, today last, zeros included), `tokens`, `byKind`, counts of conversations and documents |
| `POST /plan` | token | `{ plan: 'free' \| 'pro' }` | `User`. **Demo toggle**; a real backend changes plans through billing, not this call |
| `POST /dev/quota` | token | `{ used: number }` | `UsageBrief`. **Demo helper only**, sets today's counter to reach `429` quickly; never ships |

### Documents

| Method and path | Auth | Request | Response |
| --- | --- | --- | --- |
| `GET /docs` | token | none | `Doc[]`, newest `updatedAt` first |
| `POST /docs` | token | `{ title?, content? }` (default title "مستند بلا عنوان") | `Doc` (a `manual` version is saved). `422 VALIDATION { title: REQUIRED \| TOO_LONG }`, `{ content: INVALID \| TOO_LONG, max, length }` (`docMax`) |
| `GET /docs/:id` | token | none | `Doc` |
| `PATCH /docs/:id` | token | `{ title?, content?, snapshot?, label? }` | `Doc`. **Autosave**: a version (`autosave`) is kept when the text changed and the latest version is older than 60 s; `snapshot: true` always saves a `manual` version (`label` ≤ 60). Same validation as create |
| `DELETE /docs/:id` | token | none | `null` (versions go with it) |
| `GET /docs/:id/versions` | token | none | `DocVersion[]`, newest first |
| `POST /docs/:id/versions/:vid/restore` | token | none | `Doc`. First saves the current text as a `restore` version labelled "قبل الاستعادة". `404 VERSION_NOT_FOUND` |
| `POST /docs/:id/ai` | token | `{ action, start, end }` (a half-open character range) | `DocAiResult`: the range is replaced, an `ai` version (labelled "قبل التعديل الذكي") is saved first, 1 message is charged. Errors: `422 { action: INVALID }`, `{ range: INVALID \| EMPTY \| TOO_LONG, max, length }`, `{ content: TOO_LONG }` when the result would exceed `docMax`, plus quota errors |
| `GET /docs/:id/export` | token | query `format=md\|txt` (default `md`) | `DocExport`. `md` is the stored Markdown; `txt` is plain text. `422 { format: INVALID }` |

## Streaming protocol

The mock splits streaming into three plain JSON calls so it works without a server push; the client paces the chunks.

1. **`POST /chat/send`** (or regenerate, edit, template run) returns a `StreamHandle`: the `userMessage` and a `message` with
   `status: "pending"` and empty `content`. If `refused`, stop here: `message` is complete.
2. **`POST /chat/stream { messageId, from: 0 }`** returns `chunks` (words), `total` and `paceMs` (35 ms in the mock). The client
   (`api.chat.stream` in `services.ts`) appends one chunk per `paceMs × (0.5 … 1.5)` ms. The status becomes `streaming`.
3. **`POST /chat/commit { messageId, received, status }`** records the end: `done` when every chunk was shown, `stopped` when the
   user pressed stop (aborting the signal ends the loop quietly; the partial text is kept), `error` when the stream was interrupted.
   `commit` is retried once; the final `Message` replaces the local one.
4. **Resume.** If `interrupted: true` is returned, the client shows `chunks`, commits `error`, and throws `StreamInterrupted(received)`.
   `chatRun.resume()` (`state/chat.ts`) calls `/chat/stream` again with `from: received` and finally commits `done`. `from` past the
   end is `422`; a `stopped` answer answers `409 NOT_READY`.
5. **Abandoned streams.** An answer left `pending`/`streaming` for 60 s is completed as `done` by the server on the next
   `GET /conversations/:id`.

`state/chat.ts` keeps exactly one `Run` (`idle | streaming | interrupted | stopped | done | error`, `text`, `received`) behind a
generation counter, so late writes from an older stream are dropped.

### SSE equivalent for a real backend

A real backend should stream with Server-Sent Events instead of the chunk list, keeping the same ids and states:

```
POST /chat/send                 → 201 StreamHandle                        (unchanged)
GET  /chat/stream?messageId=m-1 → 200 text/event-stream
     Accept: text/event-stream, Last-Event-ID: <index>                    (resume; replaces `from`)

id: 0
event: chunk
data: {"text":"السلام "}

id: 1
event: chunk
data: {"text":"عليكم "}

event: done
data: {"messageId":"m-1","status":"done","tokens":212,"usage":{"plan":"free","limit":20,"used":7,"remaining":13,"resetAt":"…"}}
```

- `id:` is the chunk index, so `Last-Event-ID` is `from − 1` and the browser's `EventSource` reconnect resumes for free.
- Terminal events: `done`, `error` (`data: { code }`), and `refused` is already a complete message from `send` (no stream).
- **Stop** = `DELETE /chat/stream?messageId=…` (or closing the connection); the server stores the text generated so far with
  `status: "stopped"` and stops metering tokens. `/chat/commit` is no longer needed because the server owns the final state.
- Keep-alive comment lines (`: ping`) every 15 s; the server persists chunks as they are produced so a reconnect after a drop,
  or a closed tab, ends with a complete message in `GET /conversations/:id`.
- Quota errors (`403 GUEST_LIMIT`, `429 QUOTA_EXCEEDED`) are returned by `send` before any stream starts, as in the mock.

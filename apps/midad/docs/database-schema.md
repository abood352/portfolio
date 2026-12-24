# Midad — database schema

PostgreSQL 16 (recommendation). Ids are `uuid` (the mock uses prefixed strings such as `c-…`, `m-…`, `d-…`); every instant is a
`timestamptz` shown in `Asia/Riyadh`; day buckets use `date` computed in `Asia/Riyadh`. Personal and document data stay in a
Saudi region (PDPL). The mock keeps the same data in one JSON document in localStorage (see the last section).

```mermaid
erDiagram
  plans ||--o{ users : "subscribed"
  users ||--o{ conversations : owns
  guests ||--o{ conversations : "owns until merged"
  users ||--o| guests : "merged from"
  conversations ||--o{ messages : contains
  messages ||--o{ messages : "parent_id"
  messages ||--o| message_feedback : "rated by"
  templates ||--o{ messages : "produced"
  users ||--o{ documents : owns
  documents ||--o{ document_versions : "versioned as"
  users ||--o{ usage_daily : "counted in"
  guests ||--o{ usage_daily : "counted in"
  users ||--|| user_settings : prefers
```

## Tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `plans` | `code` (`free`/`pro`, pk), `name_ar/en`, `daily_messages int` (20 / 500), `prompt_max int` (4000), `doc_max int` (60000), `price_halalas bigint` | Limits live in data so they change without a deploy; the API's `limit` is `plans.daily_messages` |
| `users` | `id`, `name`, `phone unique` null, `email unique` null, `plan_code` fk, `created_at`, `deleted_at` null | `CHECK (phone IS NOT NULL OR email IS NOT NULL)`; phone stored E.164 (`+9665…`), email lower-cased. OTP codes live in Redis, not here |
| `user_settings` | `user_id` pk, `language` (`ar`/`en`), `theme` (`light`/`dark`/`system`), `tone`, `length`, `dialect` | Defaults `ar`, `system`, `friendly`, `medium`, `msa`; used as the default `GenSettings` of a request |
| `guests` | `id` text pk (`g-…`), `message_count int`, `merged_into uuid` null, `merged_count int` default 0, `first_seen_at`, `last_seen_at` | The anonymous visitor: `message_count` is the lifetime 3-message counter and is **never reset or deleted**. `merged_into` / `merged_count` implement `merged:<id>` (see the merge rule in `api-contract.md`) |
| `conversations` | `id`, `owner_user_id` null, `owner_guest_id` null, `title` (≤80), `pinned`, `archived`, `active_leaf_id` null, `created_at`, `updated_at` | `CHECK (num_nonnulls(owner_user_id, owner_guest_id) = 1)`. Merge = `UPDATE … SET owner_user_id = :u, owner_guest_id = NULL`. `active_leaf_id` is the tip of the branch being shown |
| `messages` | `id`, `conversation_id`, `parent_id` null (self fk), `role` (`user`/`assistant`), `content text`, `status` (`pending`/`streaming`/`done`/`stopped`/`error`/`refused`), `variant smallint`, `tone`, `length`, `dialect`, `template_id` null, `template_values jsonb` null, `prompt_tokens int`, `completion_tokens int`, `model text` null, `refusal_category` null, `created_at` | **A tree, not a list.** An answer's `parent_id` is its user message; the next user message's `parent_id` is the previous answer. Regenerate adds an assistant sibling (same `parent_id`, `variant + 1`); edit adds a user sibling. `siblings` in the API = rows with the same `(conversation_id, parent_id, role)` ordered by `created_at`. Roots have `parent_id NULL` |
| `message_feedback` | `message_id` pk, `value` (`up`/`down`), `reason` (≤300) null, `created_at` | One row per answer; `null` feedback in the API deletes the row |
| `templates` | `id` text pk, `category`, `icon`, `name_ar/en`, `description_ar/en`, `fields jsonb`, `prompt_ar text`, `active bool`, `sort int` | `fields` holds the `TemplateField[]` schema (type, label, required, options, max, default); the prompt is built server-side from `values`. The demo ships its templates in code (`src/api/templates.ts`) |
| `documents` | `id`, `user_id`, `title` (≤80), `content text` (≤60,000), `created_at`, `updated_at`, `deleted_at` null | Markdown. `words` is computed, not stored. `CHECK (char_length(content) <= 60000)` |
| `document_versions` | `id`, `document_id`, `source` (`autosave`/`manual`/`ai`/`restore`), `label` (≤60), `content text`, `created_at` | Full snapshots (documents are small). Kept to **50 per document** by the pruning rule below |
| `usage_daily` | `owner_user_id` null, `owner_guest_id` null, `day date` (Riyadh), `kind` (`chat`/`regenerate`/`edit`/`template`/`action`/`doc-ai`), `messages int`, `prompt_tokens bigint`, `completion_tokens bigint` | One row per owner, day and kind, upserted with `INSERT … ON CONFLICT (owner, day, kind) DO UPDATE SET messages = messages + 1`. `used` today = `SUM(messages)` for today; the 7-day table is the last 7 `day`s. The mock stores one row per message instead and groups on read |

```sql
CREATE TABLE messages (
  id               uuid PRIMARY KEY,
  conversation_id  uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  parent_id        uuid REFERENCES messages(id) ON DELETE CASCADE,
  role             text NOT NULL CHECK (role IN ('user','assistant')),
  content          text NOT NULL DEFAULT '',
  status           text NOT NULL CHECK (status IN ('pending','streaming','done','stopped','error','refused')),
  variant          smallint NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now()
);
-- an answer must hang off a user message of the same conversation
-- (enforced with a composite fk (conversation_id, parent_id) -> messages (conversation_id, id))
```

## Key constraints and indexes

| Index / constraint | Why |
| --- | --- |
| `conversations (owner_user_id, archived, pinned DESC, updated_at DESC)` and the same with `owner_guest_id` (partial, `WHERE owner_guest_id IS NOT NULL`) | The history list: pinned first, then newest |
| `messages (conversation_id, parent_id, role, created_at)` | Siblings and children lookups (branch switching, `leafFrom`) |
| `messages (conversation_id, created_at)` | Loading a thread and the stale-stream sweep |
| `messages (conversation_id) WHERE status IN ('pending','streaming')` (partial) | Finds answers nobody finished reading |
| GIN `to_tsvector('arabic', title)` on `conversations` and on `messages.content` (or `pg_trgm` after Arabic normalisation) | The history search (`q`); normalise alef/ya/ta marbuta and strip tashkeel the way `normalize()` does before indexing |
| `usage_daily` unique on `(COALESCE(owner_user_id::text, owner_guest_id), day, kind)` | The atomic upsert counter |
| `document_versions (document_id, created_at DESC)` | Version list and pruning |
| `documents (user_id, updated_at DESC) WHERE deleted_at IS NULL` | The documents list |
| `users (lower(email))`, `users (phone)` unique | Sign-in lookup |

**Pruning versions** (after each insert, same transaction): while a document has more than 50 versions, delete the oldest
`autosave`; then the oldest that is not `manual` or `ai`; then the oldest of all.

## Key queries

```sql
-- quota check + charge (one statement, race-free): refuse when the sum is already at the limit
WITH used AS (SELECT COALESCE(SUM(messages),0) n FROM usage_daily WHERE owner_user_id = $1 AND day = (now() AT TIME ZONE 'Asia/Riyadh')::date)
SELECT n, (SELECT daily_messages FROM plans p JOIN users u ON u.plan_code = p.code WHERE u.id = $1) AS lim FROM used;
-- resetAt = ((now() AT TIME ZONE 'Asia/Riyadh')::date + 1) AT TIME ZONE 'Asia/Riyadh'

-- active branch, root first
WITH RECURSIVE path AS (
  SELECT m.* FROM messages m JOIN conversations c ON c.active_leaf_id = m.id WHERE c.id = $1
  UNION ALL
  SELECT p.* FROM messages p JOIN path ON path.parent_id = p.id
) SELECT * FROM path ORDER BY created_at;
```

For a hot path store `depth int` on `messages` instead of recursing, and sort by it.

## Retention

| Data | Rule |
| --- | --- |
| Guests and their conversations | Deleted after 30 days without activity **unless merged**; a merged guest row is kept (counter only, no content) so the 3-message limit cannot be reset |
| Soft-deleted users, conversations, documents | Hard-deleted after 30 days; `DELETE /conversations/:id` and `DELETE /docs/:id` can be immediate hard deletes |
| `usage_daily` | 13 months (billing and abuse review); the UI reads 7 days |
| Message content | Kept while the conversation exists; an account deletion removes every conversation, message, document and version |
| Prompts used for model improvement | Only with explicit opt-in consent (PDPL); otherwise never leave the request |
| Logs | Never contain prompt or answer text, only ids, status, token counts |

## How the mock mirrors it

`src/mock/seed.ts` defines the same data as one object (stored under the localStorage key `pf-db:midad`): `users`, `otps`, `conversations`, `messages` (with `parentId`, `variant`,
`status`, `feedback` inline and a server-only `full` holding the complete answer while it streams), `docs`, `versions`, `usage`
(one row `{ ownerId, ts, kind, tokens }` per message), `settings` (by user id) and `guests` (guest id → count, plus
`merged:<id>` keys). Differences from the real schema: feedback and settings are inline, usage is per message rather than a
daily counter, there is no `plans` table (`LIMITS` constant), owners are plain strings (`g-…` means guest), and the seeded demo
users have ids starting `u-demo`. The mock keeps the last 8 days of usage. The seed holds two demo users (free and pro), six
conversations (five for the free user, one for the pro user), eleven documents for the free user with their versions, and
usage rows for today and the six days before it. The "my details" fields used to prefill templates (`midad-profile`) stay in
the browser and are not part of this data.

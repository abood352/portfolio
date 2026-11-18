# مِداد · Midad

An Arabic AI writing assistant: chat with branching (regenerate and edit create siblings you can switch between), one-tap
actions on any answer (shorten, expand, formalize, casual, rephrase, translate, fix, tashkeel, continue), fill-in-the-form
templates, and a document editor with version history and AI edits on a selection. Frontend-only with an in-browser mock
API, deployed at `https://abdulhadi.review/projects/midad/`. Arabic (RTL) first with English, light/dark, phone-first.
There is **no real LLM**: the "AI" is a deterministic, template-driven Arabic generator (`src/api/generator.ts`) whose answer
is streamed word by word. The refusal rules, templates and demo data are fictional.

```bash
npm run dev:midad       # from the repo root → http://localhost:5191/projects/midad/
npm run build           # from the repo root → dist/projects/midad/
```

**Try it:** open Chat without signing in: a guest may send **3 messages in total** (`403 GUEST_LIMIT` after that), then sign up.
Sign in as the free demo user ليلى القحطاني (`0555555555`, code `1234`): she has a pinned email conversation, an archived one,
two documents with versions, and 6 messages used today out of **20 per Riyadh day** (`429 QUOTA_EXCEEDED` with `resetAt` = the
next Riyadh midnight; Usage has a demo helper to jump to the limit). The pro demo user سلطان الدوسري (`0566666666`, code `1234`)
has **500 per day**. Sign-in also works with an email. Things to try: stop an answer half-way (it is saved as `stopped`),
switch the dev panel to "drop the connection" and resume the stream, regenerate or edit a message and flip between the
`2 / 3` siblings, run a template, select text in a document and apply an AI action (a version is saved first), restore an older
version, export as `.md` / `.txt`, and ask something harmful to see a refusal with a safe alternative (refused, invalid and
empty prompts never count against the quota). A prompt is at most **4000 characters**, a document **60,000**.

Demo accounts: sign in with the phone number or email and the code shown on screen in mock mode (`1234`). The mock database
re-seeds the demo accounts when the day changes; everything visitors create is kept (see `docs/architecture.md`).

## Screens

Routes (hash routing, `src/App.tsx`):

| Route | Screen |
| --- | --- |
| `/` | Home |
| `/chat`, `/chat/:id` | Chat: sidebar, branches, streaming answer, actions, feedback |
| `/templates`, `/templates/:id` | Template gallery and a template form |
| `/docs`, `/docs/:id` | Documents list and the editor with versions and AI edits |
| `/history` | Search, pin, archive and delete conversations |
| `/usage` | Plan, today's counter, 7-day chart, tokens by kind |
| `/settings` | Language, theme and default tone, length and dialect |
| `/login` | Phone or email and one-time code sign-in |

## Structure

```
src/             App.tsx · main.tsx · boot.ts · entry-server.tsx
  api/          types.ts · services.ts (the only file with endpoint paths, plus the stream iterator) · generator.ts · compose.ts · blocks.ts · banks.ts · templates.ts (template definitions and prompt building) · tone.ts (actions, dialects, translation, tashkeel) · safety.ts (refusal rules, prompt validation) · text.ts · util.ts (Riyadh dates) · clock.ts · dev.ts — shared by UI and mock
  mock/         server.ts (35 endpoints, quota, streaming, guest merge, daily refreshDemo) · seed.ts · none.ts (empty stand-in when VITE_USE_MOCK=false)
  state/        session · chat (the one running stream) · prefs · guard · store
  components/   Shell · ui · Icon · DevPanel · chat/ (Composer, Messages, Rich, Sidebar, GenControls, useChatSession) · docs/ (AiPreview, VersionPanel, diff)
  i18n/         ar · en (+ a2, a3 parts)
  pages/        Home · HomeSections · Chat · Templates · Template · Docs · Doc · History · Usage · Settings · Login · NotFound · PageFallback
docs/           api-contract.md · database-schema.md · architecture.md
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

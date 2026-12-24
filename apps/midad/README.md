# مِداد · Midad

An Arabic AI writing assistant: chat with branching (regenerate and edit create siblings you can switch between), one-tap
actions on any answer (shorten, expand, formalize, casual, rephrase, translate, fix, tashkeel, continue), fill-in-the-form
templates, and a document editor with version history and AI edits on a selection. Templates can be prefilled from your own
details (kept in the browser), a template result can be shared by WhatsApp or email, and a document can be printed or saved
as PDF. Frontend-only with an in-browser mock
API, deployed at `https://abdulhadi.review/projects/midad/`. Arabic (RTL) first with English, light/dark, phone-first.
There is **no real LLM**: the "AI" is a deterministic, template-driven Arabic generator (`src/api/generator.ts`) whose answer
is streamed word by word; no language model is called. Sign-in, usage quotas, plans and billing are simulated too (no SMS or
email is sent and no payment is taken). The refusal rules, templates and demo data are fictional.

```bash
npm run dev:midad       # from the repo root → http://localhost:5191/projects/midad/
npm run build           # from the repo root → dist/projects/midad/
```

**Try it:** open Chat without signing in: a guest may send **3 messages in total** (`403 GUEST_LIMIT` after that), then sign up.
Sign in as the free demo user ليلى القحطاني (`0558301274`, code `1234`): she has five conversations (a pinned email, an archived
one), eleven documents with version history (a price quotation, a task list, drafts of uneven length), and 6 messages used today out of **20 per Riyadh day** (`429 QUOTA_EXCEEDED` with `resetAt` = the
next Riyadh midnight; the dev panel has a button that uses up today's quota). The pro demo user سلطان الدوسري (`0566666666`, code `1234`)
has **500 per day**. Sign-in also works with an email. Things to try: stop an answer half-way (it is saved as `stopped`),
switch the dev panel to "drop the connection" and resume the stream, regenerate or edit a message and flip between the
`2 / 3` siblings, run a template, select text in a document and apply an AI action (a version is saved first), restore an older
version, export as `.md` / `.txt` or print, save your details in Settings and open the CV template, and ask something harmful to see a refusal with a safe alternative (refused, invalid and
empty prompts never count against the quota). A prompt is at most **4000 characters**, a document **60,000**.

Demo accounts: sign in with the phone number or email and the code shown on screen in mock mode (`1234`). The mock database
re-seeds the demo accounts when the day changes; everything visitors create is kept (see `docs/architecture.md`).

## Screens

Routes (hash routing, `src/App.tsx`):

| Route | Screen |
| --- | --- |
| `/` | Home: prompt box and template shortcuts |
| `/chat`, `/chat/:id` | Chat: sidebar, branches, streaming answer, actions, feedback |
| `/templates`, `/templates/:id` | 17 templates grouped by category; a form, its streamed result, copy, share and save |
| `/docs`, `/docs/:id` | Documents table (search, sort, delete with undo) and the editor with versions, AI edits, export and print |
| `/history` | Search, pin, archive and delete conversations |
| `/usage` | Today's counter and reset time, 7-day table, totals, simulated free / pro switch |
| `/settings` | My details, language, theme, default tone, length and dialect, data export and deletion |
| `/login` | Phone or email and one-time code sign-in |

## Structure

```
src/             App.tsx · main.tsx · boot.ts · entry-server.tsx
  api/          types.ts · services.ts (the only file with endpoint paths, plus the stream iterator) · generator.ts · compose.ts · blocks.ts · banks.ts · templates.ts (template definitions and prompt building) · tone.ts (actions, dialects, translation, tashkeel) · safety.ts (refusal rules, prompt validation) · text.ts · util.ts (Riyadh dates) · clock.ts · dev.ts — shared by UI and mock
  mock/         server.ts (35 endpoints, quota, streaming, guest merge, daily refreshDemo) · seed.ts · none.ts (empty stand-in when VITE_USE_MOCK=false)
  state/        session · chat (the one running stream) · prefs · profile · guard · store
  components/   Shell · ui · Icon · DevPanel · chat/ (Composer, Messages, Rich, Sidebar, GenControls, useChatSession, util) · docs/ (AiPreview, VersionPanel, diff, lib)
  i18n/         ar · en (+ a2, a3 parts)
  pages/        Home · HomeSections · Chat · Templates · Template · Docs · Doc · History · Usage · Settings · Login · NotFound · PageFallback
  styles/       tokens.css (light and dark palettes, Noto Kufi Arabic headings, IBM Plex Sans Arabic text) · base.css
public/         theme.js (theme and language before first paint, then starts the app script) · favicon.svg
scripts/        prerender.mjs (writes the Arabic home screen into the built index.html)
docs/           api-contract.md · database-schema.md · architecture.md
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

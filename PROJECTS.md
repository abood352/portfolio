# Portfolio projects log

Standalone, frontend-only products inspired by the most in-demand Saudi/Gulf digital products.
Each lives in `apps/<slug>/`, builds to `dist/projects/<slug>/`, and is served at
`https://abdulhadi.review/projects/<slug>/`. Shared plumbing is in `packages/core/`.

## Status

| # | Project | Inspired by | Status | Lighthouse mobile (P/A/BP/SEO) | Desktop | Initial JS (gz) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **رفّ Raff** — crafts store + merchant dashboard | Salla, Zid, Tamara | ✅ Built, in review | 91 / 100 / 100 / 100 · LCP 2.9 s | 100 / 100 / 100 / 100 | 105 KB + 7 KB mock + 2 KB home |
| 2 | **سفرة Sufra** — food delivery, live tracking, restaurant tablet | Jahez, HungerStation, Keeta, Foodics | ✅ Built, in review | 96 / 100 / 100 / 100 · LCP 2.4 s | 100 / 100 / 100 / 100 | 101 KB + 6 KB mock + 2 KB home |
| 3 | **دار Dar** — map-first home search, finance tools, viewings, broker dashboard | Aqar, Bayut, Sakani, Nafath | ✅ Built, in review | 96 / 100 / 100 / 100 · LCP 2.4 s | 100 / 100 / 100 / 100 | 99 KB + 10 KB mock + 2 KB home |
| 4 | **نُزُل Nuzul** — chalets, rest houses & camps, live calendar, host dashboard | Gathern, Airbnb, Tabby | ✅ Built, in review | 96 / 100 / 100 / 100 · LCP 2.4 s | 100 / 100 / 100 / 100 | 102 KB + 6 KB mock + 2 KB home |
| 5 | **موعد Mawid** — clinic booking, family, queue, reception timeline | Vezeeta, Sehhaty | ✅ Built, in review | 96 / 100 / 100 / 100 · LCP 2.4 s | 100 / 100 / 100 / 100 | 99 KB + 11 KB mock + 2 KB home |
| 6 | **قسط Qist** — buy now pay later, limits, autopay, merchant dashboard | Tamara, Tabby | ✅ Built, in review | 96 / 100 / 100 / 100 · LCP 2.5 s | 100 / 100 / 100 / 100 | 102 KB + 9 KB mock + 2 KB home |
| 7 | صدى Sada — event ticketing with seat map | Webook | ✅ Built | 100 / 100 / 100 / 100 · LCP 1.4 s | 100 / 100 / 100 / 100 | 103 KB JS |
| 8 | مِداد Midad — Arabic AI writing assistant | HUMAIN Chat, ALLaM | ✅ Built | 100 / 100 / 100 / 100 · LCP 1.4 s | 100 / 100 / 100 / 100 | 96 KB JS |

The earlier unfinished in-portfolio demos for دار، سفرة، موعد، رفّ، مِداد were folded into this
list. Their `projects.ts` entries are kept as `draft: true` (hidden) until each standalone app ships.

## In-portfolio demos

Interactive prototypes inside the portfolio itself (`src/demos/apps/<id>.tsx`, opened at `#demo/<id>`), separate
from the standalone apps above. Covers: `node tools/demos/covers.mjs`.

| id | Name | Category | Frame |
| --- | --- | --- | --- |
| nuqta | نقطة | نقطة بيع للمطاعم | desktop |
| mizan | ميزان | محاسبة وفوترة إلكترونية | desktop |
| safqa | صفقة | إدارة علاقات العملاء والمبيعات | desktop |
| jard | جرد | إدارة المخزون والمستودعات | desktop |
| amlak | أملاك | إدارة أملاك وعقود إيجار | desktop |
| injaz | إنجاز | إدارة مشاريع ومهام | desktop |
| sanad | سند | خدمة عملاء ومحادثة مباشرة | desktop |
| rasd | رصد | تحليلات التواصل الاجتماعي | desktop |
| diyafa | ضيافة | نظام إدارة فنادق | desktop |
| mahara | مهارة | سوق عمل حر | desktop |
| mishwar | مشوار | تطبيق نقل ركاب | phone |
| azm | عزم | نادٍ رياضي واشتراكات | phone |
| miftah | مفتاح | تأجير سيارات | phone |
| rihla | رحلة | حجز طيران وسفر | phone |
| baqala | بقالة | بقالة سريعة التوصيل | phone |
| fasli | فصلي | تواصل المدرسة وولي الأمر | phone |
| usta | أسطى | خدمات منزلية وصيانة | phone |
| nama | نماء | استثمار وتداول أسهم | phone |
| bayti | بيتي | منزل ذكي | phone |
| ataa | عطاء | منصة تبرعات | phone |

## Shared decisions (all projects)

- **One switch to a real backend:** every request goes through `src/api/services.ts` → `@pf/core/http`.
  `VITE_USE_MOCK=true` (default) answers in the browser from `src/mock/server.ts`;
  `false` calls `VITE_API_URL`. The mock code and seed data are a separate chunk that real-API builds never include.
- **Mock backend behaves like a server:** artificial latency, failure injection (dev panel), JWT-shaped
  tokens with roles, validation errors with field details, pagination, business rules (stock, VAT, coupons, state machines),
  persistence in localStorage, deterministic seed.
- **Hash routing** (`#/shop`) so static hosting needs no rewrite rules; every screen is a real, shareable URL.
- **Prerendered first screen + hydration** (`src/entry-server.tsx`, `scripts/prerender.mjs`): HTML paints before JS.
- **Arabic first:** RTL by default, English toggle flips `dir` (logical CSS properties only), Latin digits,
  SAR, Hijri (Umm al-Qura) dates via `Intl`, Arabic search normalisation.
- **No UI or animation libraries:** CSS Modules + tokens, View Transitions, scroll-driven CSS, Web Animations;
  everything respects `prefers-reduced-motion`.
- **Docs per project** in `apps/<slug>/docs/`: `api-contract.md`, `database-schema.md`, `architecture.md`, `lighthouse.json`.
- **Case study** data in `src/data/cases.ts`, page at `#case/<id>` (`src/ui/case/`), screenshots in `public/cases/<slug>/`
  captured by `node tools/case/capture.mjs <slug>` (local Edge/Chrome via puppeteer-core).

## Commands

```bash
npm run dev:raff                          # http://localhost:5184/projects/raff/
npm run dev:sufra                         # http://localhost:5185/projects/sufra/
npm run dev:dar                           # http://localhost:5186/projects/dar/
npm run dev:nuzul                         # http://localhost:5187/projects/nuzul/
npm run dev:mawid                         # http://localhost:5188/projects/mawid/
npm run build                             # portfolio + every app → dist/
npm run preview                           # http://localhost:4173 (whole site, production build)
node tools/case/lighthouse.mjs raff       # scores → apps/raff/docs/lighthouse.json
node tools/case/capture.mjs raff          # screenshots → public/cases/raff/
```

## 1 · Raff — notes

**Done:** home, shop (filters/sort/pagination/search suggestions), product (variants recolour art, reviews,
related, sticky buy bar), cart drawer (server quote, free-shipping bar, undo remove), 3-step checkout
(National Address, shipping rules, mada/card + 3-D Secure, Apple Pay sheet, installments schedule, COD),
order confirmation & tracking (timeline, Hijri date, guest lookup), auth (register/login/demo accounts),
account (orders, wishlist incl. guest merge, addresses), merchant dashboard (KPIs with deltas, SVG revenue chart,
pipeline, category bars, top sellers, low stock; orders with state machine + optimistic update + CSV;
products CRUD with live preview + soft delete/undo; coupons; customers + CSV), 404, error/empty/loading states,
dev panel, AR/EN, light/dark, mobile-first.

**Decisions:**
- Product photos are procedural SVG illustrations: brand-consistent, tiny, and recolour per variant.
- Single entry chunk (React + shell, 105 KB gz) instead of more splitting: fewer round trips won on mobile LCP.
- Prerender + hydrate the Arabic home; other routes / English replace the prerender (hidden by `theme.js`).
- Cart lives on the device, but totals are always re-quoted by the API (never trusted client-side).

**Bugs found and fixed during review:** card fields hidden by an over-broad CSS selector; cart drawer staying open
across navigation; route change overwriting the cart saved by another tab; theme script path doubled by Vite base;
chart text scaling with width; stale chunks after a deploy (now auto-reload once).

**What's left / known limits:**
- Mobile LCP is 2.9 s under Lighthouse's simulated slow 4G (budget 2.5 s). The LCP is the hero paragraph
  re-painting when the 42 KB Arabic body font arrives. Options: subset the font to the used glyphs (≈ −60%),
  or `font-display: optional` for the body face.
- Backend repo link is a placeholder (`github.com/abood352`) until the API exists.

## 2 · Sufra — notes

**Done:** home (greeting, cuisine rail, offers, reorder, favourites, filters/sort), restaurant (brand hero, sticky
category tabs with scroll-spy, popular row, quick add), item sheet (required/optional option groups, live price,
kitchen note), one-restaurant cart (replace prompt, coupons, courier tip outside VAT, saved card / Apple Pay /
cash), location sheet (saved addresses or a pin on the SVG map; prices and ETAs follow the point), phone + OTP
sign-in, live tracking (status, demo-clock ETA, street-routed courier with trail, cancel window, rating, reorder),
orders, account, search (restaurants + dishes), and the **restaurant tablet** (#/partner): live board in four
columns with chime, accept with prep time / decline with reason, cooking progress, ready; pause; menu availability
and prices; today's stats; history.

**Decisions:**
- Realtime without a server: the mock DB syncs across tabs through the storage event, and live screens poll.
  Production swaps in a WebSocket channel (documented in the contract).
- A tab opened on #/partner keeps its own session (token key), so one browser can be customer and restaurant.
- Orders run on a 20× clock so the whole lifecycle can be watched in about two minutes; the demo restaurant
  auto-accepts after 60 s, others after 15 s.
- Map is hand-drawn SVG (districts, street grid, boulevards); routes follow streets; no map SDK or key.
- Tip is excluded from VAT; tips go 100% to the courier.

**Bugs found and fixed during review:** session read before the token key was configured (protected pages bounced
to sign-in after a reload — **also fixed in Raff**); badge/banner text contrast in dark mode; invalid ARIA roles on
the cuisine rail; pins jumping to the map origin (CSS animation overriding the SVG transform); stepper not
completing on delivery; dev pill covering the partner sidebar.

**Shared-core changes:** db cross-tab sync (`onExternalChange`), query polling (`refetchMs`), `Link` respects
`target="_blank"`. Raff unaffected apart from the session fix.

## 3 · Dar — notes

**Done:** home (hero search, cities with live counts, below-market deals, rentals), search (URL-driven filters,
quick type chips, filter dialog, sort incl. "best deal", pagination, list ↔ map split with hover-linked pins,
"search this area" by map box, save search with alerts), listing (façade / living / bedroom / generated floor plan,
facts, features, price vs. district median bar, price history, nearby places with mini map, mortgage calculator,
rent instalments, licences, similar homes), compare (up to 3, best value per row), saved (favourites + saved
searches), viewings (upcoming / past, accept a proposed time, cancel), simulated national digital ID sign-in
(number-matching, polling, demo accounts), account, and the **broker dashboard** (#/agent): KPIs, 30-day chart,
top listings, listings table (inline price edit with change preview, sold / rented / re-list), viewing requests
(confirm, propose another time, decline, done), and a 4-step new-listing wizard (type cards, a pin on the map picks
the district, details, price with a district-based suggestion, REGA ad-licence format, live preview card).

**Decisions:**
- Search state lives entirely in the URL; a saved search is just its query.
- Prices always carry context: % vs. the district median per m² on cards, the listing page and compare.
- Finance follows Saudi rules (SAMA LTV 90% / 70%, 5% RETT with the first-home exemption up to SAR 1M,
  2.5% brokerage cap) and says it is an estimate.
- Viewing slots run 16:00–21:00, none on Friday before 17:00, and an agency can't be double-booked (server rule).
- Sign-in mirrors the national digital ID number-matching flow and is clearly labelled as a simulation.
- Map pins are sized in screen pixels (ResizeObserver), the active pin draws on top, and tall phone panels fit
  the whole map instead of cropping its middle.

**Bugs found and fixed during review:** pins too small in compact maps; click / drag maths assumed the SVG filled
its box (wrong with slice fitting); the hovered pin drew under its neighbours; a signed-in seeker opening the agent
page had no way to switch accounts; agent badges used the seeker's wording; the mobile search bar was sticky and
took a third of the screen; seeded descriptions disagreed with the bathroom count; English search-title casing.

**Shared-core change:** `navigate()` now swallows the expected rejection when a newer navigation skips a View
Transition (it surfaced as an uncaught AbortError). Raff and Sufra benefit with no other change.

## 4 · Nuzul — notes

**Done:** home (trip bar with "this weekend", types, places free this weekend, destinations, top rated, host
call-out), search (dates filter out booked places and show the whole-stay price; types, private pool, instant book,
families / groups, amenities, max nightly price, sort, pagination), place page (gallery mosaic + lightbox,
host, highlights, amenities, two-month calendar with nightly prices and booked nights, house rules, cancellation
policy, reviews with breakdown and "more", sticky booking card / mobile action bar with a live quote), checkout
(mada, Apple Pay, Tabby schedule, promo codes validated by the API, note to host, policy consent), trips (upcoming /
past / cancelled), trip page (booking celebration, door code revealed at noon on arrival day, refund preview before
cancelling, star review after the stay), saved, phone OTP sign-in with demo accounts, account, and the **host
dashboard** (#/host): revenue / occupancy / requests / rating, request inbox with accept / decline, 6-month revenue
chart, next arrivals, calendar per place (select nights → custom price, reset, close, reopen; booked nights can't be
closed), and per-place weekday / weekend / cleaning prices with an instant-book switch.

**Decisions:**
- One pricing module (`src/api/stay.ts`) for the UI preview and the server: Thursday and Friday are weekend nights,
  peak dates are weekend + 20%, 10% off 7+ nights, VAT 15% on nights + cleaning, deposit held apart.
- Refunds are shown as an amount before the guest confirms, computed from the policy and the time to check-in.
- Requests (non-instant places) hold the dates and become confirmed or declined by the host.
- The seed is relative to today, so the demo always has a stay starting today (door code visible), an upcoming
  weekend, a past stay to review and two waiting host requests.
- Fonts: Lalezar + Almarai were the first choice, but their Arabic files (52 KB + 31 KB) pushed mobile LCP to
  2.8–3.1 s. Rubik 400/700 alone (17 KB) brought it to 2.4 s.

**Bugs found and fixed during review:** the prerendered home painted before the trip bar's stylesheet (a lazily
loaded chunk), shifting the page (desktop CLS 0.32) — the build now inlines small first-screen chunk CSS; past days
were selectable in the host calendar; compact "1.2k" prices hid real differences; repeated place names got number
suffixes; the host saw the guest's "awaiting host" wording; the booking list overflowed its panel; the 3-photo gallery
left an empty row; the bottom tab bar sat under the booking bar on phones; "2 ليالٍ" instead of "ليلتان".

**Shared-core change:** `t()` supports plural forms (`key#one`, `#two`, `#few`, `#many` via `Intl.PluralRules`);
dictionaries without them behave exactly as before, so Raff, Sufra and Dar are unaffected.

## 5 · Mawid — notes

**Done:** home (hero search by specialty / city / female doctor, 8 specialties, doctors free today, how it works,
insurers, clinic call-out), doctors search (URL-driven filters: specialty, city, gender, video visits, insurer,
language, Arabic-normalised name search, sort incl. soonest, pagination; cards with the next free time and three
quick slots), doctor page (profile, clinic and accepted insurers, reviews, 14-day strip with Hijri dates, slot grid
with prayer breaks shown as dividers, visit type, live price), 4-step booking wizard (who → time → details & payment
→ review; family members added inline; insurance copay, mada, Apple Pay, cash; draft persisted), appointments
(upcoming / past / cancelled), appointment page (celebration once, visit timeline, deterministic QR-style check-in
code, live queue position, video join, reschedule, cancel with the 2-hour rule, add to calendar `.ics`, follow-up,
review, receipt with the insurance approval number), family, phone OTP sign-in, and the **reception** dashboard
(#/clinic): per-doctor timeline with a moving "now" line and shaded prayer windows, check-in / start / complete /
no-show, waiting queue, time-off blocks with a conflicts warning, 7-day stats (no-show rate, average wait).

**Decisions:**
- One rules module (`src/api/clinic.ts`) for slots, prayer breaks, pricing, cancel rule and `.ics`, shared by UI and mock.
- Prayer windows are fixed approximations (Dhuhr 12:00–12:40, Asr 15:20–15:50, Maghrib 17:50–18:20); production would
  compute them per city and date.
- Insurance copay is 20% capped at SAR 100 with no VAT; cash and card carry 15% VAT.
- Times use the device clock (the demo targets Saudi users); production should evaluate everything in Asia/Riyadh.
- Seed dates are relative to when it first runs, so a late-evening first visit shows a quieter "today".

**Reviews:** code and UI reviews ran before the first commit and 17 fixes landed: impossible dates rejected, stale draft
dates in the wizard, `.ics` floating local times with line folding, no-show only on or before the day, the patient's
own slot not shown as taken when rescheduling, WCAG contrast tokens, 44 px touch targets, a sticky timeline time rail.

**Known limits:** a video visit can't pass through reception (check-in is rejected for video), so it can only end as
cancelled or no-show; creating a time-off block doesn't cancel overlapping bookings (it reports a count); reminders
and insurer eligibility are documented for the backend but not simulated.

## 6 · Qist — notes

**Done:** home (hero, live instalment calculator, how it works, partner stores, plain-language trust section with the
late-fee rule, FAQ, merchant call-out), partner stores and store pages, Qist checkout (plan radiogroup with schedule
previews and ineligibility reasons, saved / new / Apple Pay payment, limit before and after, consent, declined-card
and over-limit handling), identity and eligibility check (approved / pending / declined with reasons), my plans (limit
ring, due this month, late filter), plan detail (instalment timeline, pay one, early settlement, autopay), upcoming
payments by week, wallet (add, remove with consequences, default), phone OTP sign-in, and the **merchant** dashboard
(#/merchant): KPIs and 14-day sales, orders with a detail dialog (customer schedule, fee and net settlement), full or
partial refund that reshapes the unpaid instalments, and the settlement schedule.

**Decisions:**
- One rules module (`src/api/plans.ts`): schedules (cents distributed so the sum is exact; month-end clamping),
  eligibility, late fees, limit and increases, refunds, merchant fee (6% + SAR 1) and settlement date (T+2 working days).
- Late fee is a clearly labelled DEMO rule inspired by SAMA's BNPL rules: SAR 29 per late instalment, capped at 20% of
  the order and at two per plan, late from the day after the due date; everything labelled "free" carries "as long as you
  pay on time".
- Instalments are paid in order, early settlement has no penalty, and autopay stops at the first late instalment.
- The browser has no background jobs, so autopay runs when the app is opened (for due, not late, instalments).
- Demo data is rebuilt daily for the demo accounts only (so a due-soon and a late payment always exist) while
  accounts created by visitors are kept.
- Fonts: Tajawal only (~9 KB Arabic subset) — after Nuzul, the first-screen font budget decides the typeface.

**Reviews:** code and UI reviews ran before the first commit; 17 fixes landed, notably autopay respecting payment order,
polling for pending eligibility after a reload, the Mastercard 2-series range, a double-submit guard on checkout,
refund-aware on-time counting for limit increases, merchants no longer seeing card details, late instalments marked by
pattern as well as colour, honest "free" wording, and a remove-card dialog that names the affected autopay plans.

**Known limits:** the mock receives full card numbers (a real backend must use tokenisation and never see them);
`cancelled` plan status exists but nothing produces it yet; conversion uplift in the merchant overview is illustrative;
the merchant is settled per order at T+2, not per instalment.

## 7 · Sada — notes

**Done:** home (hero search, tonight strip with doors countdown, featured carousel, categories, coming-soon with a
live countdown), events list (URL-driven filters, status ribbons), event page (price tiers with availability, venue map
preview, policies, disabled-state reasons), virtual waiting room for hot on-sales, the **seat map** (group type →
two-level SVG: venue overview heat by price tier and availability → section view with every seat; pan / zoom / pinch;
roving-tabindex keyboard model; best-available; "choose without map" form; live 5 s status polling; 8-minute hold with
a server-time countdown), checkout (named tickets, ID last 4, promo codes, payment, hold expiry handling), my tickets,
full-screen ticket with a QR that rotates every 30 s, transfer to a friend (pending / accept / decline / cancel), refund
with exact amounts, and the **organizer** dashboard (#/organizer): sales and sell-through per event, pause / resume,
a section- and seat-level occupancy heat map, and a gate scanner simulator with live per-gate counters.

**Decisions:**
- Venue geometry is generated procedurally in one shared module (`src/api/venues.ts`): stadium 5,968 seats / 12 sections,
  theatre 898, arena 2,500 seats + 1,500 standing, a festival ground with 11,800 standing places in 4 zones.
- Seat state is never colour-only: hatch = held, × = sold, ✓ + ring = mine, wheelchair glyph = accessible, corner mark = companion.
- The section view is one SVG with event delegation (a section can hold 600 seats); status polling only refreshes the open section.
- Rules: max 6 per order and 12 per user per event; family sections need a family booking; an accessible seat needs an
  adjacent companion; ticket prices include VAT, the 5% service fee carries 15% VAT and is not refundable except when the
  event is cancelled; refunds close 48 h before the start.
- The rotating QR is time-windowed (30 s, current + previous window accepted); a transfer issues a new ticket code that
  kills the old QR. Scan precedence is documented in `docs/api-contract.md`.
- Fonts: Reem Kufi 700 (display, ~9 KB) + Tajawal (text); after Nuzul's Lalezar/Almarai result, the first-screen font budget decides.
- Below-the-fold Home sections render after mount so the prerendered HTML never contains a suspended boundary (that caused a
  hydration warning, React #419).

**Reviews:** the data layer was reviewed first (past events could still be sold, a lone accessible seat was suggested without a
companion, another company's event answered 403 instead of 404, demo-order seats could collide with pre-sold seats, refunds on a
cancelled event, per-day sales including refunded orders), then the UI and the page logic (double-submit guards, a checkout
"processing" timer that re-appeared after errors, stale selection after reload, hold countdown vs. server clock, a stale scanner
result after a failed scan, queue window expiry, the mobile tray covering the tab bar, touch targets in the seat map, the wheel trap,
constant aria-live announcements). All were applied before the first commit.

**Known limits:** the mock's payment never declines; the 12-ticket cap is enforced on holds only (not on best-available);
tickets exist only for orders (pre-sold inventory has no ticket records); refunds are all-or-nothing per order and buyer-only;
there is no real wallet pass, only a labelled demo action.

## 8 · Midad — notes

**Done:** home with a quick-try box and template shortcuts, the chat (streamed word-by-word answers with stop / regenerate / resume,
edit-and-resend with branches, quick actions: shorter / longer / formal / friendly / rephrase / translate ar↔en / grammar / tashkeel, rich blocks
with tables and code + copy, tone / length / dialect popover, guest limit and daily quota states), 17 templates with typed fields,
a documents editor (autosave, selection actions with a word-level diff preview, versions + restore, export), searchable history with
archive and undoable bulk delete, usage and plans, settings, OTP login with one-tap demo accounts.

**Decisions:**
- No real model. A deterministic template-based Arabic generator (`src/api/{compose,generator,banks,tone}.ts`) answers; regenerate rotates variants. The footer says so plainly.
- The prompt's own wording beats saved settings: "رسالة رسمية" yields a formal letter even if the saved tone is friendly.
- Streaming contract: `/chat/send` → handle, `/chat/stream` → word chunks paced on the client (abort, resume with `from`), `/chat/commit` records done / stopped. Docs describe the SSE equivalent for a real backend.
- Guests are identified by a local id; their counter survives login/logout so logging out never grants fresh free messages; their chats merge into the account once (`merged:<id>`).
- Refused, empty and too-long prompts never count against the quota; the 429 carries `details.resetAt` (next Riyadh midnight).
- First-screen budget: Tajawal + Reem Kufi only, entry script injected after first paint (theme.js), Home sections after mount with fixed-height placeholders.

**Reviews:** stream runner races (generation ids, stop during the in-flight request, double send), quota lock after reset, document autosave vs. AI edits vs. a newer server copy, version pruning order, history delete/undo timing; UI: drawer focus return and inert main, Enter on touch keyboards, 44px targets, AltGr shortcut collisions. All applied before the first commit.

**Known limits:** translation is a ~150-phrase dictionary (unknown words are kept in guillemets), tashkeel only vocalises known words, usage shows 7 days, no folders, the stream is one JSON response paced on the client (a real backend would use SSE).

# Portfolio projects log

Standalone, frontend-only products inspired by the most in-demand Saudi/Gulf digital products.
Each lives in `apps/<slug>/`, builds to `dist/projects/<slug>/`, and is served at
`https://abdulhadi.review/projects/<slug>/`. Shared plumbing is in `packages/core/`.

## Status

| # | Project | Inspired by | Status | Lighthouse mobile (P/A/BP/SEO) | Desktop | Initial JS (gz) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **رفّ Raff** — crafts store + merchant dashboard | Salla, Zid, Tamara | ✅ Built, in review | 91 / 100 / 100 / 100 · LCP 2.9 s | 100 / 100 / 100 / 100 | 105 KB + 7 KB mock + 2 KB home |
| 2 | سفرة Sufra — food delivery + restaurant screen | Jahez, HungerStation, Foodics | ⏳ Next | | | |
| 3 | دار Dar — real-estate listings with map | Aqar, Bayut, Sakani | ⏳ | | | |
| 4 | نُزُل Nuzul — chalets & vacation rentals | Gathern | ⏳ | | | |
| 5 | موعد Mawid — clinic booking | Vezeeta, Sehhaty | ⏳ | | | |
| 6 | قسط Qist — buy now, pay later | Tamara, Tabby | ⏳ | | | |
| 7 | صدى Sada — event ticketing with seat map | Webook | ⏳ | | | |
| 8 | مِداد Midad — Arabic AI writing assistant | HUMAIN Chat, ALLaM | ⏳ | | | |

The earlier unfinished in-portfolio demos for دار، سفرة، موعد، رفّ، مِداد were folded into this
list. Their `projects.ts` entries are kept as `draft: true` (hidden) until each standalone app ships.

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
- The 3D gallery wall has 6 screens and shows the first 6 projects; new projects appear in the simple site,
  details panel and screen-reader list. Adding wall slots is a separate change to `src/config/room.ts`.

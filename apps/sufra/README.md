# سفرة · Sufra

Food delivery with live order tracking and a restaurant tablet panel — frontend-only, deployed at
`https://abdulhadi.review/projects/sufra/`. Arabic (RTL) first with English, light/dark, phone-first.
The backend is an in-browser mock: payments, SMS codes, couriers, courier tracking and the map are simulated.

```bash
npm run dev:sufra       # from the repo root → http://localhost:5185/projects/sufra/
npm run build           # from the repo root → dist/projects/sufra/
```

**Try the realtime demo:** sign in as the demo customer, order from «بيت الكبسة»
(closed between 03:00 and 11:00 local time), then open `#/partner` in a second tab and sign in as the
restaurant manager. Accept the order there and watch the first tab update, then mark it ready and follow
the courier on the map. The demo clock runs 20× faster; an order left unanswered is accepted after 60 s.

The restaurant panel has an order board (accept, reject, ready, print an 80 mm ticket, copy the order text),
menu availability and prices, menu import from `name, price, category` lines with a restore button,
daily stats, and order history with CSV export.

Demo accounts: one-tap buttons on the sign-in page; the OTP is shown on screen in mock mode (`1234`).
Promo codes: `SUFRA20`, `FREEDEL`. Some restaurants also apply their own offer in the basket.

## Structure

```
src/
  api/          types.ts · services.ts · geo.ts (map, routes, delivery terms — shared by UI and mock)
  mock/         server.ts (routes, pricing, order clock) · seed.ts · data/{cuisines,restaurants}.json
  state/        cart (one restaurant) · quote · where (delivery point) · session (phone OTP) · context (partner tab) · store
  components/   Shell (header, tab bar, cart bar, location sheet) · MapView · ItemSheet · RestaurantCard
                Logo · Icon · ui · DevPanel (mock latency, failures, reset)
  pages/        Home · Restaurant · Search · Cart · Track · Orders · Auth · Account · NotFound
                partner/{Partner, ImportMenu, tools}
  i18n/         ar.ts · en.ts
  styles/       tokens.css · base.css
scripts/        prerender.mjs
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

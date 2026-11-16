# سفرة · Sufra

Food delivery with live order tracking and a restaurant tablet panel — frontend-only, deployed at
`https://abdulhadi.review/projects/sufra/`. Arabic (RTL) first with English, light/dark, phone-first.

```bash
npm run dev:sufra       # from the repo root → http://localhost:5185/projects/sufra/
npm run build           # from the repo root → dist/projects/sufra/
```

**Try the realtime demo:** sign in as the demo customer, order from «بيت الكبسة», then open
`#/partner` in a second tab and sign in as the restaurant manager. Accept the order there and watch
the first tab update, then mark it ready and follow the courier on the map. The demo clock runs 20× faster.

Demo accounts: one-tap buttons on the sign-in page; the OTP is shown on screen in mock mode (`1234`).
Promo codes: `SUFRA20`, `FREEDEL`.

## Structure

```
src/
  api/          types.ts · services.ts · geo.ts (map, routes, delivery terms — shared by UI and mock)
  mock/         server.ts (routes, pricing, order clock) · seed.ts · data/{cuisines,restaurants}.json
  state/        cart (one restaurant) · where (delivery point) · session (phone OTP) · context (partner tab)
  components/   Shell (header, tab bar, cart bar, location sheet) · MapView · FoodArt · ItemSheet · RestaurantCard
  pages/        Home · Restaurant · Search · Cart · Track · Orders · Auth · Account · partner/Partner
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

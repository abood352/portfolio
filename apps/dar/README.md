# دار · Dar

Real-estate search for Saudi buyers and renters with a broker dashboard — frontend-only, deployed at
`https://abdulhadi.review/projects/dar/`. Arabic (RTL) first with English, light/dark, phone-first.

```bash
npm run dev:dar         # from the repo root → http://localhost:5186/projects/dar/
npm run build           # from the repo root → dist/projects/dar/
```

**Try it:** search Riyadh on the map, drag it and press «ابحث في هذه المنطقة», add three homes to the
comparison, open a listing and play with the mortgage calculator. Sign in as the demo seeker, book a
viewing, then sign out, sign in as the demo agent and confirm it (or propose another time) from
«طلبات المعاينة». Publish a new listing with the four-step wizard and find it on the map.

Demo accounts: one-tap buttons on the sign-in page. The national digital ID sign-in is simulated and
approves itself after a few seconds.

## Structure

```
src/
  api/          types.ts · services.ts · finance.ts (mortgage, SAMA LTV, RETT, rent split — shared by UI and mock)
  mock/         server.ts (routes, search, slots, viewing lifecycle) · seed.ts · data/{cities,agencies}.json
  state/        session (digital-ID polling) · compare (up to 3) · query (search ↔ URL)
  components/   Shell · CityMap · PropertyArt (façades, interiors, floor plan) · ListingCard · Mortgage · BookViewing
  pages/        Home · Search · Listing · Compare · Saved · Viewings · Auth · Account · agent/{Agent, Wizard}
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

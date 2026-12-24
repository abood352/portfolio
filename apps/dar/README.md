# دار · Dar

Real-estate search for Saudi buyers and renters with a broker dashboard — frontend-only, deployed at
`https://abdulhadi.review/projects/dar/`. Arabic (RTL) first with English, light/dark, phone-first.

```bash
npm run dev:dar         # from the repo root → http://localhost:5186/projects/dar/
npm run build           # from the repo root → dist/projects/dar/
```

**Try it:** compare median prices per district on the home page, search Riyadh, drag the map and press
«ابحث في هذه المنطقة», add three homes to the comparison, open a listing and play with the mortgage
calculator. Sign in as the demo seeker, book a viewing, then sign out, sign in as the demo agent and
confirm it (or propose another time) from «طلبات المعاينة». Publish a new listing with the four-step
wizard and find it on the map. The agent can also delete a listing (with undo), export listings and
requests as CSV, and clear the sample listings («ابدأ بإعلاناتي») or bring them back. Keys: `/` jumps
to search, `N` opens a new listing (agents).

Demo accounts: one-tap buttons on the sign-in page. The national digital ID sign-in is simulated and
approves itself after a few seconds.

Everything runs in the browser on sample data. Identity verification, the city map, licence numbers and
brokerages are simulated or made up, no SMS or government service is called, and no payments are taken.

## Structure

```
src/
  api/          types.ts · services.ts · finance.ts (mortgage, SAMA LTV, RETT, rent split — shared by UI and mock)
  mock/         server.ts (routes, search, slots, viewing lifecycle) · seed.ts · copy.ts (sample ad texts) ·
                data/{cities,agencies}.json
  state/        session (digital-ID polling) · compare (up to 3) · query (search ↔ URL)
  components/   Shell · CityMap · PropertyArt (façades, interiors, floor plan) · PlotSketch · ListingCard ·
                Mortgage · BookViewing · ShareText (WhatsApp / copy) · DevPanel (`?dev`: latency, failures, reset)
  pages/        Home · Search · Listing · Compare · Saved · Viewings · Auth · Account · NotFound ·
                agent/{Agent, Wizard}
  styles/       tokens.css (light/dark palette) · base.css
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

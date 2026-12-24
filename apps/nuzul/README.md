# نُزُل · Nuzul

Weekend getaways — chalets, rest houses, desert camps, farms and mountain apartments — with nightly
pricing on a live calendar and a host dashboard. Frontend-only, deployed at
`https://abdulhadi.review/projects/nuzul/`. Arabic (RTL) first with English, light/dark, phone-first.

The backend is an in-browser mock: no money is charged, mada / Apple Pay / Tabby payments are
simulated, no SMS is sent, the self check-in code opens no real lock, and all places and bookings are
sample data.

Listings show the nightly rate for each day of the week, search has filters beside the results (in a
dialog on phones), a booking's details can be copied as text, and the host can enter bookings taken by
phone or WhatsApp and export bookings as CSV.

```bash
npm run dev:nuzul       # from the repo root → http://localhost:5187/projects/nuzul/
npm run build           # from the repo root → dist/projects/nuzul/
```

**Try it:** pick "this weekend" on the home page, open a chalet and choose dates on its calendar
(weekend nights are priced higher), book with the code `NUZUL50` and pay with Tabby. Open your trips:
one stay starts today and shows its door code (from 12:00), one is waiting for a review. Then sign in as
the demo host, accept a waiting request, set a custom price for a few nights and close a date — the
guest's calendar updates.

Demo accounts: one-tap buttons on the sign-in page; the code is shown on screen in mock mode (`1234`).
Add `?dev=1` to the address for a panel that slows or fails mock requests and resets the demo data.

## Structure

```
src/
  api/          types.ts · services.ts · stay.ts (nights, weekend & peak prices, VAT, refunds — shared by UI and mock)
  mock/         server.ts (availability, quotes, bookings, host calendar) · seed.ts (48 places, relative dates) · none.ts
  state/        session (phone OTP) · trip (dates + guests carried across pages) · store
  components/   Shell · UnitArt · RangeCalendar · TripBar · UnitCard · NightStrip · PriceBreakdown · bookingText · Icon · ui · DevPanel
  pages/        Home · Search · Unit · Checkout · Trips · Trip · Saved · Auth · Account · NotFound · PageFallback · host/Host
  i18n/         ar.ts · en.ts
  styles/       tokens.css · base.css
scripts/        prerender.mjs (first screen rendered at build time)
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

# نُزُل · Nuzul

Weekend getaways — chalets, rest houses, desert camps, farms and mountain apartments — with nightly
pricing on a live calendar and a host dashboard. Frontend-only, deployed at
`https://abdulhadi.review/projects/nuzul/`. Arabic (RTL) first with English, light/dark, phone-first.

```bash
npm run dev:nuzul       # from the repo root → http://localhost:5187/projects/nuzul/
npm run build           # from the repo root → dist/projects/nuzul/
```

**Try it:** pick "this weekend" on the home page, open a chalet and choose dates on its calendar
(weekend nights are priced higher), book with the code `NUZUL50` and pay with Tabby. Open your trips:
one stay starts today and shows its door code, one is waiting for a review. Then sign in as the demo
host, accept the waiting request, set a custom price for a few nights and close a date — the guest's
calendar updates.

Demo accounts: one-tap buttons on the sign-in page; the code is shown on screen in mock mode (`1234`).

## Structure

```
src/
  api/          types.ts · services.ts · stay.ts (nights, weekend & peak prices, VAT, refunds — shared by UI and mock)
  mock/         server.ts (availability, quotes, bookings, host calendar) · seed.ts (48 places, relative dates)
  state/        session (phone OTP) · trip (dates + guests carried across pages)
  components/   Shell · UnitArt · RangeCalendar · TripBar · UnitCard · PriceBreakdown
  pages/        Home · Search · Unit · Checkout · Trips · Trip · Saved · Auth · Account · host/Host
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).

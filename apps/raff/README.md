# رفّ · Raff

A handmade Saudi crafts store with a merchant dashboard — frontend-only, deployed at
`https://abdulhadi.review/projects/raff/`. Arabic (RTL) by default with English, light/dark, mobile-first.

```bash
npm run dev:raff        # from the repo root → http://localhost:5184/projects/raff/
npm run build           # from the repo root → dist/projects/raff/
```

Demo accounts: use the one-click buttons on the sign-in page (credentials live in `src/mock/seed.ts`).
Test card: `4111 1111 1111 1111`, any future expiry, 3-D Secure code `1234`.

## Structure

```
src/
  api/          types.ts (wire shapes) · services.ts (the only place with endpoint paths)
  mock/         server.ts (routes + business rules) · seed.ts · data/*.json · none.ts (real-API builds)
  state/        cart · session · wishlist · quote
  components/   Header, CartDrawer, ProductCard, ProductArt (SVG product illustrations), ui atoms
  pages/        Home, Shop, Product, Checkout, Order, Track, Auth, Account, admin/*
  i18n/         ar.ts · en.ts
  styles/       tokens.css · base.css
  entry-server.tsx + scripts/prerender.mjs   build-time prerender of the first screen
docs/           api-contract.md · database-schema.md · architecture.md · lighthouse.json
```

## Switching to the real backend

```bash
# apps/raff/.env.local
VITE_USE_MOCK=false
VITE_API_URL=https://api.example.com/api/v1
```

Then follow `docs/architecture.md → Moving from mock to real` (hosted card fields, 3-D Secure redirect, CSP `connect-src`).

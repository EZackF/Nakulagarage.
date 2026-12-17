# Step 1: Critical Security + Checkout Fixes

**Goal:** Close the auth/IDOR holes and make order totals, stock and shipping server-authoritative. Payment stays manual via WhatsApp.

**Verification:** `npm test`, `npm run lint`, `npm run build` (baseline before work: lint and build pass, one pre-existing esbuild `import.meta` warning in `server.ts`).

Already gone from the working tree before this step (no work needed): `/api/rewards/earn`, `/api/orders/:id/pay`, lucky draw, suggestions, AI chat, fake QR/simulation button in the checkout modal.

## Tasks

1. **Test setup**: vitest + supertest, Prisma mocked (`tests/setup.ts`, `tests/helpers.ts`).
2. **Auth roles** (`app.ts`): `authenticateAdmin` requires `role: 'admin'`, `authenticateUser` requires `role: 'customer'` + `userId`, tokens with `purpose` (password reset) are rejected; HS256 pinned. `/api/auth/me` GET/PUT use `authenticateUser`.
3. **Order IDOR** (`app.ts`, `OrderHistory.tsx`): `/api/orders/customer` returns the logged-in customer's orders by `userId`, guests must give email + phone.
4. **Server-authoritative orders** (`app.ts`, `src/lib/pricing.ts`): validate items/quantity, price from DB with product + member discount, stock decremented atomically in `$transaction`, shipping computed server-side (RajaOngkir or flat-rate), status `Pending`, item snapshot from DB, escaped email HTML, no write after headers sent. Metrics/chart count only paid statuses.
5. **Status integrity**: `update-status` accepts only `Pending | Paid | Processing | Shipped | Delivered`.
6. **Reset password**: normalized email, `resetLink` never returned in production, escaped name.
7. **Frontend checkout** (`App.tsx`): no auth `console.log`, one WhatsApp message builder (single encoding, no "sudah melakukan pembayaran", no popup-blocked auto open), detail quantity honoured and capped at stock, selected JNE service kept, cart prices from `pricing.ts` with a visible member-discount row, duplicated loading block removed.
8. **Hygiene**: `.env.example` documents `RESEND_API_KEY`, `EMAIL_FROM`, `BASE_URL`; `/~/` and `.hermes/` ignored.

## Follow-up (remind the user after Step 1)

**Step 2: UI/UX & frontend**: router with real URLs/back button/product deep links; Sign In page broken on mobile; wishlist persistence and visible heart on mobile; accessibility (buttons instead of clickable divs, aria-labels, modal Esc/focus, contrast/tiny text); consistent Indonesian; code splitting (884 KB bundle, lazy AdminDashboard/recharts); nested components remounting in ProductCatalog; image lazy loading; SEO (`lang="id"`, favicon, robots/sitemap routing in vercel.json, security headers, `dist/*.cjs` exposure); rate limiting on serverless (`trust proxy`, shared store); Prisma money as Int and JSON columns; cleanup of `cb.py`, `.hermes/`.

**Step 3: Features**: decide on Lucky Draw, Member Rewards, Newsletter, Feature Suggestion (currently removed from the working tree); AI chat cost limits if it comes back; optional payment gateway (Midtrans/Xendit with webhook).

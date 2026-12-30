# NakulaGarage

Toko online suku cadang Toyota klasik & JDM (AE86, Corolla KE70, Starlet KP61, Celica, Land Cruiser FJ40, Crown, Kijang, dan model retro Jepang lainnya).

## Stack
- **Frontend:** React 19, Vite 6, Tailwind CSS 4, TypeScript
- **Backend:** Express 4, Prisma ORM (MySQL), Better Auth, Midtrans QRIS, RajaOngkir V2, Cloudflare R2, Resend
- **Hosting:** Vercel (`dist/api.mjs` + static `dist/`)

## Menjalankan Secara Lokal

1. Install dependensi:
   ```bash
   npm install
   ```
2. Salin template environment dan isi kredensial lokal:
   ```bash
   cp .env.example .env
   ```
3. Terapkan migrasi database MySQL:
   ```bash
   npx prisma migrate deploy
   ```
4. Jalankan server pengembangan (`http://localhost:3000`):
   ```bash
   npm run dev
   ```

## Perintah Penting
- `npm run lint` — TypeScript check (`tsc --noEmit`)
- `npm run build` — Build frontend Vite + bundle `dist/server.mjs` dan `dist/api.mjs`
- `npm test` — Jalankan seluruh test suite Vitest

Untuk panduan setup & migrasi database produksi, lihat [prisma-production/README.md](prisma-production/README.md).

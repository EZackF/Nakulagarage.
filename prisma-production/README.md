# Database produksi baru

Baseline ini untuk database MySQL **kosong**, bukan database yang sudah berisi data. Riwayat `prisma/migrations` lama belum lengkap dan database lokal tidak memiliki tabel riwayat migrasi Prisma. Jangan jalankan baseline ini pada database yang sudah ada.

1. Pilih MySQL terkelola yang dapat diakses Vercel, mendukung TLS, backup terjadwal dan pemulihan. Pisahkan database produksi dan preview.
2. Buat akun migrasi dengan izin DDL pada database itu saja. Simpan URL-nya di lingkungan terminal yang aman sebagai `DATABASE_URL`, lalu jalankan `npx prisma migrate deploy --schema prisma-production/schema.prisma` dan `npx prisma migrate status --schema prisma-production/schema.prisma`. Jangan jalankan migrasi otomatis saat build.
3. Buat akun aplikasi terpisah dengan `SELECT`, `INSERT`, `UPDATE`, dan `DELETE` pada database tersebut saja. Tanpa `GRANT OPTION`, DDL atau hak global. Aktifkan TLS dan verifikasi identitas server sesuai penyedia. Simpan URL akun aplikasi sebagai `DATABASE_URL` sensitif di environment Production Vercel. Jangan gunakan kredensial migrasi di Vercel.
4. Aktifkan backup terjadwal dan retensi sesuai kebutuhan bisnis. Uji pemulihan ke database terpisah, periksa jumlah dan contoh data, dan catat waktu pemulihan. Lindungi backup karena berisi data pelanggan. Backup yang belum dipulihkan untuk uji belum terverifikasi.
5. Impor produk yang sudah diverifikasi secara terpisah setelah baseline selesai. Jangan impor sesi admin atau data uji. Verifikasi hasil sebelum mengarahkan trafik produksi.

Setelah baseline dipakai, migrasi berikutnya harus ditambahkan ke `prisma-production/migrations`. Jaga `prisma-production/schema.prisma` sinkron dengan `prisma/schema.prisma` dan uji migrasi pada salinan sebelum produksi. Jangan ubah baseline yang sudah diterapkan.

## Adopsi Better Auth pada database yang sudah memakai baseline produksi

1. Pulihkan backup ke database terpisah. Uji migrasi dan login di salinan tersebut terlebih dahulu. Pada salinan MySQL lokal yang sudah punya tabel Better Auth, jalankan `npm run migrate:better-auth-local` dengan `DATABASE_URL` milik salinan. Perintah ini memakai SQL backfill produksi dan gagal jika akun sudah terikat ke pelanggan lain.
2. Sebelum mengganti versi aplikasi, hentikan sementara pendaftaran dan perubahan kredensial, lalu jalankan `prisma migrate deploy` dengan schema produksi dan cek statusnya. Migrasi menyalin hash password dan ID Google lama ke Better Auth dengan mempertahankan `User.id` serta kredensial Better Auth yang sudah ada. Konflik kepemilikan akun harus diselesaikan sebelum cutover.
3. Pastikan pelanggan lama bisa masuk dengan password atau akun Google mereka, dan pesanan tetap terhubung ke ID lama. Email yang belum terverifikasi harus diverifikasi lewat alur login. Gunakan pengirim Resend yang sudah diverifikasi sebelum membuka trafik.

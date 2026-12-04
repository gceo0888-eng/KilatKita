# KilatKita Backend — Neon + Vercel

Backend Node.js untuk KilatKita dengan:
- Registrasi dan login
- Token sesi bertanda tangan
- Saldo dan ledger
- Katalog produk
- Pemesanan Digiflazz
- Top up Midtrans
- Webhook Midtrans dan Digiflazz
- PostgreSQL Neon

## Struktur

```text
backend/
├── api/
│   └── [...path].js
├── src/
│   ├── server.js
│   ├── providers.js
│   └── db.js
├── package.json
├── vercel.json
└── .env.example
```

## 1. Buat database Neon

1. Buat project PostgreSQL di Neon.
2. Salin connection string dari Neon Dashboard.
3. Tambahkan sebagai `DATABASE_URL` di Vercel.
4. Gunakan connection string pooled Neon bila tersedia.
5. Tabel dibuat otomatis saat endpoint pertama kali dipanggil.

## 2. Root Directory Vercel

Jika folder backend berada di dalam repository KilatKita, atur:
- Vercel Project → Settings → General → Root Directory
- Pilih folder `backend`
- Framework Preset: Other
- Build Command: kosongkan / biarkan default
- Output Directory: kosongkan
- Install Command: `npm install`

Jika isi ZIP ini diunggah sebagai root repository tersendiri, Root Directory cukup `.`.

## 3. Environment Variables Vercel

Tambahkan semua variabel dari `.env.example` di:
Vercel → Project → Settings → Environment Variables

Wajib untuk fungsi inti:
- `DATABASE_URL`
- `APP_SECRET` (minimal 32 karakter acak)

Untuk integrasi pembayaran dan distributor:
- `MIDTRANS_SERVER_KEY`
- `MIDTRANS_IS_PRODUCTION`
- `DIGIFLAZZ_USERNAME`
- `DIGIFLAZZ_API_KEY`
- `DIGIFLAZZ_WEBHOOK_SECRET`
- `ADMIN_KEY`

`ALLOWED_ORIGIN` harus berisi origin frontend, misalnya `https://nama-frontend.vercel.app`.
Untuk lebih dari satu origin, pisahkan dengan koma.

Setelah mengubah Environment Variables, lakukan Redeploy.

## 4. Deploy

1. Push folder backend ke GitHub.
2. Import repository ke Vercel.
3. Atur Root Directory sesuai lokasi folder backend.
4. Tambahkan Environment Variables.
5. Deploy.

## 5. Endpoint

- `GET /api/health` (Vercel) atau `GET /health` (lokal)
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/me`
- `GET /api/products`
- `GET /api/wallet`
- `GET /api/orders`
- `POST /api/orders`
- `POST /api/topups`
- `POST /api/admin/sync-products`
- `POST /api/webhooks/midtrans`
- `POST /api/webhooks/digiflazz`

Endpoint terproteksi memakai:
`Authorization: Bearer TOKEN`

Sinkronisasi produk admin memakai:
`x-admin-key: ADMIN_KEY`

## 6. Pengaturan webhook

Atur URL notifikasi Midtrans ke:
`https://DOMAIN-BACKEND-VERCEL/api/webhooks/midtrans`

Atur URL webhook Digiflazz ke:
`https://DOMAIN-BACKEND-VERCEL/api/webhooks/digiflazz`

Pastikan format signature dan secret webhook cocok dengan konfigurasi resmi akun provider kamu. Uji di sandbox terlebih dahulu.

## 7. Catatan penting

- Jangan commit file `.env` atau secret ke GitHub.
- Neon menyimpan data secara persisten; jangan kembali memakai SQLite lokal di Vercel.
- Gunakan Midtrans Sandbox sebelum produksi.
- Pastikan akun Digiflazz dan webhook telah aktif.
- Backend ini tidak otomatis membuat saldo; saldo hanya bertambah setelah notifikasi pembayaran Midtrans yang signature-nya valid.
- Pesanan yang mengalami timeout tetap Pending sampai hasil provider dapat dipastikan. Ini mencegah refund keliru ketika provider sebenarnya sudah memproses pesanan.
- Untuk produksi, tambahkan pemantauan webhook, rekonsiliasi transaksi, kebijakan retry, dan audit keamanan.
- Verifikasi kembali spesifikasi webhook Digiflazz dengan dokumentasi/konfigurasi akun terbaru sebelum transaksi sungguhan.

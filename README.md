# KilatKita 1.0

Marketplace digital: pulsa, paket data, top up game, gift card, PPOB, tiket, dan program reseller.

## Dua mode
- **Demo** (`api.baseUrl` kosong di `assets/js/config.js`): berjalan tanpa server, data hanya di perangkat, berlabel demo.
- **Live** (`api.baseUrl` diisi alamat backend): login, saldo, top up, dan pesanan nyata lewat server. Label demo hilang otomatis.

## Struktur
```
index.html, pages/*.html        halaman
assets/css, assets/js           tampilan dan logika (config.js = semua pengaturan)
assets/images                   logo dan favicon
server/                         backend (Node 22, tanpa paket npm)
```

## Mengubah tampilan (semua dari assets/js/config.js)
Nama, logo, favicon, warna, font, ikon (`icons`), banner, layanan, kategori, produk.
Ganti ikon: `icons: { phone: "assets/icons/pulsa.svg" }`.

## Pasang frontend (GitHub Pages)
Unggah isi folder (kecuali `server/`) ke repository, lalu Settings, Pages, branch `main`, `/ (root)`.

## Pasang backend (wajib untuk mode live)
1. Siapkan akun: Midtrans (payment gateway) dan Digiflazz (distributor). Uji dulu di sandbox/mode development.
2. Host folder `server/` di layanan yang mendukung Node 22 (Render, Railway, VPS).
   Perintah jalan: `npm start`. Simpan disk/volume untuk file database (`DB_FILE`).
3. Isi environment sesuai `server/.env.example`. Jangan unggah `.env`.
4. Di dashboard Midtrans: Notification URL = `https://API-ANDA/webhooks/midtrans`.
   Di Digiflazz: Webhook URL = `https://API-ANDA/webhooks/digiflazz`, isi secret yang sama dengan `DIGIFLAZZ_WEBHOOK_SECRET`.
5. Tarik produk: `POST https://API-ANDA/api/admin/sync-products` dengan header `x-admin-key: ADMIN_KEY`.
6. Isi `api.baseUrl` di `assets/js/config.js` dengan alamat API (HTTPS), set `ALLOWED_ORIGIN` ke alamat situs, lalu unggah ulang.
7. Sesuaikan `categoryMap` dan `brandIds` di config agar kategori/merek distributor cocok dengan kategori di aplikasi.

## Status fitur
Teruji lokal dengan penyedia tiruan: daftar, login, saldo, top up, webhook (anti ganda), pesanan, refund otomatis, saldo kurang, tanda tangan webhook.
Belum diuji ke akun Midtrans/Digiflazz asli: lakukan uji sandbox sebelum dipakai publik.
Belum ada: panel admin, reseller mode live (disembunyikan di mode live), ganti profil/kata sandi, lupa kata sandi, cek ulang pesanan Pending otomatis.
Catatan hukum: usaha PPOB dan pembayaran biasanya perlu legalitas usaha sesuai syarat gateway dan distributor.

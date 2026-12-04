/* ==========================================================================
   KILATKITA - KONFIGURASI TERPUSAT
   Semua nama, logo, ikon, warna, banner, layanan, dan produk diatur di file ini.

   PANDUAN CEPAT
   - Nama / logo / favicon : appName, logo, favicon
   - Warna dan font        : theme
   - Ikon                  : icons (ganti ikon mana pun, lihat contoh di bawah)
   - Banner                : banners (title, description, cta, bg atau image)
   - Layanan beranda       : services
   - Kategori dan produk   : categories dan productDetails
   - Server (mode live)    : api.baseUrl. Kosong = mode demo (data hanya di perangkat).
                             Isi alamat backend = mode live (login, saldo, pesanan nyata).
   ========================================================================== */
/* KilatKita - konfigurasi terpusat. Semua komponen mengambil data dari sini.
   Ubah nama, logo, tema, banner, layanan, kategori, dan produk di file ini. */
const APP_CONFIG = {
  appName: "KilatKita",
  tagline: "Marketplace digital dan reseller",
  description: "KilatKita: pulsa, top up game, gift card, PPOB, dan tiket dalam satu aplikasi.",
  logo: "assets/images/logo.svg",
  favicon: "assets/images/favicon.svg",

  /* Alamat backend. Contoh: "https://api.domainanda.com". Kosong = mode demo. */
  api: { baseUrl: "" },

  /* Ganti ikon: nama ikon -> path gambar (SVG/PNG, relatif dari root situs) atau isi path SVG.
     Contoh: icons: { phone: "assets/icons/pulsa.svg", bolt: "assets/icons/pln.png" }
     Nama ikon yang tersedia: lihat assets/js/services.js */
  icons: {},

  /* Mode live: pemetaan kategori distributor -> id kategori di bawah, dan merek -> id produk. */
  categoryMap: { "Pulsa": "pulsa", "Data": "pulsa", "Games": "game", "Voucher": "giftcard", "PLN": "ppob", "E-Money": "ewallet" },
  brandIds: { "MOBILE LEGENDS": "ml", "FREE FIRE": "ff", "TELKOMSEL": "telkomsel", "INDOSAT": "indosat", "XL": "xl" },

  theme: {
    primary: "#1683FF",
    accent: "#22D3EE",
    background: "#071426",
    surface: "#10243D",
    card: "#132B49",
    text: "#F4F8FF",
    muted: "#91A7C3",
    radius: "16px",
    font: "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif"
  },

  version: "1.0",

  /* DEMO: bukan akun atau uang sungguhan. balance = saldo awal simulasi */
  user: { name: "Pengguna Demo", balance: 250000 },

  wallet: { topupOptions: [20000, 50000, 100000, 250000, 500000], min: 10000, max: 5000000 },

  notifications: [
    { id: "n1", title: "Selamat datang di KilatKita", text: "Ini tampilan demo. Belum ada transaksi nyata.", time: "Hari ini" },
    { id: "n2", title: "Promo akhir tahun", text: "Contoh promo: lihat kategori Top Up Game.", time: "Kemarin" }
  ],

  banners: [
    { id: "b1", title: "Top up game, harga ringan", description: "Diamond Mobile Legends dan Free Fire.", cta: { label: "Lihat game", href: "pages/catalog.html?cat=game" }, bg: "linear-gradient(135deg,#1683FF,#0B4FB8)", icon: "gamepad", order: 1, active: true },
    { id: "b2", title: "Gift card resmi", description: "Google Play, Apple, Steam, PSN, Razer Gold.", cta: { label: "Pilih gift card", href: "pages/catalog.html?cat=giftcard" }, bg: "linear-gradient(135deg,#0E7490,#22D3EE)", icon: "gift", order: 2, active: true },
    { id: "b3", title: "Jadi reseller KilatKita", description: "Harga reseller dan laporan penjualan.", cta: { label: "Pelajari reseller", href: "pages/reseller.html" }, bg: "linear-gradient(135deg,#312E81,#1683FF)", icon: "store", order: 3, active: true }
  ],

  /* Layanan di dashboard. cat = id kategori, product = id produk (opsional) */
  services: [
    { id: "pulsa", name: "Pulsa", icon: "phone", cat: "pulsa", order: 1, active: true },
    { id: "data", name: "Paket Data", icon: "wifi", cat: "pulsa", order: 2, active: true },
    { id: "game", name: "Top Up Game", icon: "gamepad", cat: "game", order: 3, active: true },
    { id: "pln", name: "Token PLN", icon: "bolt", cat: "ppob", product: "pln-prabayar", order: 4, active: true },
    { id: "tagihan", name: "Tagihan", icon: "receipt", cat: "ppob", order: 5, active: true },
    { id: "ewallet", name: "E-Wallet", icon: "wallet", cat: "ewallet", order: 6, active: true },
    { id: "tiket", name: "Tiket", icon: "ticket", cat: "tiket", order: 7, active: true },
    { id: "lainnya", name: "Lainnya", icon: "grid", cat: "", order: 8, active: true }
  ],

  /* Kategori katalog. items: [id, nama]. target = isian yang dibutuhkan saat pesan */
  categories: [
    { id: "pulsa", name: "Pulsa dan Paket Data", icon: "phone", color: "#1683FF", order: 1, active: true,
      desc: "Isi ulang pulsa dan paket data semua operator.",
      target: { label: "Nomor HP", placeholder: "0812xxxxxxxx", pattern: "^(0|62)8[0-9]{8,12}$", error: "Masukkan nomor HP yang valid, misalnya 081234567890." },
      items: [["telkomsel","Telkomsel"],["indosat","Indosat"],["xl","XL"],["axis","Axis"],["tri","Tri"],["smartfren","Smartfren"]] },
    { id: "giftcard", name: "Gift Card", icon: "gift", color: "#8B5CF6", order: 2, active: true,
      desc: "Kode voucher digital untuk toko aplikasi dan game.",
      target: { label: "Email penerima kode", placeholder: "nama@email.com", pattern: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", error: "Masukkan alamat email yang valid." },
      items: [["gplay-idr","Google Play IDR"],["gplay-usd","Google Play USD"],["apple","Apple Gift Card"],["steam","Steam Wallet"],["psn","PSN Card"],["razer","Razer Gold"]] },
    { id: "ppob", name: "PPOB dan Tagihan", icon: "receipt", color: "#F59E0B", order: 3, active: true,
      desc: "Bayar listrik, air, BPJS, internet, dan tagihan lain.",
      target: { label: "ID pelanggan / nomor tagihan", placeholder: "Nomor pelanggan", pattern: "^[0-9A-Za-z]{6,20}$", error: "Masukkan ID pelanggan 6 sampai 20 karakter." },
      items: [["pln-prabayar","PLN Prabayar"],["pln-pasca","PLN Pascabayar"],["pdam","PDAM"],["bpjs-kes","BPJS Kesehatan"],["bpjs-tk","BPJS Ketenagakerjaan"],["internet-tv","Internet dan TV"],["cicilan","Cicilan pembiayaan"],["pasca-seluler","Pascabayar seluler"],["pbb","PBB"],["esamsat","e-Samsat"],["pgn","PGN"],["va","Pembayaran virtual account"]] },
    { id: "game", name: "Top Up Game", icon: "gamepad", color: "#EF4444", order: 4, active: true,
      desc: "Top up diamond dan item game dengan User ID.",
      target: { label: "User ID", placeholder: "ID akun game", pattern: "^[0-9]{5,20}$", error: "Masukkan User ID berupa angka, 5 sampai 20 digit." },
      items: [["ml","Mobile Legends"],["ff","Free Fire"],["pubg","PUBG Mobile"],["game-lain","Game lainnya"]] },
    { id: "ewallet", name: "E-Wallet", icon: "wallet", color: "#10B981", order: 5, active: true,
      desc: "Isi saldo dompet digital.",
      target: { label: "Nomor HP akun e-wallet", placeholder: "0812xxxxxxxx", pattern: "^(0|62)8[0-9]{8,12}$", error: "Masukkan nomor HP yang valid." },
      items: [["gopay","GoPay"],["ovo","OVO"],["dana","DANA"],["shopeepay","ShopeePay"],["linkaja","LinkAja"]] },
    { id: "tiket", name: "Tiket", icon: "ticket", color: "#06B6D4", order: 6, active: true,
      desc: "Tiket perjalanan. Pencarian jadwal butuh API distributor.",
      target: null,
      items: [["kereta","Kereta"],["pesawat","Pesawat"],["bus","Bus"]] },
    { id: "promosi", name: "Promosi Media Sosial", icon: "megaphone", color: "#EC4899", order: 7, active: true,
      desc: "Kampanye iklan dan promosi yang sah. Tidak ada followers, likes, atau views palsu.",
      target: null,
      items: [["iklan-berbayar","Kampanye iklan berbayar"],["promosi-konten","Promosi konten resmi"]] }
  ],

  /* Detail produk. variants: [label, harga tampilan]. Harga di sini hanya contoh. */
  productDetails: {
    "gplay-idr": { popular: true, icon: "play", color: "#22C55E", desc: "Voucher Google Play dalam rupiah.", variants: [["Rp 20.000",22000],["Rp 50.000",52000],["Rp 100.000",102000],["Rp 300.000",303000]] },
    "gplay-usd": { icon: "play", color: "#22C55E", desc: "Voucher Google Play dalam dolar AS.", variants: [["USD 5",85000],["USD 10",166000]] },
    "apple":     { popular: true, icon: "apple", color: "#94A3B8", desc: "Apple Gift Card untuk App Store dan layanan Apple.", variants: [["Rp 150.000",155000],["Rp 300.000",309000],["Rp 500.000",510000]] },
    "steam":     { popular: true, icon: "steam", color: "#3B82F6", desc: "Steam Wallet untuk game dan konten di Steam.", variants: [["Rp 45.000",47000],["Rp 90.000",93000],["Rp 250.000",256000]] },
    "psn":       { popular: true, icon: "gamepad", color: "#2563EB", desc: "PSN Card untuk PlayStation Store.", variants: [["Rp 100.000",103000],["Rp 250.000",257000],["Rp 500.000",512000]] },
    "razer":     { popular: true, icon: "gamepad", color: "#16A34A", desc: "Razer Gold untuk berbagai game dan layanan.", variants: [["Rp 50.000",52000],["Rp 100.000",103000],["Rp 200.000",205000]] },
    "ml":        { recommended: true, color: "#EF4444", desc: "Diamond Mobile Legends langsung ke akun dengan User ID.", variants: [["86 Diamond",22000],["172 Diamond",44000],["344 Diamond",88000],["706 Diamond",176000]] },
    "ff":        { recommended: true, color: "#F97316", desc: "Diamond Free Fire langsung ke akun dengan Player ID.", variants: [["70 Diamond",10500],["140 Diamond",20500],["355 Diamond",50000],["720 Diamond",100000]] },
    "pubg":      { recommended: true, color: "#EAB308", desc: "UC PUBG Mobile langsung ke akun.", variants: [["60 UC",15000],["325 UC",78000],["660 UC",155000]] },
    "pln-prabayar": { recommended: true, icon: "bolt", color: "#F59E0B", desc: "Token listrik prabayar.", variants: [["Rp 20.000",22500],["Rp 50.000",52500],["Rp 100.000",102500],["Rp 200.000",202500]] },
    "telkomsel": { recommended: true, icon: "phone", color: "#EF4444", desc: "Pulsa Telkomsel.", variants: [["Rp 5.000",6500],["Rp 10.000",11500],["Rp 25.000",26500],["Rp 50.000",51500],["Rp 100.000",101500]] },
    "indosat":   { variants: [["Rp 10.000",11500],["Rp 25.000",26500],["Rp 50.000",51500]] },
    "xl":        { variants: [["Rp 10.000",11500],["Rp 25.000",26500],["Rp 50.000",51500]] }
  },

  promos: [
    { id: "p1", title: "Cashback contoh 5%", text: "Untuk gift card pilihan. Contoh tampilan promo.", cat: "giftcard" },
    { id: "p2", title: "Diskon contoh top up game", text: "Berlaku untuk diamond. Contoh tampilan promo.", cat: "game" }
  ],

  reseller: {
    title: "Program reseller KilatKita",
    text: "Harga reseller, riwayat transaksi, dan laporan penjualan dalam satu tempat.",
    discount: 0.03,
    perks: [
      "Harga reseller lebih murah dari harga umum",
      "Riwayat transaksi dan laporan penjualan",
      "Katalog lengkap pulsa, game, gift card, dan PPOB"
    ]
  },

  nav: [
    { id: "home", label: "Beranda", icon: "home", href: "index.html", ready: true },
    { id: "catalog", label: "Katalog", icon: "grid", href: "pages/catalog.html", ready: true },
    { id: "transactions", label: "Pesanan", icon: "list", href: "pages/transactions.html", ready: true },
    { id: "wallet", label: "Dompet", icon: "wallet", href: "pages/wallet.html", ready: true },
    { id: "profile", label: "Profil", icon: "user", href: "pages/profile.html", ready: true }
  ]
};

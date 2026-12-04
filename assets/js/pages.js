/* KilatKita - halaman: beranda, katalog, produk, pesanan, dompet, profil, reseller. */
const Pages = (function () {
  "use strict";
  const C = APP_CONFIG;
  const ROOT = document.body.dataset.root || "";
  const esc = s => App.esc(s), rp = n => App.rp(n), $ = (s, e) => App.$(s, e), $$ = (s, e) => App.$$(s, e);
  const href = p => ROOT + p;
  const SVC_COLORS = { pulsa: "#38BDF8", data: "#22D3EE", game: "#F472B6", pln: "#FBBF24", tagihan: "#FB923C", ewallet: "#34D399", tiket: "#A78BFA", lainnya: "#94A3B8" };
  const PHONE_RE = /^(0|62)8[0-9]{8,12}$/, EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function setErr(id, msg) { const e = $("#" + id); if (!e) return; e.textContent = msg || ""; e.hidden = !msg; }
  function field(id, label, value, ph, o) {
    o = o || {};
    return '<label class="field"><span>' + esc(label) + '</span><input id="' + id + '" value="' + esc(value || "") + '" placeholder="' + esc(ph || "") + '" autocomplete="off"' + (o.mode ? ' inputmode="' + o.mode + '"' : '') + '><em class="err" id="' + id + 'Err" hidden></em></label>';
  }
  function searchBox(v) {
    return '<form class="search" id="searchForm" role="search" action="' + href("pages/catalog.html") + '">' + Icons.get("search", 20) +
      '<input type="search" name="q" id="q" placeholder="Cari pulsa, game, gift card" autocomplete="off" value="' + esc(v || "") + '" aria-label="Cari produk"></form>';
  }
  function openNotifications() {
    const own = Data.orders().slice(0, 3).map(o => ({ title: "Pesanan simulasi dibuat", text: o.name + " " + o.variant + " (" + o.id + ")", time: App.dt(o.at) }));
    const items = own.concat(C.notifications || []);
    App.modal({
      title: "Notifikasi",
      html: '<span class="badge">DEMO</span>' + items.map(n => '<div class="notif"><strong>' + esc(n.title) + '</strong><p>' + esc(n.text) + '</p><small>' + esc(n.time) + '</small></div>').join(""),
      actions: [{ label: "Tutup", kind: "ghost" }]
    });
  }
  function head(title, opts) {
    Nav.topbar($("#topbar"), Object.assign({ title: title }, opts || {})); Nav.bottom($("#bottomnav"));
  }

  /* ---------------- Beranda ---------------- */
  function home() {
    Nav.topbar($("#topbar"), { home: true }); Nav.bottom($("#bottomnav"));
    $("#btnBell").addEventListener("click", openNotifications);
    const services = C.services.filter(s => s.active !== false).sort(App.byOrder);
    const all = Catalog.products();
    const first = (Data.profile().name || "").trim().split(/\s+/)[0] || "Pengguna";
    $("#app").innerHTML =
      searchBox() +
      '<section class="balance"><div class="row"><span>Halo, ' + esc(first) + '</span><span class="badge">DEMO</span></div>' +
      '<div class="lbl">Saldo demo</div><div class="amount">' + rp(Data.balance()) + '</div>' +
      '<div class="actions"><a class="btn light sm" href="' + href("pages/wallet.html") + '">' + Icons.get("plus", 18) + 'Top up</a>' +
      '<a class="btn glass sm" href="' + href("pages/wallet.html#riwayat") + '">' + Icons.get("history", 18) + 'Riwayat</a></div>' +
      '<p class="note">Saldo simulasi, bukan uang sungguhan.</p></section>' +
      '<section id="banners"></section>' +
      '<section class="panel"><div class="svc">' + services.map(s => '<a class="svc-i" href="' + href(s.product ? 'pages/product.html?id=' + encodeURIComponent(s.product) : 'pages/catalog.html' + (s.cat ? '?cat=' + encodeURIComponent(s.cat) : '')) + '"><span class="tile sm" style="--c:' + (SVC_COLORS[s.id] || C.theme.accent) + '">' + Icons.get(s.icon, 24) + '</span><span>' + esc(s.name) + '</span></a>').join("") + '</div></section>' +
      '<section><div class="sec-h"><h2>Produk populer</h2><a href="' + href("pages/catalog.html?cat=giftcard") + '">Lihat semua</a></div><div class="hs" id="popular">' + App.skeleton(4, "w") + '</div></section>' +
      '<section><div class="sec-h"><h2>Promo</h2></div><div id="promos"></div></section>' +
      '<section><div class="sec-h"><h2>Rekomendasi</h2><a href="' + href("pages/catalog.html") + '">Lihat semua</a></div><div class="grid2" id="reco">' + App.skeleton(4, "c") + '</div></section>' +
      '<section class="reseller" id="reseller"><span class="tile lg" style="--c:#A78BFA">' + Icons.get("store", 30) + '</span><h2>' + esc(C.reseller.title) + '</h2><p>' + esc(C.reseller.text) + '</p><a class="btn primary sm" href="' + href("pages/reseller.html") + '">' + (Data.isReseller() ? "Buka dashboard reseller" : "Daftar reseller") + '</a></section>' +
      '<p class="foot">' + esc(C.appName) + ' ' + esc(C.version) + '. Tampilan demo, tidak ada transaksi nyata.</p>';
    App.carousel($("#banners"));
    $("#promos").innerHTML = C.promos.length ? C.promos.map(p => '<a class="li" href="' + href("pages/catalog.html?cat=" + encodeURIComponent(p.cat)) + '"><span class="tile sm" style="--c:#F472B6">' + Icons.get("tag", 22) + '</span><span class="grow"><strong>' + esc(p.title) + '</strong><small>' + esc(p.text) + '</small></span>' + Icons.get("chevron", 18) + '</a>').join("") : App.empty("Belum ada promo", "Promo terbaru akan tampil di sini.");
    App.later(() => {
      const pop = all.filter(p => p.popular), rec = all.filter(p => p.recommended);
      $("#popular").innerHTML = pop.length ? pop.map(App.productCard).join("") : App.empty("Belum ada produk populer", "Tandai produk sebagai populer di konfigurasi.");
      $("#reco").innerHTML = rec.length ? rec.map(App.productCard).join("") : App.empty("Belum ada rekomendasi", "Tandai produk sebagai rekomendasi di konfigurasi.");
    });
    $("#searchForm").addEventListener("submit", e => { if (!$("#q").value.trim()) { e.preventDefault(); App.toast("Ketik kata kunci dulu.", "error"); } });
  }

  /* ---------------- Katalog ---------------- */
  function catalog() {
    head("Katalog");
    const params = new URLSearchParams(location.search);
    let q = params.get("q") || "", cat = params.get("cat") || "";
    const cats = Catalog.categories();
    if (cat && !cats.some(c => c.id === cat)) cat = "";
    $("#app").innerHTML = searchBox(q) + '<div class="chips" id="chips"></div><div id="list"></div>';
    const sync = () => { const u = new URLSearchParams(); if (q) u.set("q", q); if (cat) u.set("cat", cat); history.replaceState(null, "", location.pathname + (u.toString() ? "?" + u : "")); };
    const chips = () => { $("#chips").innerHTML = [{ id: "", name: "Semua" }].concat(cats).map(c => '<button class="chip' + (c.id === cat ? ' on' : '') + '" data-c="' + esc(c.id) + '">' + esc(c.name) + '</button>').join(""); };
    function render() {
      const res = Catalog.search(q, cat);
      if (!res.length) { $("#list").innerHTML = App.empty("Produk tidak ditemukan", q ? 'Tidak ada hasil untuk "' + q + '". Coba kata kunci lain.' : "Kategori ini belum punya produk."); return; }
      const g = {}; res.forEach(p => (g[p.categoryId] = g[p.categoryId] || []).push(p));
      $("#list").innerHTML = cats.filter(c => g[c.id]).map(c => '<section><div class="sec-h"><h2>' + esc(c.name) + '</h2></div><p class="sub">' + esc(c.desc || "") + '</p><div class="grid2">' + g[c.id].map(App.productCard).join("") + '</div></section>').join("");
    }
    chips(); $("#list").innerHTML = '<div class="grid2">' + App.skeleton(4, "c") + '</div>'; App.later(render, 250);
    $("#chips").addEventListener("click", e => { const b = e.target.closest("[data-c]"); if (!b) return; cat = b.dataset.c; chips(); sync(); render(); });
    const inp = $("#q"); let t;
    inp.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { q = inp.value; sync(); render(); }, 200); });
    $("#searchForm").addEventListener("submit", e => { e.preventDefault(); q = inp.value; sync(); render(); });
  }

  /* ---------------- Detail produk + checkout simulasi ---------------- */
  function product() {
    head("Detail produk", { back: true, backHref: "pages/catalog.html" });
    const id = new URLSearchParams(location.search).get("id");
    const p = id ? Catalog.find(id) : null;
    if (!p) { $("#app").innerHTML = App.empty("Produk tidak ditemukan", "Tautan ini tidak cocok dengan produk mana pun. Pilih produk dari katalog.", '<a class="btn primary" href="' + href("pages/catalog.html") + '">Buka katalog</a>'); return; }
    document.title = p.name + " - " + C.appName;
    const isR = Data.isReseller();
    let sel = -1;
    $("#app").innerHTML =
      '<section class="phead">' + App.tile(p, "lg") + '<div><h2>' + esc(p.name) + '</h2><small>' + esc(p.categoryName) + '</small>' + (isR ? '<span class="badge">Harga reseller</span>' : '') + '</div></section>' +
      '<p class="desc">' + esc(p.desc) + '</p>' +
      (p.target ? field("target", p.target.label, "", p.target.placeholder) : '') +
      '<div class="sec-h"><h2>Pilih nominal</h2><span class="badge">Harga contoh</span></div>' +
      (p.variants.length ? '<div class="vars" id="vars">' + p.variants.map((v, i) => '<button class="var" data-i="' + i + '"><strong>' + esc(v.label) + '</strong><small>' + rp(Data.priceFor(v.price)) + '</small></button>').join("") + '</div><em class="err" id="varErr" hidden>Pilih salah satu nominal.</em>'
        : App.empty("Harga belum tersedia", "Daftar nominal dan harga akan diambil dari distributor setelah backend tersedia.")) +
      '<button class="btn primary block" id="buy">Lanjut pesan</button>' +
      '<p class="note">Pesanan dibuat sebagai simulasi memakai saldo demo. Belum dikirim ke distributor dan tidak memakai uang nyata.</p>';
    const vars = $("#vars");
    if (vars) vars.addEventListener("click", e => { const b = e.target.closest(".var"); if (!b) return; sel = +b.dataset.i; $$(".var", vars).forEach(x => x.classList.toggle("on", x === b)); $("#varErr").hidden = true; });
    const tg = $("#target"); if (tg) tg.addEventListener("input", () => setErr("targetErr", ""));
    $("#buy").addEventListener("click", () => {
      if (!p.variants.length) { App.toast("Produk ini belum punya harga. Tunggu integrasi distributor.", "error"); return; }
      let ok = true;
      if (p.target && !new RegExp(p.target.pattern).test(tg.value.trim())) { setErr("targetErr", p.target.error); tg.focus(); ok = false; }
      if (sel < 0) { $("#varErr").hidden = false; ok = false; }
      if (!ok) return;
      const v = p.variants[sel], pay = Data.priceFor(v.price), bal = Data.balance(), tv = p.target ? tg.value.trim() : "";
      if (pay > bal) {
        App.modal({ title: "Saldo demo tidak cukup", html: '<p>Saldo demo ' + rp(bal) + ', harga ' + rp(pay) + '. Top up simulasi dulu di Dompet.</p>',
          actions: [{ label: "Tutup" }, { label: "Ke dompet", kind: "primary", onClick: () => { location.href = href("pages/wallet.html"); } }] });
        return;
      }
      App.modal({
        title: "Konfirmasi pesanan simulasi",
        html: '<dl class="sum"><dt>Produk</dt><dd>' + esc(p.name) + '</dd><dt>Nominal</dt><dd>' + esc(v.label) + '</dd>' + (p.target ? '<dt>' + esc(p.target.label) + '</dt><dd>' + esc(tv) + '</dd>' : '') + '<dt>Harga</dt><dd>' + rp(pay) + '</dd><dt>Saldo demo setelah</dt><dd>' + rp(bal - pay) + '</dd></dl><p class="warn">Simulasi: tidak ada pembayaran nyata dan produk tidak dikirim.</p>',
        actions: [{ label: "Batal" }, { label: "Buat pesanan", kind: "primary", onClick: () => {
          Promise.resolve(Data.createOrder({ sku: v.sku, productId: p.id, name: p.name, variant: v.label, target: tv, targetLabel: p.target ? p.target.label : "", price: pay, basePrice: v.price, icon: p.icon, color: p.color, categoryName: p.categoryName })).then(o => {
            if (!o) { App.toast("Saldo demo tidak cukup.", "error"); return; }
            App.modal({ title: "Pesanan simulasi dibuat", html: '<p>Nomor pesanan <strong>' + esc(o.id) + '</strong>. Status: ' + esc(o.status === "simulasi" ? "Simulasi, belum diproses distributor" : o.status) + '.</p>',
              actions: [{ label: "Tutup" }, { label: "Lihat pesanan", kind: "primary", onClick: () => { location.href = href("pages/transactions.html"); } }] });
          }).catch(e => App.toast(e.message, "error"));
        } }]
      });
    });
  }

  /* ---------------- Pesanan ---------------- */
  function transactions() {
    head("Pesanan");
    let cat = "";
    $("#app").innerHTML = '<div class="chips" id="chips"></div><div id="list"></div>';
    function render() {
      const all = Data.orders(), cats = [];
      all.forEach(o => { if (cats.indexOf(o.categoryName) < 0) cats.push(o.categoryName); });
      if (cat && cats.indexOf(cat) < 0) cat = "";
      $("#chips").innerHTML = cats.length ? ["Semua"].concat(cats).map(c => '<button class="chip' + ((c === "Semua" ? "" : c) === cat ? ' on' : '') + '" data-c="' + esc(c === "Semua" ? "" : c) + '">' + esc(c) + '</button>').join("") : "";
      const list = all.filter(o => !cat || o.categoryName === cat);
      if (!all.length) { $("#list").innerHTML = App.empty("Belum ada pesanan", "Pesanan simulasi yang Anda buat akan muncul di sini.", '<a class="btn primary" href="' + href("pages/catalog.html") + '">Lihat katalog</a>'); return; }
      $("#list").innerHTML = '<div class="stack">' + list.map(o => '<button class="li" data-id="' + esc(o.id) + '">' + App.tile({ icon: o.icon, color: o.color }, "sm") + '<span class="grow"><strong>' + esc(o.name) + ' ' + esc(o.variant) + '</strong><small>' + esc(App.dt(o.at)) + '</small></span><span class="end"><b>' + rp(o.price) + '</b><span class="st">' + esc(o.status === "simulasi" ? "Simulasi" : o.status) + '</span></span></button>').join("") + '</div>' +
        '<button class="btn ghost block" id="clr">' + Icons.get("trash", 18) + 'Hapus riwayat pesanan</button>';
    }
    render();
    $("#app").addEventListener("click", e => {
      const c = e.target.closest("[data-c]"); if (c) { cat = c.dataset.c; return render(); }
      const li = e.target.closest("[data-id]");
      if (li) {
        const o = Data.orders().filter(x => x.id === li.dataset.id)[0]; if (!o) return;
        App.modal({ title: "Detail pesanan", html: '<dl class="sum"><dt>Nomor</dt><dd>' + esc(o.id) + '</dd><dt>Produk</dt><dd>' + esc(o.name) + '</dd><dt>Nominal</dt><dd>' + esc(o.variant) + '</dd>' + (o.target ? '<dt>' + esc(o.targetLabel) + '</dt><dd>' + esc(o.target) + '</dd>' : '') + '<dt>Harga</dt><dd>' + rp(o.price) + '</dd><dt>Waktu</dt><dd>' + esc(App.dt(o.at)) + '</dd><dt>Status</dt><dd>' + esc(o.status === "simulasi" ? "Simulasi" : o.status) + '</dd>' + (o.sn ? '<dt>SN</dt><dd>' + esc(o.sn) + '</dd>' : '') + '</dl><p class="warn">Pesanan ini hanya simulasi. Tidak dikirim ke distributor dan tidak ada uang nyata yang berpindah.</p>', actions: [{ label: "Tutup" }] });
        return;
      }
      if (e.target.closest("#clr")) App.modal({ title: "Hapus riwayat pesanan?", html: '<p>Semua pesanan simulasi di perangkat ini dihapus. Saldo demo tidak berubah.</p>', actions: [{ label: "Batal" }, { label: "Hapus", kind: "primary", onClick: () => { Data.clearOrders(); App.toast("Riwayat pesanan dihapus"); render(); } }] });
    });
  }

  /* ---------------- Dompet ---------------- */
  function wallet() {
    head("Dompet");
    function render() {
      const led = Data.ledger();
      $("#app").innerHTML =
        '<section class="balance"><div class="row"><span>Saldo demo</span><span class="badge">DEMO</span></div><div class="amount">' + rp(Data.balance()) + '</div>' +
        '<div class="actions"><button class="btn light sm" id="top">' + Icons.get("plus", 18) + 'Top up simulasi</button><button class="btn glass sm" id="rst">' + Icons.get("reset", 18) + 'Setel ulang</button></div>' +
        '<p class="note">Saldo ini hanya simulasi di perangkat Anda, bukan uang sungguhan.</p></section>' +
        '<section id="riwayat"><div class="sec-h"><h2>Riwayat saldo</h2></div>' + (led.length ? '<div class="stack">' + led.map(l => '<div class="li"><span class="tile sm" style="--c:' + (l.amount > 0 ? "#34D399" : "#F472B6") + '">' + Icons.get(l.amount > 0 ? "plus" : "receipt", 20) + '</span><span class="grow"><strong>' + esc(l.note) + '</strong><small>' + esc(App.dt(l.at)) + '</small></span><span class="end"><b class="' + (l.amount > 0 ? "pos" : "") + '">' + (l.amount > 0 ? "+" : "-") + rp(Math.abs(l.amount)) + '</b><small>' + rp(l.after) + '</small></span></div>').join("") + '</div>' : App.empty("Belum ada riwayat", "Top up simulasi atau pesanan akan tercatat di sini.")) + '</section>';
      $("#top").addEventListener("click", topup);
      $("#rst").addEventListener("click", () => App.modal({ title: "Setel ulang saldo demo?", html: '<p>Saldo kembali ke ' + rp(C.user.balance) + ' dan riwayat saldo dihapus.</p>', actions: [{ label: "Batal" }, { label: "Setel ulang", kind: "primary", onClick: () => { Data.resetBalance(); App.toast("Saldo demo disetel ulang"); render(); } }] }));
    }
    function topup() {
      const W = C.wallet;
      App.modal({
        title: "Top up simulasi",
        html: '<p class="note">Menambah saldo demo saja. Tidak ada pembayaran nyata.</p><div class="chips wrap" id="amts">' + W.topupOptions.map(a => '<button class="chip" data-v="' + a + '">' + rp(a) + '</button>').join("") + '</div>' + field("tu", "Nominal lain (Rp)", "", "contoh 75000", { mode: "numeric" }),
        onOpen: ov => { $("#amts", ov).addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b) { $("#tu", ov).value = b.dataset.v; setErr("tuErr", ""); } }); },
        actions: [{ label: "Batal" }, { label: "Tambah saldo", kind: "primary", onClick: ov => {
          const v = parseInt(($("#tu", ov).value || "").replace(/\D/g, ""), 10);
          if (!v || v < W.min || v > W.max) { setErr("tuErr", "Masukkan nominal " + rp(W.min) + " sampai " + rp(W.max) + "."); return false; }
          Promise.resolve(Data.topup(v)).then(r => { if (r && r.redirect) { location.href = r.redirect; return; } App.toast("Saldo demo bertambah " + rp(v)); render(); }).catch(e => App.toast(e.message, "error"));
        } }]
      });
    }
    render();
    if (location.hash === "#riwayat") { const r = $("#riwayat"); if (r) r.scrollIntoView(); }
  }

  /* ---------------- Profil ---------------- */
  function profile() {
    head("Profil");
    const p = Data.profile(), isR = Data.isReseller();
    $("#app").innerHTML =
      '<section class="pro"><span class="avatar-lg">' + esc((p.name || "P").trim().charAt(0).toUpperCase()) + '</span><div><h2>' + esc(p.name) + '</h2><small>Akun demo' + (isR ? ' &middot; Reseller' : '') + '</small></div></section>' +
      '<section class="panel stack"><h3>Data diri</h3>' + field("pn", "Nama", p.name, "Nama lengkap") + field("pp", "Nomor HP (opsional)", p.phone, "0812xxxxxxxx", { mode: "tel" }) + field("pe", "Email (opsional)", p.email, "nama@email.com") +
      '<button class="btn primary block" id="save">Simpan profil</button><p class="note">Data tersimpan di perangkat ini saja.</p></section>' +
      '<section class="stack">' +
      '<a class="li" href="' + href("pages/transactions.html") + '"><span class="tile sm" style="--c:#38BDF8">' + Icons.get("list", 22) + '</span><span class="grow"><strong>Pesanan saya</strong></span>' + Icons.get("chevron", 18) + '</a>' +
      '<a class="li" href="' + href("pages/wallet.html") + '"><span class="tile sm" style="--c:#34D399">' + Icons.get("wallet", 22) + '</span><span class="grow"><strong>Dompet demo</strong></span>' + Icons.get("chevron", 18) + '</a>' +
      '<a class="li" href="' + href("pages/reseller.html") + '"><span class="tile sm" style="--c:#A78BFA">' + Icons.get("store", 22) + '</span><span class="grow"><strong>Program reseller</strong><small>' + (isR ? "Aktif (demo)" : "Belum terdaftar") + '</small></span>' + Icons.get("chevron", 18) + '</a>' +
      '<button class="li" id="notif"><span class="tile sm" style="--c:#FBBF24">' + Icons.get("bell", 22) + '</span><span class="grow"><strong>Notifikasi</strong></span>' + Icons.get("chevron", 18) + '</button>' +
      '<button class="li" id="about"><span class="tile sm" style="--c:#94A3B8">' + Icons.get("info", 22) + '</span><span class="grow"><strong>Tentang aplikasi</strong></span>' + Icons.get("chevron", 18) + '</button>' +
      '<button class="li danger" id="wipe"><span class="tile sm" style="--c:#F87171">' + Icons.get("trash", 22) + '</span><span class="grow"><strong>Hapus semua data demo</strong></span></button></section>';
    ["pn", "pp", "pe"].forEach(i => $("#" + i).addEventListener("input", () => setErr(i + "Err", "")));
    $("#save").addEventListener("click", () => {
      const n = $("#pn").value.trim(), ph = $("#pp").value.trim(), em = $("#pe").value.trim(); let ok = true;
      if (n.length < 2 || n.length > 40) { setErr("pnErr", "Nama 2 sampai 40 karakter."); ok = false; }
      if (ph && !PHONE_RE.test(ph)) { setErr("ppErr", "Nomor HP tidak valid, contoh 081234567890."); ok = false; }
      if (em && !EMAIL_RE.test(em)) { setErr("peErr", "Alamat email tidak valid."); ok = false; }
      if (!ok) return;
      Data.saveProfile({ name: n, phone: ph, email: em }); App.toast("Profil disimpan"); profile();
    });
    $("#notif").addEventListener("click", openNotifications);
    $("#about").addEventListener("click", () => App.modal({ title: "Tentang " + C.appName, html: '<dl class="sum"><dt>Versi</dt><dd>' + esc(C.version) + '</dd><dt>Mode</dt><dd>Demo frontend</dd><dt>Penyimpanan</dt><dd>Browser perangkat ini</dd></dl><p class="warn">Transaksi nyata, saldo uang sungguhan, dan pembayaran aktif setelah backend, payment gateway, dan distributor terhubung.</p>', actions: [{ label: "Tutup" }] }));
    $("#wipe").addEventListener("click", () => App.modal({ title: "Hapus semua data demo?", html: '<p>Profil, saldo demo, pesanan, dan status reseller di perangkat ini dihapus.</p>', actions: [{ label: "Batal" }, { label: "Hapus semua", kind: "primary", onClick: () => { Data.resetAll(); App.toast("Data demo dihapus"); profile(); } }] }));
  }

  /* ---------------- Reseller ---------------- */
  function reseller() {
    head("Reseller", { back: true, backHref: "pages/profile.html" });
    let tab = "ringkasan";
    function render() { const r = Data.reseller(); r ? dash(r) : signup(); }
    function signup() {
      $("#app").innerHTML =
        '<section class="reseller"><span class="tile lg" style="--c:#A78BFA">' + Icons.get("store", 30) + '</span><h2>' + esc(C.reseller.title) + '</h2><p>' + esc(C.reseller.text) + '</p></section>' +
        '<section class="stack">' + C.reseller.perks.map(t => '<div class="li"><span class="tile sm" style="--c:#34D399">' + Icons.get("check", 20) + '</span><span class="grow"><strong>' + esc(t) + '</strong></span></div>').join("") + '</section>' +
        '<section class="panel stack"><h3>Daftar reseller</h3>' + field("rb", "Nama usaha", "", "Contoh: Konter Maju Jaya") + field("rp", "Nomor HP usaha", "", "0812xxxxxxxx", { mode: "tel" }) + field("rc", "Kota", "", "Contoh: Bandung") +
        '<label class="check"><input type="checkbox" id="ra"><span>Saya paham ini mode demo: data hanya di perangkat ini dan belum ada transaksi nyata.</span></label><em class="err" id="raErr" hidden></em>' +
        '<button class="btn primary block" id="reg">Daftar sekarang</button></section>';
      ["rb", "rp", "rc"].forEach(i => $("#" + i).addEventListener("input", () => setErr(i + "Err", "")));
      $("#reg").addEventListener("click", () => {
        const b = $("#rb").value.trim(), ph = $("#rp").value.trim(), c = $("#rc").value.trim(); let ok = true;
        if (b.length < 3 || b.length > 40) { setErr("rbErr", "Nama usaha 3 sampai 40 karakter."); ok = false; }
        if (!PHONE_RE.test(ph)) { setErr("rpErr", "Nomor HP tidak valid, contoh 081234567890."); ok = false; }
        if (c.length < 2) { setErr("rcErr", "Isi nama kota."); ok = false; }
        if (!$("#ra").checked) { setErr("raErr", "Centang persetujuan untuk melanjutkan."); ok = false; }
        if (!ok) return;
        Data.saveReseller({ business: b, phone: ph, city: c, at: new Date().toISOString() }); App.toast("Pendaftaran reseller (demo) berhasil"); render();
      });
    }
    function stats() {
      const o = Data.orders(), sum = o.reduce((a, x) => a + x.price, 0), save = o.reduce((a, x) => a + (x.basePrice - x.price), 0);
      return { n: o.length, sum: sum, save: save, orders: o };
    }
    function dash(r) {
      const tabs = [["ringkasan", "Ringkasan"], ["harga", "Harga"], ["laporan", "Laporan"], ["profil", "Profil"]];
      $("#app").innerHTML = '<div class="notice">' + Icons.get("info", 18) + '<span>Data simulasi (DEMO). Bukan transaksi nyata.</span></div>' +
        '<section class="pro"><span class="avatar-lg">' + esc(r.business.charAt(0).toUpperCase()) + '</span><div><h2>' + esc(r.business) + '</h2><small>Reseller &middot; ' + esc(r.city) + '</small></div></section>' +
        '<div class="chips" id="tabs">' + tabs.map(t => '<button class="chip' + (t[0] === tab ? ' on' : '') + '" data-t="' + t[0] + '">' + t[1] + '</button>').join("") + '</div><div id="tab"></div>';
      $("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (b) { tab = b.dataset.t; dash(r); } });
      const el = $("#tab"), s = stats();
      if (tab === "ringkasan") {
        el.innerHTML = '<div class="stats"><div class="stat"><small>Pesanan</small><b>' + s.n + '</b></div><div class="stat"><small>Omzet simulasi</small><b>' + rp(s.sum) + '</b></div><div class="stat"><small>Hemat harga reseller</small><b>' + rp(s.save) + '</b></div><div class="stat"><small>Diskon reseller</small><b>' + Math.round(C.reseller.discount * 100) + '%</b></div></div>' +
          '<div class="sec-h"><h2>Pesanan terbaru</h2><a href="' + href("pages/transactions.html") + '">Semua</a></div>' +
          (s.orders.length ? '<div class="stack">' + s.orders.slice(0, 3).map(o => '<div class="li">' + App.tile({ icon: o.icon, color: o.color }, "sm") + '<span class="grow"><strong>' + esc(o.name) + ' ' + esc(o.variant) + '</strong><small>' + esc(App.dt(o.at)) + '</small></span><b>' + rp(o.price) + '</b></div>').join("") + '</div>' : App.empty("Belum ada pesanan", "Buat pesanan dari katalog untuk melihat ringkasan.", '<a class="btn primary" href="' + href("pages/catalog.html") + '">Lihat katalog</a>'));
      } else if (tab === "harga") {
        el.innerHTML = Catalog.products().filter(p => p.variants.length).map(p => '<div class="panel"><div class="li flat">' + App.tile(p, "sm") + '<span class="grow"><strong>' + esc(p.name) + '</strong><small>' + esc(p.categoryName) + '</small></span></div>' + p.variants.map(v => '<div class="prow"><span>' + esc(v.label) + '</span><span><s>' + rp(v.price) + '</s> <b>' + rp(Data.priceFor(v.price)) + '</b></span></div>').join("") + '</div>').join("");
      } else if (tab === "laporan") {
        const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i); days.push({ d: d, t: 0, n: 0 }); }
        s.orders.forEach(o => { const t = new Date(o.at); t.setHours(0, 0, 0, 0); days.forEach(x => { if (x.d.getTime() === t.getTime()) { x.t += o.price; x.n++; } }); });
        const max = Math.max.apply(null, days.map(x => x.t).concat([1]));
        el.innerHTML = '<div class="panel"><h3>Penjualan 7 hari (simulasi)</h3><div class="bars">' + days.map(x => '<div class="bc"><div class="bar" style="height:' + Math.max(4, Math.round(x.t / max * 100)) + '%" title="' + rp(x.t) + '"></div><small>' + x.d.toLocaleDateString("id-ID", { weekday: "short" }) + '</small></div>').join("") + '</div></div>' +
          '<div class="stats"><div class="stat"><small>Total 7 hari</small><b>' + rp(days.reduce((a, x) => a + x.t, 0)) + '</b></div><div class="stat"><small>Pesanan 7 hari</small><b>' + days.reduce((a, x) => a + x.n, 0) + '</b></div></div>' + (s.n ? '' : '<p class="note">Belum ada pesanan. Grafik terisi setelah Anda membuat pesanan simulasi.</p>');
      } else {
        el.innerHTML = '<div class="panel stack"><h3>Profil reseller</h3>' + field("rb", "Nama usaha", r.business, "") + field("rp", "Nomor HP usaha", r.phone, "", { mode: "tel" }) + field("rc", "Kota", r.city, "") +
          '<button class="btn primary block" id="rs">Simpan</button><button class="btn ghost block" id="rx">Keluar dari program reseller</button></div>';
        ["rb", "rp", "rc"].forEach(i => $("#" + i).addEventListener("input", () => setErr(i + "Err", "")));
        $("#rs").addEventListener("click", () => {
          const b = $("#rb").value.trim(), ph = $("#rp").value.trim(), c = $("#rc").value.trim(); let ok = true;
          if (b.length < 3 || b.length > 40) { setErr("rbErr", "Nama usaha 3 sampai 40 karakter."); ok = false; }
          if (!PHONE_RE.test(ph)) { setErr("rpErr", "Nomor HP tidak valid."); ok = false; }
          if (c.length < 2) { setErr("rcErr", "Isi nama kota."); ok = false; }
          if (!ok) return;
          Data.saveReseller(Object.assign({}, r, { business: b, phone: ph, city: c })); App.toast("Profil reseller disimpan"); dash(Data.reseller());
        });
        $("#rx").addEventListener("click", () => App.modal({ title: "Keluar dari program reseller?", html: '<p>Harga kembali normal. Pesanan lama tetap tersimpan.</p>', actions: [{ label: "Batal" }, { label: "Keluar", kind: "primary", onClick: () => { Data.saveReseller(null); tab = "ringkasan"; App.toast("Anda keluar dari program reseller"); render(); } }] }));
      }
    }
    render();
  }

  return { home: home, catalog: catalog, product: product, transactions: transactions, wallet: wallet, profile: profile, reseller: reseller };
})();

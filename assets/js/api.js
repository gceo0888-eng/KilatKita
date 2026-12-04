/* KilatKita - mode live. Aktif jika APP_CONFIG.api.baseUrl diisi. Jika kosong, aplikasi berjalan sebagai demo lokal.
   Token login disimpan di localStorage perangkat. Semua saldo, harga, dan status berasal dari server. */
const Live = (function () {
  const C = APP_CONFIG, base = ((C.api && C.api.baseUrl) || "").replace(/\/$/, ""), ON = !!base;
  const PAGE = document.body.dataset.page, ROOT = document.body.dataset.root || "";
  const PUBLIC = ["home", "catalog", "product", "login"];
  const cache = { me: null, wallet: { balance: 0, ledger: [] }, orders: [] };
  const $ = (s, e) => App.$(s, e), esc = s => App.esc(s);

  async function req(method, path, body) {
    const t = Store.get("token", null);
    let r;
    try { r = await fetch(base + path, { method: method, headers: Object.assign({ "Content-Type": "application/json" }, t ? { Authorization: "Bearer " + t } : {}), body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { throw new Error("Server tidak bisa dihubungi. Periksa koneksi Anda."); }
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && t) Store.remove("token");
    if (!r.ok) { const e = new Error(j.error || "Permintaan gagal"); e.status = r.status; throw e; }
    return j;
  }
  async function refresh() {
    const all = await Promise.all([req("GET", "/api/me"), req("GET", "/api/wallet"), req("GET", "/api/orders")]);
    cache.me = all[0]; cache.wallet = all[1]; cache.orders = all[2];
  }
  const iso = s => String(s).replace(" ", "T") + "Z";
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  /* Katalog dari harga server: kategori distributor dipetakan lewat C.categoryMap dan C.brandIds */
  function buildCatalog(list) {
    const cats = {}; C.categories.forEach(c => { c.items = []; cats[c.id] = c; });
    const seen = {};
    list.forEach(p => {
      const cid = C.categoryMap[p.category]; if (!cid || !cats[cid]) return;
      const id = C.brandIds[p.brand] || slug(p.brand);
      if (!seen[id]) { seen[id] = 1; cats[cid].items.push([id, p.brand]); C.productDetails[id] = Object.assign({}, C.productDetails[id], { variants: [] }); }
      C.productDetails[id].variants.push([p.name, p.price, p.sku]);
    });
  }
  function mapOrder(o) {
    const c = C.categories.filter(x => C.categoryMap[o.category] === x.id)[0] || {};
    return { id: o.id, at: iso(o.created_at), name: o.brand || o.name, variant: o.name, target: o.target, targetLabel: "Nomor tujuan", price: o.price, basePrice: o.price,
      status: o.status, sn: o.sn, icon: c.icon || "box", color: c.color, categoryName: c.name || o.category };
  }
  function install() {
    Object.assign(Data, {
      profile: () => cache.me ? { name: cache.me.name, email: cache.me.email, phone: "" } : { name: "Tamu", email: "", phone: "" },
      balance: () => cache.wallet.balance,
      ledger: () => cache.wallet.ledger.map(l => ({ amount: l.amount, note: l.note, at: iso(l.created_at), after: l.balance_after })),
      orders: () => cache.orders.map(mapOrder),
      isReseller: () => false, reseller: () => null, priceFor: p => p,
      createOrder: async o => { const r = await req("POST", "/api/orders", { sku: o.sku, target: o.target }); await refresh(); return mapOrder(r); },
      topup: async a => ({ redirect: (await req("POST", "/api/topups", { amount: a })).redirect_url })
    });
  }

  /* Merapikan teks halaman untuk mode live: hapus label demo, ganti istilah, sembunyikan fitur lokal. */
  const COPY = [
    ["Pesanan dibuat sebagai simulasi memakai saldo demo. Belum dikirim ke distributor dan tidak memakai uang nyata.", "Saldo dipotong saat pesanan dibuat. Jika pesanan gagal, saldo dikembalikan otomatis."],
    ["Saldo ini hanya simulasi di perangkat Anda, bukan uang sungguhan.", "Saldo dipakai untuk membeli produk di " + C.appName + "."],
    ["Menambah saldo demo saja. Tidak ada pembayaran nyata.", "Anda akan diarahkan ke halaman pembayaran."],
    ["Top up simulasi atau pesanan akan tercatat di sini.", "Top up dan pesanan akan tercatat di sini."],
    ["Pesanan simulasi yang Anda buat akan muncul di sini.", "Pesanan Anda akan muncul di sini."],
    [". Tampilan demo, tidak ada transaksi nyata.", ""],
    ["Konfirmasi pesanan simulasi", "Konfirmasi pesanan"], ["Pesanan simulasi dibuat", "Pesanan dibuat"], ["Saldo demo", "Saldo"], ["Top up simulasi", "Top up"],
    ["Dompet demo", "Dompet"], ["Akun demo", "Akun"], ["Demo frontend", "Aplikasi web"], ["Simulasi: tidak ada pembayaran nyata dan produk tidak dikirim.", ""]
  ];
  let busy = false;
  function clean(root) {
    if (busy) return; busy = true;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { let t = n.nodeValue, c = t; COPY.forEach(p => { c = c.split(p[0]).join(p[1]); }); if (c !== t) n.nodeValue = c; }
    root.querySelectorAll(".badge").forEach(b => { if (b.textContent.trim() === "DEMO") b.remove(); });
    root.querySelectorAll(".note,.warn,.notice").forEach(x => { if (/simulasi|demo/i.test(x.textContent)) x.remove(); });
    root.querySelectorAll('a[href$="reseller.html"],#reseller,#rst,#wipe,#clr').forEach(x => x.remove());
    root.querySelectorAll(".panel").forEach(x => { if (x.querySelector("#pn")) x.remove(); });
    busy = false;
  }
  function after() {
    const app = $("#app");
    if (!cache.me && PAGE === "home") {
      const b = $(".balance"); if (b) b.outerHTML = '<section class="balance"><div class="row"><span>Selamat datang</span></div><div class="lbl">Masuk untuk melihat saldo dan membuat pesanan.</div><div class="actions"><a class="btn light sm" href="' + ROOT + 'pages/login.html">Masuk atau daftar</a></div></section>';
    }
    if (cache.me && PAGE === "profile") {
      const st = app.querySelector(".stack:last-of-type"); const b = document.createElement("button");
      b.className = "li"; b.id = "logout"; b.innerHTML = '<span class="tile sm" style="--c:#F87171">' + Icons.get("close", 22) + '</span><span class="grow"><strong>Keluar</strong></span>';
      b.addEventListener("click", () => { Store.remove("token"); location.href = ROOT + "index.html"; });
      if (st) st.appendChild(b);
    }
    clean(document.body);
    new MutationObserver(() => clean(document.body)).observe(document.body, { childList: true, subtree: true });
  }

  /* Halaman masuk / daftar */
  function loginPage() {
    Nav.topbar($("#topbar"), { title: "Akun" }); Nav.bottom($("#bottomnav"));
    let mode = "login";
    const next = (new URLSearchParams(location.search).get("next") || "");
    function draw() {
      const reg = mode === "register";
      $("#app").innerHTML = '<div class="chips"><button class="chip' + (reg ? '' : ' on') + '" data-m="login">Masuk</button><button class="chip' + (reg ? ' on' : '') + '" data-m="register">Daftar</button></div>' +
        '<section class="panel stack"><h3>' + (reg ? "Buat akun baru" : "Masuk ke akun") + '</h3>' +
        (reg ? f("an", "Nama", "text", "Nama lengkap") : "") + f("ae", "Email", "email", "nama@email.com") + f("ap", "Kata sandi", "password", reg ? "Minimal 8 karakter" : "Kata sandi") +
        '<em class="err" id="aErr" hidden></em><button class="btn primary block" id="go">' + (reg ? "Daftar" : "Masuk") + '</button></section>';
      $(".chips").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) { mode = b.dataset.m; draw(); } });
      $("#go").addEventListener("click", async () => {
        const body = { email: $("#ae").value, password: $("#ap").value }; if (reg) body.name = $("#an").value;
        const bt = $("#go"); bt.disabled = true;
        try { const r = await req("POST", "/api/auth/" + mode, body); Store.set("token", r.token); location.href = /^[a-z]+\.html(\?.*)?$/.test(next) ? next : ROOT + "index.html"; }
        catch (e) { const er = $("#aErr"); er.textContent = e.message; er.hidden = false; bt.disabled = false; }
      });
    }
    const f = (id, l, type, ph) => '<label class="field"><span>' + esc(l) + '</span><input id="' + id + '" type="' + type + '" placeholder="' + esc(ph) + '" autocomplete="' + (type === "password" ? "current-password" : "on") + '"></label>';
    draw();
  }

  async function boot(run) {
    if (!ON) { if (PAGE === "login") { location.replace(ROOT + "index.html"); return; } run(); return; }
    C.notifications = []; C.banners = C.banners.filter(b => !(b.cta && /reseller/.test(b.cta.href)));
    install();
    try { buildCatalog(await req("GET", "/api/products")); if (Store.get("token", null)) await refresh(); }
    catch (e) {
      if (e.status !== 401) {
        Nav.topbar($("#topbar"), { title: C.appName }); Nav.bottom($("#bottomnav"));
        $("#app").innerHTML = App.empty("Server belum tersambung", e.message, '<button class="btn primary" onclick="location.reload()">Coba lagi</button>'); return;
      }
    }
    if (!cache.me && PUBLIC.indexOf(PAGE) < 0) { location.replace(ROOT + "pages/login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search)); return; }
    if (PAGE === "login" && cache.me) { location.replace(ROOT + "index.html"); return; }
    if (PAGE === "login") Pages.login = loginPage;
    run(); after();
  }
  return { boot: boot, on: ON };
})();

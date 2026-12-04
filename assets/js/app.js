/* KilatKita - inti aplikasi: helper, toast, modal, tema, komponen bersama. */
const App = (function () {
  const C = APP_CONFIG;
  const ROOT = document.body.dataset.root || "";
  const PAGE = document.body.dataset.page;

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rp = n => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
  const asset = p => /^(https?:|data:|blob:)/.test(p || "") ? p : ROOT + (p || "");
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.prototype.slice.call((el || document).querySelectorAll(s));
  const byOrder = (a, b) => (a.order || 0) - (b.order || 0);
  const dt = iso => new Date(iso).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const FALLBACK_LOGO = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22D3EE"/><stop offset="1" stop-color="#1683FF"/></linearGradient></defs><rect width="64" height="64" rx="18" fill="url(#g)"/><path d="M36 10 18 36h12l-4 18 20-28H34z" fill="#fff"/></svg>');

  function toast(msg, type) {
    let box = $("#toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast " + (type || "info"); t.textContent = msg; box.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 250); }, 3200);
  }

  /* o: {title, html, actions:[{label,kind,onClick}], onOpen(root)}. onClick yang mengembalikan false menahan modal tetap terbuka. */
  function modal(o) {
    const prev = document.activeElement;
    const ov = document.createElement("div");
    ov.className = "overlay";
    ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(o.title) + '">' +
      '<div class="sheet-head"><h2>' + esc(o.title) + '</h2><button class="icon-btn" data-x aria-label="Tutup">' + Icons.get("close", 20) + '</button></div>' +
      '<div class="sheet-body">' + o.html + '</div>' +
      '<div class="sheet-foot">' + (o.actions || []).map((a, i) => '<button class="btn ' + (a.kind || "ghost") + '" data-a="' + i + '">' + esc(a.label) + '</button>').join("") + '</div></div>';
    function close() { ov.remove(); document.removeEventListener("keydown", onKey); if (prev && prev.focus) prev.focus(); }
    function onKey(e) { if (e.key === "Escape") close(); }
    ov.addEventListener("click", e => {
      if (e.target === ov || e.target.closest("[data-x]")) return close();
      const b = e.target.closest("[data-a]");
      if (b) { const a = o.actions[+b.dataset.a]; if (a.onClick && a.onClick(ov) === false) return; close(); }
    });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(ov);
    if (o.onOpen) o.onOpen(ov);
    const f = ov.querySelector("input, button[data-a]:last-child, button[data-x]"); if (f) f.focus();
    return ov;
  }

  function applyTheme() {
    const t = C.theme, r = document.documentElement.style;
    r.setProperty("--bg", t.background); r.setProperty("--primary", t.primary); r.setProperty("--accent", t.accent);
    r.setProperty("--surface", t.surface); r.setProperty("--card", t.card); r.setProperty("--text", t.text);
    r.setProperty("--muted", t.muted); r.setProperty("--radius", t.radius); r.setProperty("--font", t.font);
    document.title = (document.body.dataset.title ? document.body.dataset.title + " - " : "") + C.appName;
    let ic = $('link[rel="icon"]'); if (!ic) { ic = document.createElement("link"); ic.rel = "icon"; document.head.appendChild(ic); }
    ic.href = asset(C.favicon);
    const m = $('meta[name="theme-color"]'); if (m) m.content = t.background;
  }
  function fixLogos() {
    $$("img.brand-logo").forEach(i => {
      const f = () => { if (i.src !== FALLBACK_LOGO) i.src = FALLBACK_LOGO; };
      i.addEventListener("error", f);
      if (i.complete && i.naturalWidth === 0) f();
    });
  }

  function tile(p, cls) {
    const inner = p.image ? '<img src="' + esc(asset(p.image)) + '" alt="" loading="lazy">' : Icons.get(p.icon, cls === "lg" ? 30 : 24);
    return '<span class="tile ' + (cls || "") + '" style="--c:' + esc(p.color || C.theme.primary) + '">' + inner + '</span>';
  }
  function productCard(p) {
    const min = Catalog.minPrice(p);
    return '<a class="pcard" href="' + ROOT + 'pages/product.html?id=' + encodeURIComponent(p.id) + '">' + tile(p) +
      '<strong>' + esc(p.name) + '</strong><small>' + (min ? 'Mulai ' + rp(Data.priceFor(min)) : esc(p.categoryName)) + '</small></a>';
  }
  const skeleton = (n, cls) => new Array(n + 1).join('<div class="skel ' + (cls || "") + '"></div>');
  const empty = (title, text, cta) => '<div class="empty"><div class="empty-ic">' + Icons.get("search", 28) + '</div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + (cta || "") + '</div>';
  const later = (fn, ms) => setTimeout(fn, ms == null ? 300 : ms);

  function carousel(el) {
    const list = C.banners.filter(b => b.active !== false).sort(byOrder);
    if (!list.length) { el.innerHTML = ""; return; }
    el.innerHTML = '<div class="car"><div class="car-track">' + list.map(b => {
      const bg = b.image ? 'background:url(' + esc(asset(b.image)) + ') center/cover' : 'background:' + esc(b.bg);
      const has = b.cta && b.cta.label;
      const href = has ? (b.cta.href.charAt(0) === "#" ? b.cta.href : ROOT + b.cta.href) : "";
      return '<div class="slide" style="' + bg + '"><div class="slide-ic">' + Icons.get(b.icon || "tag", 64) + '</div><div class="slide-tx"><h2>' + esc(b.title) + '</h2><p>' + esc(b.description) + '</p>' +
        (has ? '<a class="btn dark sm" href="' + esc(href) + '">' + esc(b.cta.label) + '</a>' : '') + '</div></div>';
    }).join("") + '</div><div class="dots">' + list.map((b, i) => '<button class="d' + (i ? '' : ' on') + '" data-i="' + i + '" aria-label="Banner ' + (i + 1) + '"></button>').join("") + '</div></div>';
    const car = $(".car", el), track = $(".car-track", el), dots = $$(".d", el);
    let i = 0, timer, sx = null;
    const go = n => { i = (n + list.length) % list.length; track.style.transform = "translateX(" + (-100 * i) + "%)"; dots.forEach((d, k) => d.classList.toggle("on", k === i)); };
    const stop = () => clearInterval(timer);
    const play = () => { stop(); if (list.length > 1 && !matchMedia("(prefers-reduced-motion: reduce)").matches) timer = setInterval(() => go(i + 1), 5000); };
    dots.forEach(d => d.addEventListener("click", () => { go(+d.dataset.i); play(); }));
    car.addEventListener("pointerdown", e => { sx = e.clientX; stop(); });
    car.addEventListener("pointerup", e => { if (sx != null && Math.abs(e.clientX - sx) > 40) go(i + (e.clientX < sx ? 1 : -1)); sx = null; play(); });
    car.addEventListener("mouseenter", stop); car.addEventListener("mouseleave", play);
    document.addEventListener("visibilitychange", () => document.hidden ? stop() : play());
    play();
  }

  function init() {
    Store.applyOverrides(C);
    applyTheme();
    const run = () => { if (Pages[PAGE]) Pages[PAGE](); fixLogos(); };
    if (typeof Live !== "undefined") Live.boot(run); else run();
  }
  document.addEventListener("DOMContentLoaded", init);
  return { esc: esc, rp: rp, asset: asset, $: $, $$: $$, byOrder: byOrder, dt: dt, toast: toast, modal: modal, tile: tile, productCard: productCard, skeleton: skeleton, empty: empty, later: later, carousel: carousel, root: ROOT };
})();

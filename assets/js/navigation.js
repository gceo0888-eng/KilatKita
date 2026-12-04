/* Navigasi: header dan navigasi bawah. */
const Nav = (function () {
  const ROOT = document.body.dataset.root || "";
  const PAGE = document.body.dataset.page;
  const ACTIVE = { product: "catalog", reseller: "profile" }[PAGE] || PAGE;
  function topbar(el, o) {
    o = o || {};
    if (o.home) {
      const ini = (Data.profile().name || "P").trim().charAt(0).toUpperCase();
      el.innerHTML =
        '<a class="brand" href="' + ROOT + 'index.html" aria-label="' + App.esc(APP_CONFIG.appName) + ' beranda">' +
        '<img class="brand-logo" src="' + App.asset(APP_CONFIG.logo) + '" alt="" width="34" height="34">' +
        '<span class="brand-name">' + App.esc(APP_CONFIG.appName) + '</span></a>' +
        '<button class="icon-btn" id="btnBell" aria-label="Notifikasi">' + Icons.get("bell", 22) + '<i class="dot"></i></button>' +
        '<a class="icon-btn avatar" href="' + ROOT + 'pages/profile.html" aria-label="Profil">' + App.esc(ini) + '</a>';
      return;
    }
    el.innerHTML = (o.back ? '<button class="icon-btn" id="btnBack" aria-label="Kembali">' + Icons.get("back", 22) + '</button>' : '') +
      '<h1 class="topbar-title' + (o.back ? ' center' : '') + '">' + App.esc(o.title) + '</h1>' + (o.back ? '<span class="topbar-space"></span>' : '');
    const b = document.getElementById("btnBack");
    if (b) b.addEventListener("click", function () {
      if (o.backHref) location.href = ROOT + o.backHref; else if (history.length > 1) history.back(); else location.href = ROOT + "index.html";
    });
  }
  function bottom(el) {
    el.innerHTML = APP_CONFIG.nav.map(function (n) {
      const on = n.id === ACTIVE ? ' aria-current="page" class="on"' : '';
      return '<a href="' + ROOT + n.href + '"' + on + '><span class="ni">' + Icons.get(n.icon, 22) + '</span><span>' + App.esc(n.label) + '</span></a>';
    }).join("");
  }
  return { topbar: topbar, bottom: bottom };
})();

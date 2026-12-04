/* Penyimpanan lokal. localStorage hanya tersimpan di browser/perangkat ini. */
const Store = (function () {
  const mem = {};
  const KEY = "kilatkita:";
  function ok() { try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return true; } catch (e) { return false; } }
  const hasLS = ok();
  return {
    get(k, fallback) {
      try { const raw = hasLS ? localStorage.getItem(KEY + k) : mem[k]; return raw == null ? fallback : JSON.parse(raw); }
      catch (e) { return fallback; }
    },
    set(k, v) {
      const raw = JSON.stringify(v);
      try { if (hasLS) localStorage.setItem(KEY + k, raw); else mem[k] = raw; return true; } catch (e) { return false; }
    },
    remove(k) { try { if (hasLS) localStorage.removeItem(KEY + k); else delete mem[k]; } catch (e) {} },
    applyOverrides(cfg) {
      const o = this.get("overrides", null);
      if (!o || typeof o !== "object") return;
      ["appName", "tagline", "description", "logo", "favicon"].forEach(k => { if (typeof o[k] === "string" && o[k]) cfg[k] = o[k]; });
      if (o.theme && typeof o.theme === "object") cfg.theme = Object.assign({}, cfg.theme, o.theme);
      ["banners", "services", "categories", "promos"].forEach(k => { if (Array.isArray(o[k])) cfg[k] = o[k]; });
    }
  };
})();

/* Data simulasi pengguna: profil, saldo demo, pesanan, reseller. Semua lokal, bukan transaksi nyata. */
const Data = {
  uid(p) { return p + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase(); },
  profile() { return Store.get("profile", { name: APP_CONFIG.user.name, phone: "", email: "" }); },
  saveProfile(p) { Store.set("profile", p); },
  balance() { return Store.get("balance", APP_CONFIG.user.balance); },
  ledger() { return Store.get("ledger", []); },
  orders() { return Store.get("orders", []); },
  reseller() { return Store.get("reseller", null); },
  saveReseller(r) { r ? Store.set("reseller", r) : Store.remove("reseller"); },
  isReseller() { return !!this.reseller(); },
  priceFor(price) { return this.isReseller() ? Math.round(price * (1 - APP_CONFIG.reseller.discount)) : price; },
  _entry(type, amount, note, bal) {
    const l = this.ledger(); l.unshift({ id: this.uid("L"), type: type, amount: amount, note: note, at: new Date().toISOString(), after: bal });
    Store.set("ledger", l.slice(0, 200));
  },
  topup(amount) { const b = this.balance() + amount; Store.set("balance", b); this._entry("topup", amount, "Top up simulasi", b); return b; },
  resetBalance() { Store.set("balance", APP_CONFIG.user.balance); Store.remove("ledger"); },
  createOrder(o) {
    const bal = this.balance();
    if (o.price > bal) return null;
    const order = Object.assign({ id: this.uid("KK"), at: new Date().toISOString(), status: "simulasi" }, o);
    const orders = this.orders(); orders.unshift(order); Store.set("orders", orders.slice(0, 300));
    Store.set("balance", bal - o.price); this._entry("pay", -o.price, o.name + " " + o.variant, bal - o.price);
    return order;
  },
  clearOrders() { Store.remove("orders"); },
  resetAll() { ["profile", "balance", "ledger", "orders", "reseller"].forEach(k => Store.remove(k)); }
};

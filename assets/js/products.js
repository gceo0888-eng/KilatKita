/* Katalog: menggabungkan kategori + detail produk dari APP_CONFIG. Tidak ada data di HTML. */
const Catalog = {
  categories() {
    return APP_CONFIG.categories.filter(c => c.active !== false).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  },
  products() {
    const out = [];
    this.categories().forEach(c => {
      (c.items || []).forEach(it => {
        const id = it[0], name = it[1];
        const d = APP_CONFIG.productDetails[id] || {};
        out.push({
          id: id, name: name, categoryId: c.id, categoryName: c.name,
          icon: d.icon || c.icon, color: d.color || c.color, image: d.image || null,
          desc: d.desc || c.desc, popular: !!d.popular, recommended: !!d.recommended,
          target: d.target || c.target || null,
          variants: (d.variants || []).map(v => ({ label: v[0], price: v[1], sku: v[2] }))
        });
      });
    });
    return out;
  },
  find(id) { return this.products().find(p => p.id === id) || null; },
  search(q, catId) {
    const s = (q || "").trim().toLowerCase();
    return this.products().filter(p =>
      (!catId || p.categoryId === catId) &&
      (!s || p.name.toLowerCase().includes(s) || p.categoryName.toLowerCase().includes(s))
    );
  },
  minPrice(p) { return p.variants.length ? Math.min.apply(null, p.variants.map(v => v.price)) : null; }
};

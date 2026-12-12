/* Pemuat data publik RFAS (ekonomi, berita, suara kepuasan dari dashboard). Dipakai situs publik dan dashboard admin.
   Backend: Cloudflare Pages Function + D1 di /api/rpc/* (lihat functions/api/rpc/[fn].js). Tidak ada kunci rahasia di sisi browser.
   Bila server tidak terjangkau, situs otomatis memakai file statis (data.json / economy.json). */
const Rfas = (() => {
  async function rpc(name, args, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 4000);
    try {
      const r = await fetch('/api/rpc/' + name, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {}), signal: ctl.signal
      });
      const txt = await r.text();
      let j = null;
      try { j = JSON.parse(txt); } catch (e) { /* bukan JSON */ }
      if (!r.ok) { const err = new Error((j && j.message) || 'HTTP ' + r.status); err.status = r.status; throw err; }
      return j;
    } finally { clearTimeout(t); }
  }
  const json = u => fetch(u).then(r => r.json());
  async function siteData(path) {
    const D = await json(path);
    try { const n = await rpc('rfas_public_news', {}, 3000); if (Array.isArray(n) && n.length) D.news = n.slice().reverse().concat(D.news || []); /* berita dashboard = terbaru, tampil paling atas */ } catch (e) { /* pakai berita statis saja */ }
    return D;
  }
  async function economy(path) {
    try { const E = await rpc('rfas_public_economy', {}, 3500); if (E && E.model && E.inflation) return E; } catch (e) { /* jatuh ke file statis */ }
    return json(path);
  }
  return { rpc, siteData, economy };
})();

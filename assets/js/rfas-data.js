/* Pemuat data publik RFAS (ekonomi + berita dari dashboard). Dipakai situs publik dan dashboard admin.
   Kunci "publishable" ini memang publik; yang menjaga data adalah aturan di database (lihat supabase/rfas.sql).
   Bila server tidak terjangkau, situs otomatis memakai file statis (data.json / economy.json). */
const Rfas = (() => {
  const URL_ = 'https://yvjeoifqaurzkdtcqnjw.supabase.co';
  const KEY = 'sb_publishable_z0WKNGnC-FsaSpYib0kJDQ_e1_ZcSmw';
  async function rpc(name, args, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 4000);
    try {
      const r = await fetch(`${URL_}/rest/v1/rpc/${name}`, {
        method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {}), signal: ctl.signal
      });
      const txt = await r.text();
      let j = null;
      try { j = JSON.parse(txt); } catch (e) { /* bukan JSON */ }
      if (!r.ok) { const err = new Error((j && (j.message || j.hint)) || 'HTTP ' + r.status); err.status = r.status; throw err; }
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
  return { URL: URL_, KEY, rpc, siteData, economy };
})();

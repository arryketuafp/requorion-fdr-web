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
  /* Daftar negara = data.json dikurangi negara yang dihapus admin, ditambah/diperbarui dari dashboard (rfas_countries). */
  function mergeCountries(D, c) {
    if (!c) return D;
    const rem = new Set(c.removed || []), ov = new Map((c.countries || []).map(x => [x.id, x])), seen = new Set(), out = [];
    for (const s of D.states) { if (rem.has(s.id)) continue; out.push(ov.has(s.id) ? Object.assign({}, ov.get(s.id)) : s); seen.add(s.id); }
    for (const x of c.countries || []) if (!seen.has(x.id)) out.push(Object.assign({}, x));
    D.states = out;
    return D;
  }
  async function siteData(path) {
    const D = await json(path);
    const [n, c] = await Promise.all([rpc('rfas_public_news', {}, 3000).catch(() => null), rpc('rfas_public_countries', {}, 3000).catch(() => null)]);
    if (Array.isArray(n) && n.length) D.news = n.slice().reverse().concat(D.news || []); /* berita dashboard = terbaru, tampil paling atas */
    return mergeCountries(D, c && typeof c === 'object' ? c : null);
  }
  async function economy(path) {
    try { const E = await rpc('rfas_public_economy', {}, 3500); if (E && E.model && E.inflation) return E; } catch (e) { /* jatuh ke file statis */ }
    return json(path);
  }
  return { rpc, siteData, economy, mergeCountries };
})();

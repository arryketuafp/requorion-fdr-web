/* Pemuat data publik RFAS (ekonomi, berita, suara kepuasan dari dashboard). Dipakai situs publik dan dashboard admin.
   Backend: Cloudflare Worker + D1 di /api/rpc/* (lihat src/worker.js). Tidak ada kunci rahasia di sisi browser.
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
    const ord = { alnitak: 1, alnilam: 2, mintaka: 3 };
    out.sort((a, b) => (ord[a.div] || 9) - (ord[b.div] || 9)); // negara baru berada di akhir divisinya
    D.states = out;
    return D;
  }
  /* Kunci berita: berita lama = hash(tanggal|judul); berita dashboard = id-nya. Sama dengan yang dipakai server. */
  const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
  const newsKey = n => n.dbid || fnv(String(n.date) + '|' + String(n.id && n.id[0]));
  async function siteData(path) {
    const D = await json(path);
    const S = await rpc('rfas_public_site', {}, 4000).catch(() => null);
    if (!S) return D;
    const ov = new Map((S.overrides || []).map(o => [o.key, o]));
    D.news = (D.news || []).filter(n => !(ov.get(newsKey(n)) || {}).hidden).map(n => ((ov.get(newsKey(n)) || {}).unhot ? Object.assign({}, n, { hot: false }) : n));
    if (Array.isArray(S.news) && S.news.length) D.news = S.news.slice().reverse().concat(D.news); /* berita dashboard = terbaru, tampil paling atas */
    const cc = S.commentCounts || {};
    D.news.forEach(n => { n.key = newsKey(n); n.cc = cc[n.key] || 0; });
    if (Array.isArray(S.archive) && S.archive.length) D.archive = (D.archive || []).concat(S.archive);
    if (S.media) { D.gallery = (D.gallery || []).concat(S.media.footage.map(f => ({ src: f.src, alt: f.alt }))); D.media = S.media.wof; }
    return mergeCountries(D, S.countries && typeof S.countries === 'object' ? S.countries : null);
  }
  async function economy(path) {
    try { const E = await rpc('rfas_public_economy', {}, 3500); if (E && E.model && E.inflation) return E; } catch (e) { /* jatuh ke file statis */ }
    return json(path);
  }
  return { rpc, siteData, economy, mergeCountries, newsKey };
})();

const L = localStorage.getItem('lang') === 'en' ? 'en' : 'id', $ = s => document.querySelector(s);
const COL = { alnitak: '#C6A45C', alnilam: '#4A83C5', mintaka: '#B3283A' };
const X = L === 'id' ? {
  title: 'EKONOMI FEDERASI', sub: 'Pendapatan nasional, inflasi global, kesehatan ekonomi, dan kepuasan negara anggota terhadap Federasi.',
  states: 'Negara anggota', infl: 'Inflasi global', base: 'Pendapatan dasar', avg: 'Rata-rata kesehatan ekonomi',
  prosp: 'Negara Prosperity', crisis: 'Negara Recession / Depression', sat: 'Indeks kepuasan Federasi', satSub: n => `${n} negara dinilai`, satNone: 'Belum ada penilaian',
  off: 'Nonaktif', stored: 'tarif tersimpan', prov: 'sementara — belum ditetapkan',
  warn: 'Pendapatan dasar nasional belum ditetapkan setelah polling federasi. Semua angka memakai nilai sementara.',
  search: 'Cari negara…', allDiv: 'Semua divisi', allSt: 'Semua status', sName: 'Urut: nama', sIdx: 'Urut: kesehatan tertinggi', sReal: 'Urut: pendapatan riil tertinggi', sSat: 'Urut: kepuasan tertinggi',
  hName: 'NEGARA', hAdj: 'PENYESUAIAN', hNom: 'NOMINAL', hReal: 'RIIL', hHealth: 'KESEHATAN EKONOMI', hSat: 'KEPUASAN', none: 'Tidak ada negara yang cocok.',
  hist: 'Riwayat inflasi', noHist: 'Belum ada perubahan inflasi tercatat.', on: 'aktif', offs: 'nonaktif', cur: 'Tael Emas per tahun', back: 'SEMUA NEGARA', unrated: 'belum dinilai',
  adm: 'ATUR EKONOMI · DASHBOARD ADMIN', admHint: 'Khusus administrator. Perlu ID Admin.'
} : {
  title: 'FEDERATION ECONOMY', sub: 'National income, global inflation, economic health and member satisfaction with the Federation.',
  states: 'Member states', infl: 'Global inflation', base: 'Base income', avg: 'Average economic health',
  prosp: 'States in Prosperity', crisis: 'States in Recession / Depression', sat: 'Federation satisfaction index', satSub: n => `${n} states rated`, satNone: 'No ratings yet',
  off: 'Off', stored: 'stored rate', prov: 'provisional — not yet set',
  warn: 'The national base income has not been set after the federation poll. All figures use a provisional value.',
  search: 'Search country…', allDiv: 'All divisions', allSt: 'All statuses', sName: 'Sort: name', sIdx: 'Sort: highest health', sReal: 'Sort: highest real income', sSat: 'Sort: highest satisfaction',
  hName: 'COUNTRY', hAdj: 'ADJUSTMENT', hNom: 'NOMINAL', hReal: 'REAL', hHealth: 'ECONOMIC HEALTH', hSat: 'SATISFACTION', none: 'No matching country.',
  hist: 'Inflation history', noHist: 'No inflation changes recorded yet.', on: 'on', offs: 'off', cur: 'Tael Emas per year', back: 'ALL COUNTRIES', unrated: 'not rated',
  adm: 'MANAGE ECONOMY · ADMIN DASHBOARD', admHint: 'Administrators only. Admin ID required.'
};
$('#ttl').textContent = X.title; $('#sub').textContent = X.sub; document.title = X.title + ' — Requorion';

Promise.all([Rfas.siteData('../assets/data/data.json'), Rfas.economy('../assets/data/economy.json')]).then(([D, E]) => {
  const e = Econ.e, n = v => Econ.num(v, L);
  const all = D.states.map(s => {
    const id = s.id || Slug.of(s, D.states), a = (E.assessments || {})[id];
    return { s, id, slug: Slug.of(s, D.states), c: Econ.calc(E, a) };
  });
  const b = Econ.base(E), I = E.inflation && E.inflation.on;
  const avg = all.length ? Math.round(all.reduce((t, x) => t + x.c.index, 0) / all.length) : 0;
  const nProsp = all.filter(x => x.c.status.id === 'prosperity').length;
  const nCrisis = all.filter(x => x.c.status.id === 'recession' || x.c.status.id === 'depression').length;
  const sa = Econ.satAvg(E, all.map(x => x.id));
  const inflTxt = I ? n(Econ.infl(E)) + '%' : X.off;
  const inflSub = I ? '' : (E.inflation && E.inflation.rate ? `${X.stored}: ${n(E.inflation.rate)}%` : '');
  const sum = [[X.states, all.length, ''], [X.infl, inflTxt, inflSub], [X.base, n(b.value), b.provisional ? X.prov : X.cur],
    [X.avg, avg + ' · ' + Econ.LB[L].st[Econ.band(E, avg).id], ''],
    [X.sat, sa.avg === null ? '—' : sa.avg + ' · ' + Econ.satLabel(sa.avg, L), sa.avg === null ? X.satNone : X.satSub(sa.n)],
    [X.prosp, nProsp, ''], [X.crisis, nCrisis, '']];
  const st = Econ.bands(E).slice().reverse();
  const hist = (E.inflationHistory || []).slice().reverse();
  $('#eco').innerHTML = `<p class="eco-admin"><a class="btn" href="../admin/#eco">${e(X.adm)}</a><small class="muted">${e(X.admHint)}</small></p>${b.provisional ? `<p class="eco-warn">${e(X.warn)}</p>` : ''}
    <div class="eco-sum">${sum.map(([k, v, s]) => `<div><small>${e(k)}</small><b>${e(v)}</b><small>${e(s)}</small></div>`).join('')}</div>
    <div class="eco-ctl"><input id="q" type="search" placeholder="${e(X.search)}" aria-label="${e(X.search)}">
      <select id="fd" aria-label="${e(X.allDiv)}"><option value="">${X.allDiv}</option>${['alnitak', 'alnilam', 'mintaka'].map(d => `<option value="${d}">${d.toUpperCase()}</option>`).join('')}</select>
      <select id="fs" aria-label="${e(X.allSt)}"><option value="">${X.allSt}</option>${st.map(x => `<option value="${x.id}">${e(Econ.LB[L].st[x.id])}</option>`).join('')}</select>
      <select id="so" aria-label="sort"><option value="name">${X.sName}</option><option value="idx">${X.sIdx}</option><option value="real">${X.sReal}</option><option value="sat">${X.sSat}</option></select></div>
    <div id="eco-list"><div class="eco-head"><span>${X.hName}</span><span>${X.hAdj}</span><span>${X.hNom}</span><span>${X.hReal}</span><span>${X.hHealth}</span></div><div id="rows"></div></div>
    <h3 style="margin-top:3rem">${X.hist}</h3>
    ${hist.length ? `<ul class="eco-hist">${hist.map(h => `<li><time>${e(h.date)}</time>${h.on ? X.on + ' · ' + n(h.rate) + '%' : X.offs}${h.note ? ' — ' + e(h.note) : ''}</li>`).join('')}</ul>` : `<p class="muted">${X.noHist}</p>`}
    <p style="margin-top:2rem"><a class="btn" href="../index.html#states">${X.back}</a></p>`;

  function draw() {
    const q = $('#q').value.trim().toLowerCase(), fd = $('#fd').value, fs = $('#fs').value, so = $('#so').value;
    const l = all.filter(x => (!q || x.s.name.toLowerCase().includes(q)) && (!fd || x.s.div === fd) && (!fs || x.c.status.id === fs));
    const sv = x => (x.c.sat === null ? -1 : x.c.sat);
    l.sort(so === 'idx' ? (a, c) => c.c.index - a.c.index : so === 'real' ? (a, c) => c.c.real - a.c.real
      : so === 'sat' ? (a, c) => sv(c) - sv(a) : (a, c) => a.s.name.localeCompare(c.s.name));
    $('#rows').innerHTML = l.length ? l.map(x => `<a class="eco-row" href="negara.html?n=${encodeURIComponent(x.slug)}">
      <span class="n"><b style="color:${COL[x.s.div]}">${e(x.s.name)}</b><small>${e(x.s.div.toUpperCase())} · ${e(x.id)}</small></span>
      <span data-k="${X.hAdj}">${Econ.pct(x.c.adj)}</span><span data-k="${X.hNom}">${n(x.c.nominal)}</span><span data-k="${X.hReal}">${n(x.c.real)}</span>
      <span class="h">${Econ.bar(E, x.c.index, L)}<span style="color:${x.c.status.color}">${x.c.index} · ${e(Econ.LB[L].st[x.c.status.id])}</span>
      <span class="satline">${X.hSat}: ${x.c.sat === null ? e(X.unrated) : x.c.sat + ' · ' + e(Econ.satLabel(x.c.sat, L))}</span></span></a>`).join('') : `<p class="eco-empty">${X.none}</p>`;
  }
  ['#q', '#fd', '#fs', '#so'].forEach(s => $(s).addEventListener('input', draw));
  draw();
}).catch(() => $('#eco').textContent = 'Serve via a web server / GitHub Pages');

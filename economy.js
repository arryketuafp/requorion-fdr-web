/* Mesin ekonomi Requorion — dipakai halaman negara dan halaman Ekonomi Federasi.
   Semua angka dihitung dari assets/data/economy.json; ubah data di sana (lewat Excel), bukan di sini.
   Nominal = Dasar × (1 + penyesuaian/100) · Riil = Nominal / (1 + inflasi/100)
   Indeks  = clamp(round(dasar_indeks + penyesuaian×bobot − inflasi×bobot), 0, 100) */
const Econ = (() => {
  const LB = {
    id: {
      ind: { industry: 'Industri & Produksi', trade: 'Perdagangan & Investasi', infra: 'Infrastruktur & Teknologi', hr: 'SDM & Produktivitas', stability: 'Stabilitas Nasional', external: 'Kondisi Eksternal' },
      cond: { vgood: 'Sangat baik', good: 'Baik', normal: 'Normal', bad: 'Buruk', vbad: 'Sangat buruk' },
      st: { prosperity: 'Kemakmuran', stable: 'Stabil', warning: 'Waspada', recession: 'Resesi', depression: 'Depresi' },
      t: { eco: 'Ekonomi', nominal: 'Pendapatan nominal', real: 'Pendapatan riil', adj: 'Penyesuaian ekonomi', health: 'Kesehatan ekonomi', per: 'per tahun', infOn: 'Inflasi global', defOn: 'Deflasi global', treasury: 'Kas negara', infOff: 'Inflasi global nonaktif (0%)', provisional: 'Pendapatan dasar belum ditetapkan; angka memakai nilai sementara', note: 'Catatan', ind: 'Indikator', sat: 'Kepuasan terhadap Federasi', satNone: 'Belum dinilai' },
      sat: ['Sangat tidak puas', 'Kurang puas', 'Netral', 'Puas', 'Sangat puas']
    },
    en: {
      ind: { industry: 'Industry & Production', trade: 'Trade & Investment', infra: 'Infrastructure & Technology', hr: 'Human Resources & Productivity', stability: 'National Stability', external: 'External Conditions' },
      cond: { vgood: 'Very good', good: 'Good', normal: 'Normal', bad: 'Bad', vbad: 'Very bad' },
      st: { prosperity: 'Prosperity', stable: 'Stable', warning: 'Warning', recession: 'Recession', depression: 'Depression' },
      t: { eco: 'Economy', nominal: 'Nominal income', real: 'Real income', adj: 'Economic adjustment', health: 'Economic health', per: 'per year', infOn: 'Global inflation', defOn: 'Global deflation', treasury: 'State treasury', infOff: 'Global inflation is off (0%)', provisional: 'Base income is not set yet; figures use a provisional value', note: 'Note', ind: 'Indicator', sat: 'Satisfaction with the Federation', satNone: 'Not rated yet' },
      sat: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied']
    }
  };
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const num = (n, L) => Number(n).toLocaleString(L === 'en' ? 'en-US' : 'id-ID', { maximumFractionDigits: 2 });
  const pct = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n) + '%';

  // Tarif yang dipakai hitungan: 0 bila OFF (tarif tersimpan tidak dihapus).
  const infl = E => (E.inflation && E.inflation.on ? Number(E.inflation.rate) || 0 : 0);
  // Mode harga: 'off' | 'inflation' (harga naik) | 'deflation' (harga turun).
  const priceMode = E => (!E.inflation || !E.inflation.on ? 'off' : E.inflation.mode === 'deflation' ? 'deflation' : 'inflation');
  // Faktor tingkat harga: inflasi 75% -> 1,75 ; deflasi 20% -> 0,80 (harga turun, nilai riil naik).
  const priceIndex = E => { const m = priceMode(E), r = infl(E); return m === 'deflation' ? Math.max(0.05, 1 - r / 100) : m === 'inflation' ? 1 + r / 100 : 1; };
  const LEVELS = ['vgood', 'good', 'normal', 'bad', 'vbad'];
  const MAX_ADJ = 90;   // batas total penyesuaian faktor: -90% .. +90%
  const base = E => {
    const b = E.baseIncome;
    const set = typeof b === 'number' && b > 0;
    return { value: set ? b : Number(E.provisionalBaseIncome) || 0, provisional: !set };
  };
  const bands = E => [...E.model.bands].sort((a, b) => b.min - a.min);
  const band = (E, idx) => bands(E).find(b => idx >= b.min) || bands(E).slice(-1)[0];

  function calc(E, a) {
    a = a || {};
    let adj = 0;
    const rows = E.model.indicators.map(m => {
      const c = LEVELS.includes(a[m.id]) ? a[m.id] : 'normal';
      const p = Number(c === 'vgood' ? m.vgood : c === 'good' ? m.good : c === 'bad' ? m.bad : c === 'vbad' ? m.vbad : 0) || 0;
      adj += p;
      return { id: m.id, cond: c, pts: p };
    });
    const rawAdj = adj; adj = clamp(adj, -MAX_ADJ, MAX_ADJ);
    const I = infl(E), B = base(E).value, h = E.model.health;
    const sI = priceMode(E) === 'deflation' ? -I : I;   // deflasi meringankan tekanan harga pada indeks kesehatan
    const nominal = B * (1 + adj / 100);
    const real = nominal / priceIndex(E);
    const index = clamp(Math.round(h.base + adj * h.adjWeight - sI * h.inflationWeight), 0, 100);
    return { rows, adj, rawAdj, nominal, real, index, status: band(E, index), note: a.note || '' };
  }

  // Indeks Kepuasan Federasi (0-100): diisi admin per negara; indeks federasi = rata-rata negara yang sudah dinilai.
  const satIdx = v => (v >= 80 ? 4 : v >= 60 ? 3 : v >= 40 ? 2 : v >= 20 ? 1 : 0);
  const satLabel = (v, L) => LB[L === 'en' ? 'en' : 'id'].sat[satIdx(v)];
  function satBar(v, L) {
    return `<div class="hwrap sat" role="img" aria-label="${v}/100 — ${e(satLabel(v, L))}"><div class="hbar sbar"><span class="sfill" style="width:${v}%"></span></div><b class="hmark" style="left:${v}%"></b></div>`;
  }

  // Bilah status horizontal: spektrum merah→hijau, bagian di kanan indeks digelapkan.
  function bar(E, index, L) {
    const asc = bands(E).slice().reverse();
    const st = band(E, index);
    return `<div class="hwrap" role="img" aria-label="${index}/100 — ${e(LB[L].st[st.id])}">
      <div class="hbar">${asc.map(b => `<i style="background:${b.color}"></i>`).join('')}<span class="hmask" style="width:${100 - index}%"></span></div>
      <b class="hmark" style="left:${index}%"></b></div>`;
  }

  function card(E, slug, L) {
    L = L === 'en' ? 'en' : 'id';
    const t = LB[L].t, c = calc(E, (E.assessments || {})[slug]), b = base(E);
    const inf = priceMode(E) === 'off' ? t.infOff : `${priceMode(E) === 'deflation' ? t.defOn : t.infOn}: ${num(infl(E), L)}%`;
    return `<section class="eco-card"><h3 class="eco-h">${t.eco}</h3>
      <div class="eco-figs">
        <div><small>${t.nominal}</small><b>${num(c.nominal, L)}</b><small>${e(E.currency)} ${t.per}</small></div>
        <div><small>${t.real}</small><b>${num(c.real, L)}</b><small>${e(E.currency)} ${t.per}</small></div>
        <div><small>${t.adj}</small><b>${pct(c.adj)}</b></div>
        ${E.treasury && E.treasury[slug] !== undefined ? `<div><small>${t.treasury}</small><b>${num(E.treasury[slug], L)}</b><small>${e(E.currency)}</small></div>` : ''}
      </div>
      <div class="eco-health"><div class="eco-hl"><span>${t.health}</span><b style="color:${c.status.color}">${c.index} · ${e(LB[L].st[c.status.id])}</b></div>${bar(E, c.index, L)}</div>
      <ul class="eco-ind">${c.rows.map(r => `<li><span>${e(LB[L].ind[r.id])}</span><em class="${r.cond}">${LB[L].cond[r.cond]}${r.pts ? ' ' + pct(r.pts) : ''}</em></li>`).join('')}</ul>
      ${c.note ? `<p class="muted">${t.note}: ${e(c.note)}</p>` : ''}
      <p class="muted eco-foot">${e(inf)}.${b.provisional ? ' ' + t.provisional + '.' : ''}</p></section>`;
  }

  return { LB, calc, bar, card, band, bands, infl, base, num, pct, e, satLabel, satBar, priceMode, priceIndex, LEVELS, MAX_ADJ };
})();
if (typeof module !== 'undefined') module.exports = Econ;

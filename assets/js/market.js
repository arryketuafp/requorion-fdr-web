/* tampilan publik IHSR, Tael, dan kurs */
(function () {
  const box = document.getElementById('market'); if (!box) return;
  const f = n => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const pct = n => `<span class="${tone(n)}">${n > 0 ? '▲ +' : n < 0 ? '▼ ' : ''}${f(n)}%</span>`;
  const eco = box.closest('main') && !location.pathname.includes('/pages/') ? '<p class="center"><a class="btn ghost" href="pages/ekonomi.html">Lihat ekonomi federasi</a></p>' : '';
  const day = t => new Date(t).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' });
  /* Grafik 90 hari. Titik nyata = terbitan dan transaksi; goyangan harian di antaranya hanya simulasi (tetap sama tiap dibuka). */
  function chart(ev) {
    const D = 864e5, now = Date.now(), from = Math.max(now - 90 * D, (ev.length ? ev[0].at : now) - 30 * D);
    const real = [{ at: from, v: ([...ev].reverse().find(x => x.at <= from) || { v: 1000 }).v }, ...ev.filter(x => x.at > from)];
    real.push({ at: Math.max(now, real.at(-1).at + 1), v: real.at(-1).v });
    const noise = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
    const pts = [];
    for (let i = 0; i < real.length - 1; i++) {
      const a = real[i], b = real[i + 1]; pts.push(a);
      for (let t = a.at + D / 2; t < b.at; t += D / 2) { const q = (t - a.at) / (b.at - a.at); pts.push({ at: t, v: (a.v + (b.v - a.v) * q) * (1 + noise(Math.floor(t / (D / 2))) * .006 * Math.min(1, q * 8, (1 - q) * 8)) }); }
    }
    pts.push(real.at(-1));
    const vs = pts.map(p => p.v), pad = (Math.max(...vs) - Math.min(...vs)) * .1 || 5, lo = Math.min(...vs) - pad, hi = Math.max(...vs) + pad;
    const W = 640, H = 300, L = 56, R = 10, T = 10, B = 26, x = t => L + (t - from) / (pts.at(-1).at - from) * (W - L - R), y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const col = vs.at(-1) > vs[0] ? '#6fe0a8' : vs.at(-1) < vs[0] ? '#ff8a8a' : '#9aa3b5', line = pts.map(p => x(p.at).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' ');
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#9aa3b5" stroke-opacity=".2"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString('id-ID', { maximumFractionDigits: 0 })}</text>`; }
    for (let i = 0; i <= 3; i++) { const t = from + (pts.at(-1).at - from) * i / 3; g += `<text x="${x(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}">${day(t)}</text>`; }
    return `<svg class="ihsr" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik IHSR" fill="#9aa3b5" font-size="18">${g}<polygon points="${L},${H - B} ${line} ${W - R},${H - B}" fill="${col}" fill-opacity=".12"/><polyline points="${line}" fill="none" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"/></svg><p class="muted"><small>Titik utama: terbitan IHSR dan transaksi. Goyangan harian di antaranya adalah simulasi.</small></p>`;
  }
  const card = (t, v, d) => `<div>${t}<b>${v}</b>${d}</div>`;
  Promise.all(['rfas_market', 'rfas_loans', 'rfas_stock_state'].map(n => Rfas.rpc(n, {}, 8000).catch(() => null))).then(([rows, loans, st]) => {
    const l = rows && rows.at(-1), t = l ? l.tael : null;
    const ev = (st && st.chart) || [], now = ev.length ? ev.at(-1).v : l ? l.index : 1000, before = ev.length > 1 ? ev.at(-2).v : 1000, move = ev.length ? (now / before - 1) * 100 : 0;
    let h = '<h3>IHSR, Mata Uang, dan Pinjaman</h3><p class="muted">' + (l ? 'Periode ' + esc(l.period) : rows ? 'Data pasar belum diterbitkan.' : 'Data pasar belum bisa dimuat.') + '</p>';
    h += '<div class="mk-top">' + card('IHSR', `<span class="${tone(move)}">${f(now)}</span>`, pct(move)) + [['Tael Emas', 'gold'], ['Tael Perak', 'silver'], ['Kekuatan Tael', 'total']].map(([n, k]) => card(n, t ? pct(t[k]) : '—', '')).join('') + '</div>';
    h += chart(st ? st.chart : []);
    if (l) {
      const price = new Map((st ? st.stocks : []).map(x => [x.name, x.price]));
      h += `<div class="mk-top"><div>Saham<table>${l.companies.map(c => `<tr><td>${esc(c.name)} <small>${c.w}%</small></td><td>${price.has(c.name) ? f(price.get(c.name)) + ' TE' : ''}</td><td>${pct(c.r)}</td></tr>`).join('')}</table></div>
      <div>Kurs per 1 Tael Emas<table>${l.currencies.map(c => `<tr><td>${esc(c.name)}</td><td>${f(c.fx)}</td><td>${pct(c.local)}</td></tr>`).join('') || '<tr><td>Belum ada mata uang lain</td></tr>'}</table></div></div>`;
    }
    if (st && st.trades.length) h += '<h4>Transaksi saham</h4><div style="overflow-x:auto"><table><tr><td>Waktu</td><td>Negara</td><td>Perusahaan</td><td>Jenis</td><td>Lembar</td><td>Harga</td></tr>' + st.trades.slice(0, 15).map(t => `<tr><td>${day(t.at)}</td><td>${esc(t.country)}</td><td>${esc(t.company)}</td><td class="${t.side === 'buy' ? 'up' : 'down'}">${t.side === 'buy' ? 'Beli' : 'Jual'}</td><td>${t.qty.toLocaleString('id-ID')}</td><td>${f(t.price)}</td></tr>`).join('') + '</table></div>';
    if (st && st.holdings.length) h += '<h4>Pemegang saham</h4><div style="overflow-x:auto"><table><tr><td>Negara</td><td>Perusahaan</td><td>Lembar</td></tr>' + st.holdings.map(x => `<tr><td>${esc(x.country)}</td><td>${esc(x.company)}</td><td>${x.qty.toLocaleString('id-ID')}</td></tr>`).join('') + '</table></div>';
    h += '<h4>Dana Pinjaman Federasi</h4>' + (!loans ? '<p class="muted">Data pinjaman belum bisa dimuat.</p>' : !loans.length ? '<p class="muted">Belum ada pinjaman.</p>' :
      '<div style="overflow-x:auto"><table><tr><td>Negara</td><td>Pokok (TE)</td><td>Bunga</td><td>Sisa (TE)</td><td>Status</td></tr>' + loans.map(x => `<tr><td>${esc(x.country)}</td><td>${f(x.principal)}</td><td>${x.rate}% ${esc(x.rating)}</td><td>${f(x.outstanding)}</td><td>${esc(x.status)}</td></tr>`).join('') + '</table></div>');
    box.innerHTML = h + eco;
  });
})();

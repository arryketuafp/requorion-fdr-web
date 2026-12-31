/* tampilan publik IHSR, Tael, dan kurs */
(function () {
  const box = document.getElementById('market'); if (!box) return;
  const f = n => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const pct = n => `<span class="${tone(n)}">${n > 0 ? '▲ +' : n < 0 ? '▼ ' : ''}${f(n)}%</span>`;
  const eco = box.closest('main') && !location.pathname.includes('/pages/') ? '<p class="center"><a class="btn ghost" href="pages/ekonomi.html">Lihat ekonomi federasi</a></p>' : '';
  const card = (t, v, d) => `<div>${t}<b>${v}</b>${d}</div>`;
  Promise.all(['rfas_market', 'rfas_loans'].map(n => Rfas.rpc(n, {}, 8000).catch(() => null))).then(([rows, loans]) => {
    const l = rows && rows.at(-1), t = l ? l.tael : null;
    let h = '<h3>IHSR, Mata Uang, dan Pinjaman</h3><p class="muted">' + (l ? 'Periode ' + esc(l.period) : rows ? 'Data pasar belum diterbitkan.' : 'Data pasar belum bisa dimuat.') + '</p>';
    h += '<div class="mk-top">' + card('IHSR', `<span class="${tone(l ? l.change : 0)}">${f(l ? l.index : 1000)}</span>`, pct(l ? l.change : 0)) + [['Tael Emas', 'gold'], ['Tael Perak', 'silver'], ['Kekuatan Tael', 'total']].map(([n, k]) => card(n, t ? pct(t[k]) : '—', '')).join('') + '</div>';
    if (!l) h += '<svg viewBox="0 0 600 90" preserveAspectRatio="none" aria-hidden="true"><path d="M0 45H600" stroke="#9aa3b5" stroke-width="2"/></svg>';
    if (l) {
      const v = [1000, ...rows.slice(-12).map(r => r.index)], lo = Math.min(...v), span = Math.max(...v) - lo || 1;
      h += `<svg viewBox="0 0 600 90" preserveAspectRatio="none" role="img" aria-label="Grafik IHSR"><polyline fill="none" stroke="${{ up: '#6fe0a8', down: '#ff8a8a', flat: '#9aa3b5' }[tone(l.change)]}" stroke-width="2" vector-effect="non-scaling-stroke" points="${v.map((y, i) => (i * 600 / (v.length - 1)) + ',' + (84 - (y - lo) / span * 78)).join(' ')}"/></svg>
      <div class="mk-top"><div>Saham<table>${l.companies.map(c => `<tr><td>${esc(c.name)} <small>${c.w}%</small></td><td>${pct(c.r)}</td></tr>`).join('')}</table></div>
      <div>Kurs per 1 Tael Emas<table>${l.currencies.map(c => `<tr><td>${esc(c.name)}</td><td>${f(c.fx)}</td><td>${pct(c.local)}</td></tr>`).join('') || '<tr><td>Belum ada mata uang lain</td></tr>'}</table></div></div>`;
    }
    h += '<h4>Dana Pinjaman Federasi</h4>' + (!loans ? '<p class="muted">Data pinjaman belum bisa dimuat.</p>' : !loans.length ? '<p class="muted">Belum ada pinjaman.</p>' :
      '<div style="overflow-x:auto"><table><tr><td>Negara</td><td>Pokok (TE)</td><td>Bunga</td><td>Sisa (TE)</td><td>Status</td></tr>' + loans.map(x => `<tr><td>${esc(x.country)}</td><td>${f(x.principal)}</td><td>${x.rate}% ${esc(x.rating)}</td><td>${f(x.outstanding)}</td><td>${esc(x.status)}</td></tr>`).join('') + '</table></div>');
    box.innerHTML = h + eco;
  });
})();

/* tampilan publik IHSR, Tael, dan kurs */
(function () {
  const box = document.getElementById('market'); if (!box) return;
  const f = n => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const pct = n => `<span class="${n > 0 ? 'up' : n < 0 ? 'down' : ''}">${n > 0 ? '▲ +' : n < 0 ? '▼ ' : ''}${f(n)}%</span>`;
  Rfas.rpc('rfas_market', {}, 6000).then(rows => {
    const l = rows.at(-1), head = '<h3>IHSR dan Mata Uang</h3>';
    const card = (t, v, d) => `<div>${t}<b>${v}</b>${d}</div>`;
    if (!l) { box.innerHTML = head + '<div class="mk-top">' + card('IHSR', f(1000), 'Nilai dasar') + '</div><p class="muted">Data pasar belum diterbitkan.</p>'; return; }
    const v = [1000, ...rows.slice(-12).map(r => r.index)], lo = Math.min(...v), span = Math.max(...v) - lo || 1;
    const pts = v.map((y, i) => (i * 600 / (v.length - 1)) + ',' + (84 - (y - lo) / span * 78)).join(' ');
    box.innerHTML = head + `<p class="muted">Periode ${esc(l.period)}</p><div class="mk-top">${card('IHSR', f(l.index), pct(l.change))}${card('Tael Emas', '', pct(l.tael.gold))}${card('Tael Perak', '', pct(l.tael.silver))}${card('Kekuatan Tael', '', pct(l.tael.total))}</div>
      <svg viewBox="0 0 600 90" preserveAspectRatio="none" role="img" aria-label="Grafik IHSR"><polyline fill="none" stroke="#C6A45C" stroke-width="2" vector-effect="non-scaling-stroke" points="${pts}"/></svg>
      <div class="mk-top"><div>Saham<table>${l.companies.map(c => `<tr><td>${esc(c.name)} <small>${c.w}%</small></td><td>${pct(c.r)}</td></tr>`).join('')}</table></div>
      <div>Kurs per 1 Tael Emas<table>${l.currencies.map(c => `<tr><td>${esc(c.name)}</td><td>${f(c.fx)}</td><td>${pct(c.local)}</td></tr>`).join('') || '<tr><td>Belum ada mata uang lain</td></tr>'}</table></div></div>`;
  }).catch(() => { box.innerHTML = '<h3>IHSR dan Mata Uang</h3><p class="muted">Data pasar belum bisa dimuat. Muat ulang halaman.</p>'; });
})();

/* tampilan publik IHSR, Tael, dan kurs */
(function () {
  const box = document.getElementById('market'); if (!box) return;
  const f = n => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const tone = n => n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const pct = n => `<span class="${tone(n)}">${n > 0 ? '▲ +' : n < 0 ? '▼ ' : ''}${f(n)}%</span>`;
  const eco = box.closest('main') && !location.pathname.includes('/pages/') ? '<p class="center"><a class="btn ghost" href="pages/ekonomi.html">Lihat ekonomi federasi</a></p>' : '';
  const day = t => new Date(t).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' });
  const card = (t, v, d) => `<div>${t}<b>${v}</b>${d}</div>`;
  Promise.all(['rfas_market', 'rfas_loans', 'rfas_stock_state'].map(n => Rfas.rpc(n, {}, 8000).catch(() => null))).then(([rows, loans, st]) => {
    const l = rows && rows.at(-1), t = l ? l.tael : null;
    const ev = (st && st.chart) || [], now = ev.length ? ev.at(-1).v : l ? l.index : 1000, before = ev.length > 1 ? ev.at(-2).v : 1000, move = ev.length ? (now / before - 1) * 100 : 0;
    let h = '<h3>IHSR, Mata Uang, dan Pinjaman</h3><p class="muted">' + (l ? 'Periode ' + esc(l.period) : rows ? 'Data pasar belum diterbitkan.' : 'Data pasar belum bisa dimuat.') + '</p>';
    h += '<div class="mk-top">' + card('IHSR', `<span class="${tone(move)}">${f(now)}</span>`, pct(move)) + [['Tael Emas', 'gold'], ['Tael Perak', 'silver'], ['Kekuatan Tael', 'total']].map(([n, k]) => card(n, t ? pct(t[k]) : '—', '')).join('') + '</div>';
    h += '<div id="ihsr-live"></div>';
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
    const top = box.querySelector('.mk-top b');
    Live.mount(box.querySelector('#ihsr-live'), () => ({ key: 'IHSR', at: t => ev.reduce((v, x) => x.at <= t ? x.v : v, 1000) }), v => { top.textContent = f(v); });
  });
})();

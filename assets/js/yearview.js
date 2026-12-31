/* beranda: seluruh bulan dalam setahun Requorion + agenda (resmi dan buatan sendiri di peramban ini) */
(function () {
  const box = document.getElementById('yr'); if (!box) return;
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  Promise.all([Huangdi.cfg || Huangdi.load(''), fetch('assets/data/events.json').then(r => r.json()).catch(() => ({}))]).then(([, off]) => {
    let mine = []; try { mine = JSON.parse(localStorage.getItem('huangdi-events')) || []; } catch (e) {}
    const H = Huangdi, n = H.now(), M = H.cfg.months;
    const ev = [...(off.events || []), ...mine].map(e => ({ ...e, a: H.absOf(e.year, e.month, e.day) })).sort((x, y) => x.a - y.a);
    const up = ev.filter(e => e.a >= n.abs);
    box.innerHTML = '<div class="yr">' + M.map((m, i) => `<div class="${i === n.month ? 'on' : ''}"><b>${esc(m)}</b><br>` + [1, 2, 3, 4, 5, 6].map(d => {
      const a = H.absOf(n.year, i, d), has = ev.some(e => e.a === a);
      return `<span class="${a === n.abs ? 'now' : ''} ${has ? 'ev' : ''}" title="${H.fmt(H.startOf(a), { day: 'numeric', month: 'short' })}">${d}</span>`;
    }).join('') + '</div>').join('') + '</div><h4>Agenda Requorion</h4><ul class="agenda">' +
      (up.length ? up.map(e => `<li><small>${e.day} ${esc(M[e.month])} ${e.year}</small><br><b>${esc(e.title)}</b> ${esc(e.note || '')}</li>`).join('') : '<li class="muted">Belum ada agenda.</li>') + '</ul>';
  });
})();

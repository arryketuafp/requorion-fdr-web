/* Indeks Kepuasan Federasi di beranda: rata-rata skor kepuasan negara anggota (diisi admin lewat dashboard). */
(function () {
  'use strict';
  var T = {
    id: { t: 'INDEKS KEPUASAN FEDERASI', s: 'Seberapa puas negara anggota terhadap Federasi Requorion.', rated: function (n, t) { return n + ' dari ' + t + ' negara anggota telah dinilai'; }, none: 'Belum ada penilaian dari administrator.', btn: 'LIHAT EKONOMI FEDERASI' },
    en: { t: 'FEDERATION SATISFACTION INDEX', s: 'How satisfied member states are with the Requorion Federation.', rated: function (n, t) { return n + ' of ' + t + ' member states rated'; }, none: 'No ratings from the administrators yet.', btn: 'VIEW FEDERATION ECONOMY' }
  };
  var data = null;
  function draw() {
    var host = document.getElementById('sat'); if (!host || !data || typeof Econ === 'undefined') return;
    var L = document.documentElement.lang === 'en' ? 'en' : 'id', X = T[L], e = Econ.e;
    document.getElementById('sat-t').textContent = X.t; document.getElementById('sat-s').textContent = X.s;
    var ids = data.D.states.map(function (s) { return s.id; }).filter(Boolean), sa = Econ.satAvg(data.E, ids);
    if (sa.avg === null) { host.innerHTML = '<div class="sat-box"><p class="muted">' + e(X.none) + '</p><p><a class="btn" href="pages/ekonomi.html">' + X.btn + '</a></p></div>'; return; }
    var counts = [0, 0, 0, 0, 0];
    ids.forEach(function (id) { var a = (data.E.assessments || {})[id]; if (a && a.sat !== null && a.sat !== undefined) counts[Math.min(4, Math.floor(Number(a.sat) / 20))]++; });
    var max = Math.max.apply(null, counts) || 1, names = Econ.LB[L].sat;
    var rows = [4, 3, 2, 1, 0].map(function (i) { return '<div class="sd"><span>' + e(names[i]) + '</span><i><u style="width:' + (counts[i] / max * 100) + '%"></u></i><em>' + counts[i] + '</em></div>'; }).join('');
    host.innerHTML = '<div class="sat-box"><div class="sat-main"><b class="sat-n">' + sa.avg + '</b><span class="sat-l">' + e(Econ.satLabel(sa.avg, L)) + '</span></div>' +
      Econ.satBar(sa.avg, L) + '<p class="muted">' + e(X.rated(sa.n, ids.length)) + '</p><div class="sat-dist">' + rows + '</div><p><a class="btn" href="pages/ekonomi.html">' + X.btn + '</a></p></div>';
  }
  Promise.all([fetch('assets/data/data.json').then(function (r) { return r.json(); }), Rfas.economy('assets/data/economy.json')])
    .then(function (r) { data = { D: r[0], E: r[1] }; draw(); }).catch(function () {});
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();

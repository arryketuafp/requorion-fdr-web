/* Indeks Kepuasan Federasi (0–100%): 1 negara = 1 suara per minggu (Kamis 00.00 WIB → Kamis berikutnya), nilai = persen suara "puas". */
(function () {
  'use strict';
  var T = {
    id: { t: 'INDEKS KEPUASAN FEDERASI', s: 'Seberapa puas negara anggota terhadap Federasi Requorion. Satu negara, satu suara, dihitung tiap minggu.',
      week: 'Tahun', ends: 'Periode berakhir', votes: 'suara', ok: 'puas', no: 'tidak puas', none: 'Belum ada suara minggu ini', prev: 'Minggu lalu', trend: 'Tren mingguan', cm: 'Komentar (opsional, maks. 50 karakter)', cmh: 'Komentar minggu ini',
      vt: 'BERI SUARA', name: 'Nama negara', ph: 'Ketik nama negaramu…', puas: 'Puas', tidak: 'Tidak puas', send: 'KIRIM SUARA', rule: '1 negara = 1 suara per minggu. Suara menjadi bahan evaluasi Federasi.',
      eco: 'LIHAT EKONOMI FEDERASI', down: 'Layanan suara belum tersedia saat ini.',
      m: { pick: 'Pilih nama negara dari daftar.', choice: 'Pilih Puas atau Tidak puas.', done: function (c, y) { return 'Suara ' + c + ' tercatat untuk tahun ' + y + '. Terima kasih.'; },
        dup: function (c) { return c + ' sudah memberi suara minggu ini. Coba lagi setelah pergantian Kamis.'; }, many: 'Terlalu banyak percobaan. Coba lagi nanti.', err: 'Suara belum terkirim. Coba lagi.' } },
    en: { t: 'FEDERATION SATISFACTION INDEX', s: 'How satisfied member states are with the Requorion Federation. One state, one vote, counted weekly.',
      week: 'Year', ends: 'Period ends', votes: 'votes', ok: 'satisfied', no: 'dissatisfied', none: 'No votes yet this week', prev: 'Last week', trend: 'Weekly trend', cm: 'Comment (optional, max 50 characters)', cmh: 'Comments this week',
      vt: 'CAST YOUR VOTE', name: 'Country name', ph: 'Type your country name…', puas: 'Satisfied', tidak: 'Dissatisfied', send: 'SUBMIT VOTE', rule: '1 state = 1 vote per week. Votes feed the Federation’s weekly evaluation.',
      eco: 'VIEW FEDERATION ECONOMY', down: 'Voting is not available right now.',
      m: { pick: 'Choose a country name from the list.', choice: 'Choose Satisfied or Dissatisfied.', done: function (c, y) { return 'Vote for ' + c + ' recorded for year ' + y + '. Thank you.'; },
        dup: function (c) { return c + ' has already voted this week. Try again after Thursday’s rollover.'; }, many: 'Too many attempts. Try again later.', err: 'Your vote was not sent. Please try again.' } }
  };
  var st = null, states = [], msg = null, choice = '', note = '';
  function L() { return document.documentElement.lang === 'en' ? 'en' : 'id'; }
  function fmtEnd(ms, l) {
    return new Date(ms).toLocaleString(l === 'en' ? 'en-GB' : 'id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';
  }
  function draw() {
    var host = document.getElementById('sat'); if (!host || typeof Econ === 'undefined') return;
    var l = L(), X = T[l], e = Econ.e;
    document.getElementById('sat-t').textContent = X.t; document.getElementById('sat-s').textContent = X.s;
    var h = '<div class="sat-box">';
    if (!st) { h += '<p class="muted">' + e(X.down) + '</p>'; }
    else {
      var n = st.now, big = n.pct !== null ? n : (st.prev && st.prev.pct !== null ? st.prev : null);
      if (big) {
        h += '<div class="sat-main"><b class="sat-n">' + big.pct + '%</b><span class="sat-l">' + e(Econ.satLabel(big.pct, l)) + '</span></div>' + Econ.satBar(big.pct, l);
        h += '<p class="muted">' + e(X.week) + ' ' + big.year + ' · ' + big.total + ' ' + X.votes + ' · ' + big.satisfied + ' ' + X.ok + ' · ' + (big.total - big.satisfied) + ' ' + X.no + (big === n ? '' : ' (' + e(X.prev.toLowerCase()) + ')') + '</p>';
      } else h += '<p class="sat-l">' + e(X.none) + '</p>';
      h += '<p class="muted">' + e(X.week) + ' ' + n.year + ' · ' + e(X.ends) + ': ' + e(fmtEnd(n.end, l)) + '</p>';
      if (st.history.some(function (x) { return x.pct !== null; })) {
        h += '<div class="sat-trend" aria-label="' + e(X.trend) + '">' + st.history.map(function (x) {
          return '<div title="' + e(X.week + ' ' + x.year + ': ' + (x.pct === null ? '—' : x.pct + '% (' + x.total + ' ' + X.votes + ')')) + '"><i style="height:' + (x.pct === null ? 3 : Math.max(3, x.pct)) + '%"></i><small>' + String(x.year).slice(-2) + '</small></div>';
        }).join('') + '</div>';
      }
      h += '<form class="sat-vote" id="satf" autocomplete="off"><h4>' + X.vt + '</h4>' +
        '<label>' + e(X.name) + '<input id="sat-c" list="sat-dl" placeholder="' + e(X.ph) + '" autocomplete="off" spellcheck="false" required></label>' +
        '<datalist id="sat-dl">' + states.map(function (s) { return '<option value="' + e(s.name) + '"></option>'; }).join('') + '</datalist>' +
        '<div class="sat-choice" role="radiogroup"><button type="button" data-ch="puas" class="' + (choice === 'puas' ? 'on ok' : 'ok') + '" aria-pressed="' + (choice === 'puas') + '">' + e(X.puas) + '</button>' +
        '<button type="button" data-ch="tidak" class="' + (choice === 'tidak' ? 'on no' : 'no') + '" aria-pressed="' + (choice === 'tidak') + '">' + e(X.tidak) + '</button></div>' +
        '<label>' + e(X.cm) + '<input id="sat-k" maxlength="50" value="' + e(note) + '"><small id="sat-kn">' + note.length + '/50</small></label>' +
        '<button class="btn" type="submit">' + e(X.send) + '</button><small class="muted">' + e(X.rule) + '</small>' +
        '<p id="sat-m" class="sat-msg' + (msg && msg.err ? ' err' : '') + '" role="status">' + (msg ? e(msg.text(X.m)) : '') + '</p></form>';
      if (st.comments && st.comments.length) h += '<div class="sat-cm"><h4>' + e(X.cmh) + '</h4>' + st.comments.map(function (c) {
        return '<p><b class="' + (c.satisfied ? 'ok' : 'no') + '">' + e(c.country) + ' · ' + e(c.satisfied ? X.puas : X.tidak) + '</b><span>' + e(c.text) + '</span></p>';
      }).join('') + '</div>';
    }
    host.innerHTML = h + '<p><a class="btn ghost" href="pages/ekonomi.html">' + X.eco + '</a></p></div>';
    var c = document.getElementById('sat-c'); if (c && msg && msg.keep) c.value = msg.keep;
  }
  function load() { return Rfas.rpc('rfas_sat_status', {}, 5000).then(function (r) { st = r; }).catch(function () { st = null; }); }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-ch]'); if (!b || !document.getElementById('satf')) return;
    choice = b.dataset.ch; var name = document.getElementById('sat-c').value; msg = null; draw(); document.getElementById('sat-c').value = name;
  });
  document.addEventListener('input', function (ev) {
    if (ev.target.id !== 'sat-k') return;
    note = ev.target.value; document.getElementById('sat-kn').textContent = note.length + '/50';
  });
  document.addEventListener('submit', function (ev) {
    if (ev.target.id !== 'satf') return;
    ev.preventDefault();
    var inp = document.getElementById('sat-c'), name = inp.value.trim().toLowerCase();
    var s = states.filter(function (x) { return x.name.toLowerCase() === name; })[0];
    if (!s) { msg = { err: 1, keep: inp.value, text: function (m) { return m.pick; } }; draw(); return; }
    if (!choice) { msg = { err: 1, keep: inp.value, text: function (m) { return m.choice; } }; draw(); return; }
    var btn = ev.target.querySelector('button[type=submit]'); btn.disabled = true;
    Rfas.rpc('rfas_sat_vote', { country_id: s.id, choice: choice, comment: note }, 8000).then(function (r) {
      msg = { text: function (m) { return m.done(r.country, r.year); } }; choice = ''; note = '';
      return load();
    }).catch(function (err) {
      var code = err && err.message;
      msg = { err: 1, keep: inp.value, text: function (m) { return code === 'ALREADY_VOTED' ? m.dup(s.name) : code === 'TOO_MANY_REQUESTS' ? m.many : m.err; } };
    }).then(draw);
  });
  Rfas.siteData('assets/data/data.json').then(function (D) { states = D.states.filter(function (s) { return s.id; }); }).then(load).then(draw);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
})();

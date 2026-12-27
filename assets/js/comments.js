/* Komentar berita: maks. 100 karakter per pesan, 10 komentar per negara per hari (hari nyata, WIB). Tanpa login: pilih nama negara. */
(function () {
  'use strict';
  var TX = {
    id: { btn: 'Komentar', none: 'Belum ada komentar. Jadilah yang pertama.', country: 'Nama negara', ph: 'Tulis komentar (maks. 100 karakter)…', send: 'KIRIM', pick: 'Pilih nama negara dari daftar.', ok: 'Komentar terkirim.', left: function (n) { return 'Sisa komentar hari ini untuk negara ini: ' + n + '.'; },
      daily: 'Negara ini sudah mencapai 10 komentar hari ini. Coba lagi besok (WIB).', dup: 'Komentar yang sama baru saja dikirim.', many: 'Terlalu banyak percobaan. Coba lagi nanti.', err: 'Komentar belum terkirim. Coba lagi.', empty: 'Tulis komentarnya dulu.' },
    en: { btn: 'Comments', none: 'No comments yet. Be the first.', country: 'Country name', ph: 'Write a comment (max. 100 characters)…', send: 'POST', pick: 'Choose a country name from the list.', ok: 'Comment posted.', left: function (n) { return 'Comments left today for this country: ' + n + '.'; },
      daily: 'This country has reached 10 comments today. Try again tomorrow (WIB).', dup: 'That same comment was just posted.', many: 'Too many attempts. Try again later.', err: 'Comment not posted. Please try again.', empty: 'Write a comment first.' }
  };
  var lang = function () { return document.documentElement.lang === 'en' ? 'en' : 'id'; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fmt = function (ms) { return new Date(ms).toLocaleString(lang() === 'en' ? 'en-GB' : 'id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
  function states() { try { return (typeof window !== 'undefined' && Array.isArray(window._rqStates) && window._rqStates) || (typeof D !== 'undefined' && D.states) || []; } catch (e) { return []; } }
  function panel(box, data, note) {
    var X = TX[lang()], st = states(), dlId = 'cm-dl-' + String(box.dataset.nk || '').replace(/[^a-zA-Z0-9_-]/g, '');
    var last = ''; try { last = localStorage.getItem('rq_cm_country') || ''; } catch (e) { /* abaikan */ }
    var total = typeof data.total === 'number' ? data.total : data.comments.length;
    box.dataset.cc = String(total);
    var list = data.comments.length ? data.comments.map(function (c) { return '<li><b>' + esc(c.country) + '</b> <small>' + esc(fmt(c.at)) + ' WIB</small><span>' + esc(c.text) + '</span></li>'; }).join('') : '<li class="muted">' + esc(X.none) + '</li>';
    box.innerHTML = '<button class="nmore" data-cm="1">' + esc(X.btn) + ' (' + total + ')</button><div class="cm-p"><ul class="cm-l">' + list + '</ul>' +
      '<form class="cm-f" autocomplete="off"><input class="cm-c" list="' + esc(dlId) + '" placeholder="' + esc(X.country) + '" value="' + esc(last) + '" required autocomplete="off" spellcheck="false"><datalist id="' + esc(dlId) + '">' +
      st.map(function (s) { return '<option value="' + esc(s.name) + '"></option>'; }).join('') + '</datalist><input class="cm-t" maxlength="100" placeholder="' + esc(X.ph) + '" required><button class="btn" type="submit">' + esc(X.send) + '</button><small class="cm-n">0/100</small></form>' +
      '<p class="cm-m' + (note && note.err ? ' err' : '') + '" role="status">' + esc(note ? note.text : '') + '</p></div>';
    box.dataset.open = '1';
  }
  function load(box, note) {
    return Rfas.rpc('rfas_comments_list', { p_news_key: box.dataset.nk }, 6000).then(function (d) { panel(box, d, note); }).catch(function () { box.innerHTML = ''; });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-cm]'); if (!b) return;
    var box = b.closest('.cm'); if (!box) return;
    if (box.dataset.open) { box.dataset.open = ''; var n = Number(box.dataset.cc); if (!Number.isFinite(n)) n = box.querySelectorAll('.cm-l li:not(.muted)').length; box.innerHTML = '<button class="nmore" data-cm="1">' + esc(TX[lang()].btn) + ' (' + n + ')</button>'; return; }
    load(box, null);
  });
  document.addEventListener('input', function (ev) {
    if (ev.target.classList && ev.target.classList.contains('cm-t')) { var n = ev.target.closest('form').querySelector('.cm-n'); n.textContent = Array.from(ev.target.value).length + '/100'; }
  });
  document.addEventListener('submit', function (ev) {
    var f = ev.target; if (!f.classList || !f.classList.contains('cm-f')) return;
    ev.preventDefault();
    var X = TX[lang()], box = f.closest('.cm'), name = f.querySelector('.cm-c').value.trim().toLowerCase(), text = f.querySelector('.cm-t').value.trim();
    var s = states().filter(function (x) { return x.name.toLowerCase() === name; })[0];
    var show = function (t, err) { var m = box.querySelector('.cm-m'); m.textContent = t; m.className = 'cm-m' + (err ? ' err' : ''); };
    if (!s) return show(X.pick, true);
    if (!text) return show(X.empty, true);
    try { localStorage.setItem('rq_cm_country', s.name); } catch (e) { /* abaikan */ }
    f.querySelector('button').disabled = true;
    Rfas.rpc('rfas_comment_add', { p_news_key: box.dataset.nk, p_country: s.id, p_text: text }, 8000).then(function (r) {
      return load(box, { text: X.ok + ' ' + X.left(r.left) });
    }).catch(function (err) {
      var c = err && err.message, t = c === 'DAILY_LIMIT' ? X.daily : c === 'DUPLICATE' ? X.dup : c === 'TOO_MANY_REQUESTS' ? X.many : X.err;
      f.querySelector('button').disabled = false; show(t, true);
    });
  });
})();

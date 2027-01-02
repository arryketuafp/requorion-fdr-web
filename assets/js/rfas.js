/* RFAS — dashboard admin Requorion. Dua bagian saja:
   1) Ekonomi: inflasi global + pendapatan nasional tiap negara berdasarkan faktor pendapatan (diatur admin)
   2) Berita: input, hapus, dan tentukan Hotline.
   3) Country: tambah, renew (ubah data), hapus, dan pulihkan negara anggota.
   5) Kas negara, arsip kekaisaran, berita lama, dan moderasi komentar ada di bagian Ekonomi dan Berita.
   4) Foto: unggah foto (dikompres di browser) ke kategori Footage atau Wall of Fame, ubah keterangan, hapus.
   Masuk hanya dengan ID Admin. Semua perubahan lewat /api/rpc/* (Cloudflare Function + D1) dan langsung tampil di situs. */
(() => {
  'use strict';
  const e = Econ.e, $ = s => document.querySelector(s);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const IND = ['industry', 'trade', 'infra', 'hr', 'stability', 'external'];
  const COND = { vgood: 'Sangat baik', good: 'Baik', normal: 'Normal', bad: 'Buruk', vbad: 'Sangat buruk' };
  const ACAT = { decree: 'Dekret', edict: 'Titah', imperial: 'Peraturan Kekaisaran', ministerial: 'Peraturan Menteri' };
  const INDN = Econ.LB.id.ind;
  const todayWIB = () => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  const num = v => Econ.num(v, 'id');
  const rnd = () => 'f' + Math.random().toString(36).slice(2, 10);   // nama field acak: browser tidak menawarkan riwayat isian

  const S = {
    token: sessionStorage.getItem('rfas_t') || '', me: null, eco: null, news: [], states: [], ncats: {},
    view: ['news', 'country', 'photo'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'eco', reg: null, treasury: [], archive: [], overrides: [], comments: [], staticNews: [], inflMode: 'off', media: [], queue: [], medit: '', fM: '', cedit: '', fC: { q: '', d: '', s: 'active' }, inflOn: false, loading: false, busy: false, loginErr: '', fA: { q: '', d: '' }, fN: { q: '', c: '' }, more: {}
  };

  /* ---------- API ---------- */
  async function api(fn, args) {
    try { return await Rfas.rpc(fn, Object.assign({ p_token: S.token }, args || {}), 15000); }
    catch (err) { if (/SESSION_INVALID/.test(err.message)) await signOut('Sesi berakhir. Silakan masukkan ID Admin kembali.'); throw err; }
  }
  function toast(msg, type) {
    const t = $('#toast'); if (!t) return;
    t.innerHTML = `<div class="${type === 'err' ? 'err' : ''}">${e(msg)}</div>`;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.innerHTML = ''; }, 4200);
  }
  const ERR = { HOLDINGS_EXIST: 'Perusahaan yang sahamnya masih dimiliki negara tidak bisa dihapus.', TREASURY_NOT_INIT: 'Kas negara belum diatur.', NOT_ENOUGH_SHARES: 'Saham yang dimiliki tidak cukup.', LOT_LIMIT: 'Melebihi batas 1.000 lembar per perusahaan.', PRICE_MIN: 'Harga minimal 20 TE.', ID_EXISTS: 'ID itu sudah dipakai negara lain.', ID_REMOVED: 'ID itu milik negara yang sudah dihapus. Pakai tombol Pulihkan.', NAME_EXISTS: 'Nama negara itu sudah ada di divisi yang sama.',
    INVALID_ID: 'Format ID harus RQ-XXX-0000.', INVALID_ID_DIVISION: 'Angka pertama pada ID harus 1 (Alnitak), 2 (Alnilam), atau 3 (Mintaka).', INVALID_NAME: 'Nama negara wajib diisi (maks. 120 huruf).',
    INVALID_KIND: 'Pilih kategori foto.', INVALID_WTYPE: 'Pilih jenis poster (Federasi atau Negara Anggota).', INVALID_IMAGE: 'Berkas bukan gambar JPG, PNG, atau WebP yang valid.', FILE_TOO_LARGE: 'Foto masih terlalu besar setelah dikompres.', MEDIA_LIMIT: 'Batas jumlah foto tercapai.', MEDIA_NOT_FOUND: 'Foto tidak ditemukan.', INVALID_YEAR: 'Tahun tidak valid.',
    INVALID_LEADER: 'Nama pemimpin wajib diisi.', INVALID_RACE: 'Ras wajib diisi.', INVALID_POPULATION: 'Populasi harus bilangan bulat positif.', POPULATION_TOO_LOW: 'Populasi terlalu kecil (lebih kecil dari pertumbuhan tahun berjalan).',
    INVALID_CODE: 'Kode negara harus 3 huruf atau angka.', INVALID_DIVISION: 'Pilih divisi.', CODE_EXISTS: 'Kode 3 huruf itu sudah dipakai negara lain (termasuk yang sudah dihapus).', DIVISION_FULL: 'Nomor urut divisi itu sudah penuh (999).', ID_CONFLICT: 'ID bentrok, coba lagi.',
    INVALID_AMOUNT: 'Jumlah tidak valid.', NOTE_REQUIRED: 'Alasan wajib diisi.', ALREADY_INIT: 'Kas awal negara ini sudah diatur. Gunakan Kurangi kas.', TREASURY_NOT_SET: 'Kas negara ini belum diatur.', INSUFFICIENT_FUNDS: 'Kas tidak cukup; kas tidak boleh minus.', INVALID_MODE: 'Mode harga tidak valid.',
    TITLE_REQUIRED: 'Judul wajib diisi.', BODY_REQUIRED: 'Isi dokumen wajib diisi.', NEWS_NOT_FOUND: 'Berita tidak ditemukan.', ARCHIVE_NOT_FOUND: 'Dokumen arsip tidak ditemukan.', COMMENT_NOT_FOUND: 'Komentar tidak ditemukan.',
    COUNTRY_NOT_FOUND: 'Negara tidak ditemukan.', COUNTRY_REMOVED: 'Negara ini sudah dihapus. Pulihkan dulu.', ALREADY_REMOVED: 'Negara sudah dihapus.', ALREADY_ACTIVE: 'Negara sudah aktif.' };
  const fail = err => toast('Gagal: ' + (ERR[err.message] || err.message || 'tidak dapat terhubung ke server'), 'err');
  async function loadStatic() {
    const [I, D] = await Promise.all([fetch('../assets/data/i18n.json').then(r => r.json()), fetch('../assets/data/data.json').then(r => r.json())]);
    S.ncats = I.id.ncats;
    S.staticNews = (D.news || []).map(n => ({ key: Rfas.newsKey(n), title: (n.id && n.id[0]) || '', date: n.date || '', hot: !!n.hot, cat: (n.cats && n.cats[0]) || '', country: n.country || '' }));
  }
  async function loadAll() {
    const d = await api('rfas_admin_load', {});
    S.me = d.me; S.eco = d.economy; S.news = d.news; S.reg = d.registry; S.media = d.media || []; S.treasury = d.treasury || []; S.archive = d.archive || []; S.overrides = d.overrides || []; S.comments = d.comments || [];
    S.states = S.reg.countries.filter(c => c.status === 'active').map(c => ({ id: c.id, name: c.name, div: c.div }));
    S.inflMode = !S.eco.inflation.on ? 'off' : S.eco.inflation.mode === 'deflation' ? 'deflation' : 'inflation';
  }
  async function signOut(msg) {
    const t = S.token; S.token = ''; S.me = null; sessionStorage.removeItem('rfas_t'); S.loginErr = msg || '';
    if (t && !msg) { try { await Rfas.rpc('rfas_logout', { p_token: t }, 5000); } catch (x) { /* abaikan */ } }
    render();
  }

  /* ---------- login: hanya ID Admin ---------- */
  function loginView() {
    return `<main class="adm-wrap"><div class="lot r" data-lottie="orbit" aria-hidden="true"></div>
      <section class="adm-login"><img src="../assets/images/logo.png" alt=""><h1>DASHBOARD ADMIN</h1>
      <p class="muted" style="margin:0">Registrasi administrator Federasi Requorion</p>
      <form id="lf" autocomplete="off">
        <label>ID Admin<input id="aid" name="${rnd()}" type="text" required placeholder="Silakan masukkan ID Admin" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore></label>
        ${S.loginErr ? `<p class="err" role="alert">${e(S.loginErr)}</p>` : ''}
        <button class="adm-btn" type="submit"${S.busy ? ' disabled' : ''}>Masuk</button></form></section></main>`;
  }

  /* ---------- kerangka ---------- */
  const NAV = [['eco', 'Ekonomi'], ['news', 'Berita'], ['country', 'Country'], ['photo', 'Foto']];
  function shell() {
    return `<div class="adm-shell"><aside class="adm-side">
      <div class="adm-brand"><img src="../assets/images/logo.png" alt=""><div><b>RFAS</b><span>Dashboard Admin</span></div></div>
      <nav class="adm-nav">${NAV.map(([k, l]) => `<button data-nav="${k}" class="${S.view === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="adm-who"><div><strong>${e(S.me.name || S.me.admin_id)}</strong><small>${e(S.me.admin_id)}</small></div><button class="adm-btn ghost sm" data-act="logout">Keluar</button></div>
    </aside><main class="adm-main"><div class="adm-top"><h2>${{ eco: 'Ekonomi', news: 'Berita', country: 'Country', photo: 'Foto' }[S.view]}</h2></div><div id="view"></div></main></div>`;
  }
  function render() {
    const root = $('#root');
    if (!S.token || !S.me) { root.innerHTML = S.loading ? '<main class="adm-wrap"><p class="muted">Memuat…</p></main>' : loginView(); if (window.fxScan) fxScan(); return; }
    root.innerHTML = shell(); drawView();
  }
  function drawView() {
    const v = $('#view'); if (!v) return;
    if (S.view === 'eco') { v.innerHTML = ecoView(); drawAssess(); drawTreasury(); warnInfl(); drawSatNotes(); drawMarket(); drawGames(); drawStock(); drawLoan(); } else if (S.view === 'news') { v.innerHTML = newsView(); drawNewsList(); } else if (S.view === 'country') { v.innerHTML = countryView(); drawCountryList(); fillCountryForm(); } else { v.innerHTML = photoView(); drawQueue(); drawLibrary(); syncKind(); }
    if (window.fxScan) fxScan();
  }

  /* daftar panjang: tampilkan 5 baris dulu, sisanya lewat tombol Selengkapnya (baris hanya disembunyikan, isian tidak hilang) */
  const LIMIT = 5;
  const moreBtn = k => `<div class="adm-more"><button type="button" class="adm-btn ghost sm" data-act="more" data-k="${k}" hidden></button></div>`;
  function clip(k, tb) {
    const b = $(`[data-act="more"][data-k="${k}"]`); if (!tb || !b) return;
    const n = tb.querySelectorAll('tr').length, open = !!S.more[k];
    tb.classList.toggle('clip', !open);
    b.hidden = n <= LIMIT;
    b.textContent = open ? 'Ringkas' : `Selengkapnya (${n - LIMIT} negara lagi)`;
    b.setAttribute('aria-expanded', open);
  }

  /* ---------- 1. ekonomi ---------- */
  function treasuryPanel() {
    const act = S.states.slice().sort((a, b) => a.name.localeCompare(b.name));
    return `<section class="adm-panel"><h3>Kas negara</h3>
      <p class="hint">Kas awal diisi admin. Setiap pergantian tahun Requorion (Kamis 00.00 WIB) server menambah kas otomatis sebesar pendapatan <b>riil</b> negara. Pemasukan (transaksi, hadiah) dan pengurangan (mis. ekspansi) diisi admin dengan alasan; kas tidak boleh minus.</p>
      <form id="tf" class="adm-form" style="margin:.8rem 0"><div class="adm-grid">
        <label>Negara<select id="t-country">${act.map(s => `<option value="${e(s.id)}">${e(s.name)}</option>`).join('')}</select></label>
        <label>Tindakan<select id="t-kind"><option value="init">Atur kas awal</option><option value="add">Tambah kas (transaksi, hadiah, dll.)</option><option value="spend">Kurangi kas</option></select></label>
        <label>Jumlah (Tael Emas)<input id="t-amt" inputmode="decimal" required></label>
        <label>Alasan (wajib untuk tambah/kurang)<input id="t-note" maxlength="200"></label></div>
        <div class="adm-row"><button class="adm-btn" type="submit">Jalankan</button></div></form>
      <div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th><th>Kas</th><th>Pendapatan riil / tahun</th><th>Ditambah s.d. tahun</th><th></th></tr></thead><tbody id="ttbl"></tbody></table></div>${moreBtn('kas')}<div id="tlog"></div></section>`;
  }
  function drawTreasury() {
    const tb = $('#ttbl'); if (!tb) return;
    const nm = id => (S.reg.countries.find(c => c.id === id) || {}).name || id;
    tb.innerHTML = S.treasury.slice().sort((a, b) => nm(a.country_id).localeCompare(nm(b.country_id))).map(r => `<tr data-tid="${e(r.country_id)}"><td><b>${e(nm(r.country_id))}</b><br><small class="muted mono">${e(r.country_id)}</small></td>
      <td>${num(r.balance)}</td><td>${num(Econ.calc(S.eco, (S.eco.assessments || {})[r.country_id]).real)}</td><td>${r.last_year}</td><td><button class="adm-btn ghost sm" data-act="t-log">Riwayat</button></td></tr>`).join('')
      || '<tr><td colspan="5" class="muted">Belum ada negara dengan kas. Atur kas awal di atas.</td></tr>';
    clip('kas', tb);
  }
  const parseAmount = v => {
    const raw = String(v ?? '').trim();
    if (!raw || raw.startsWith('-') || /[−]/.test(raw)) return NaN;
    let t = raw.replace(/[^0-9.,]/g, '');
    if (!t) return NaN;
    const hasC = t.includes(','), hasD = t.includes('.');
    if (hasC && hasD) {
      if (t.lastIndexOf(',') > t.lastIndexOf('.')) t = t.replace(/\./g, '').replace(',', '.');
      else t = t.replace(/,/g, '');
    } else if (hasC) {
      if (/^\d{1,3}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');
      else t = t.replace(',', '.');
    } else if (hasD) {
      if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    }
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  };
  const prev = c => `${Econ.pct(c.adj)} · nominal ${num(c.nominal)} · riil ${num(c.real)} · indeks ${c.index}`;
  function ecoView() {
    const E = S.eco, hist = (E.inflationHistory || []).slice().reverse().slice(0, 12);
    return `<section class="adm-panel"><h3>Inflasi global</h3><div class="adm-form">
      <p class="hint">Berlaku sama untuk semua negara anggota. OFF = perhitungan memakai 0% dan tarif tetap tersimpan. Inflasi: harga naik, pendapatan riil turun. Deflasi: harga turun, pendapatan riil naik.</p>
      <div class="adm-row"><div class="seg" role="group" aria-label="Mode harga">${[['off', 'OFF'], ['inflation', 'INFLASI'], ['deflation', 'DEFLASI']].map(([v, l]) => `<button data-act="infl-on" data-v="${v}" class="${S.inflMode === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <p class="hint" id="i-warn" style="color:#E6C229" hidden>Ambang 75% tercapai: pasar cenderung terkoreksi oleh deflasi. Pertimbangkan beralih ke mode DEFLASI untuk menyeimbangkan harga pasar.</p>
      <div class="adm-grid"><label>Tarif (%) — inflasi maks. 10000, deflasi maks. 95<input id="i-rate" type="number" min="0" max="10000" step="0.01" value="${e(E.inflation.rate)}"></label>
      <label>Tanggal perubahan<input id="i-date" type="text" maxlength="40" value="${e(todayWIB())}"></label>
      <label>Catatan<input id="i-note" type="text" maxlength="300" placeholder="Alasan perubahan"></label></div>
      <div class="adm-row"><button class="adm-btn" data-act="save-infl">Simpan</button><span class="hint">Pendapatan riil semua negara dihitung ulang otomatis dan langsung tampil di situs.</span></div>
      ${hist.length ? `<h4>Riwayat inflasi</h4><ul class="log">${hist.map(x => `<li><time>${e(x.date)}</time><span>${x.on ? (x.mode === 'deflation' ? 'DEFLASI · ' : 'INFLASI · ') + num(x.rate) + '%' : 'OFF (tarif ' + num(x.rate) + '%)'} <button type="button" class="adm-btn ghost sm" data-act="h-del" data-id="${e(x.id)}">Hapus</button>${x.note ? ' — ' + e(x.note) : ''}</span></li>`).join('')}</ul>` : ''}
      </div></section>
      ${treasuryPanel()}
      <section class="adm-panel"><h3>Pendapatan nasional per negara</h3>
      <p class="hint" style="margin-bottom:.8rem">Pendapatan rata-rata negara <b>${num(E.baseIncome)} Tael Emas</b> per tahun. Lima tingkat faktor (Sangat baik sampai Sangat buruk) menggeser angka itu, total dibatasi −90% sampai +90%. Pendapatan riil = nominal dibagi tingkat harga (inflasi) atau dibagi faktor deflasi.</p>
      <div class="adm-row" style="margin-bottom:.8rem"><input data-flt="fA.q" placeholder="Cari nama atau ID…" value="${e(S.fA.q)}" style="max-width:260px">
      <select data-flt="fA.d" style="max-width:180px"><option value="">Semua divisi</option>${['alnitak', 'alnilam', 'mintaka'].map(d => `<option value="${d}"${S.fA.d === d ? ' selected' : ''}>${d.toUpperCase()}</option>`).join('')}</select></div>
      <div class="adm-scroll tall" data-lenis-prevent><table class="adm-table"><thead><tr><th>Negara</th>${IND.map(k => `<th>${e(INDN[k])}</th>`).join('')}<th>Catatan</th><th>Hasil</th><th></th></tr></thead><tbody id="tbl"></tbody></table></div>${moreBtn('eco')}</section>
      <section class="adm-panel"><h3>Hadiah Arcade Hub</h3><div id="gm"></div></section>
      <section class="adm-panel"><h3>IHSR dan Tael (bulanan)</h3><div id="mk"></div></section>
      <section class="adm-panel"><h3>Jual beli saham</h3><div id="sx"></div></section>
      <section class="adm-panel"><h3>Dana Pinjaman Federasi</h3><div id="ln"></div></section>
      <section class="adm-panel"><h3>Komentar Indeks Kepuasan (minggu ini)</h3><div id="satc"></div></section>`;
  }
  const FAC = ['Kinerja', 'Industri', 'Stabilitas', 'Ekspor', 'Kebijakan'];
  const COND_V = [['Sangat baik', 10], ['Baik', 5], ['Normal', 0], ['Buruk', -5], ['Sangat buruk', -10]];
  const SCEN = [['Stabil', [0, 0, 0, 0]], ['Menguat', [3, -1, 0, 0]], ['Melemah', [-3, 2, 0, 0]], ['Krisis', [-5, 4, 0, 0]]];
  const cell = (k, v, label, extra) => `<input data-k="${k}" value="${e(String(v))}" aria-label="${label}" ${extra || 'inputmode="decimal"'} style="width:100%;min-width:${k === 'name' ? 150 : 68}px">`;
  const delBtn = '<button type="button" class="adm-btn danger sm" data-act="mk-del">Hapus</button>';
  const coRow = c => `<tr data-co data-old="${e(c.name || '')}"><td>${cell('name', c.name || '', 'Nama perusahaan', 'maxlength="60"')}</td><td>${cell('w', c.w ?? 0, 'Bobot')}</td>
    <td><select data-cond aria-label="Isi cepat kondisi"><option value="">Manual</option>${COND_V.map(([n, v]) => `<option value="${v}">${n}</option>`).join('')}</select></td>
    ${FAC.map((n, i) => `<td>${cell('f' + i, c.f ? c.f[i] : 0, n)}</td>`).join('')}<td>${delBtn}</td></tr>`;
  const cuRow = c => `<tr data-cu data-old="${e(c.name || '')}"><td>${cell('name', c.name || '', 'Nama mata uang', 'maxlength="40"')}</td><td>${cell('K', c.K ?? 0.5, 'Koefisien')}</td>
    <td>${cell('start', c.start ?? '', 'Kurs awal', c.name ? 'readonly title="Kurs awal terkunci setelah diterbitkan"' : 'inputmode="decimal"')}</td><td>${c.fx ? num(c.fx) : 'baru'}</td><td>${delBtn}</td></tr>`;
  function weightSum() {
    const out = $('#mk-sum'); if (!out) return;
    const t = [...document.querySelectorAll('#mk-co [data-k=w]')].reduce((n, x) => n + (Number(x.value.replace(',', '.')) || 0), 0);
    out.textContent = 'Total bobot: ' + Math.round(t * 1000) / 1000 + ' dari 100';
    out.style.color = Math.abs(t - 100) > 0.001 ? '#ff8a8a' : '#6fe0a8';
  }
  async function drawMarket() {
    const rows = await Rfas.rpc('rfas_market', {}, 6000).catch(() => null), box = $('#mk'); if (!box) return;
    if (!rows) { box.innerHTML = '<p class="muted">Data pasar belum bisa dimuat.</p>'; return; }
    const l = rows.at(-1);
    const inp = (id, t, v, type) => `<label>${t}<input id="mk-${id}" type="${type || 'text'}" value="${e(String(v))}"></label>`;
    box.innerHTML = `<p class="hint">Data periode terakhir sudah terisi. Ubah angkanya saja, lalu Pratinjau.</p>
      <div class="adm-row">${inp('period', 'Periode', new Date().toISOString().slice(0, 7), 'month')}
        <label>Skenario cepat<select id="mk-scen"><option value="">Manual</option>${SCEN.map(([n], i) => `<option value="${i}">${n}</option>`).join('')}</select></label></div>
      <div class="adm-row">${inp('E', 'Poin stabilitas (%)', 0)}${inp('Q', 'Poin inflasi', 0)}${inp('aG', 'Koreksi Tael Emas', 0)}${inp('aS', 'Koreksi Tael Perak', 0)}</div>
      <h4>Saham perusahaan</h4>
      <div class="adm-scroll" data-lenis-prevent><table class="adm-table"><thead><tr><th>Nama</th><th>Bobot</th><th>Isi cepat</th>${FAC.map(n => `<th>${n}</th>`).join('')}<th></th></tr></thead><tbody id="mk-co">${(l ? l.companies : []).map(coRow).join('')}</tbody></table></div>
      <div class="adm-row"><button type="button" class="adm-btn ghost" data-act="mk-add-co">+ Tambah perusahaan</button><button type="button" class="adm-btn ghost" data-act="mk-even">Bagi rata bobot</button><span id="mk-sum" role="status"></span></div>
      <h4>Mata uang non-Tael</h4>
      <div class="adm-scroll" data-lenis-prevent><table class="adm-table"><thead><tr><th>Nama</th><th>Koefisien (0,15–1)</th><th>Kurs awal per 1 TE</th><th>Kurs terakhir</th><th></th></tr></thead><tbody id="mk-cu">${(l ? l.currencies : []).map(cuRow).join('')}</tbody></table></div>
      <div class="adm-row"><button type="button" class="adm-btn ghost" data-act="mk-add-cu">+ Tambah mata uang</button></div>
      ${inp('reason', 'Alasan / catatan', '')}<label><input type="checkbox" id="mk-override"> Setujui nilai di luar batas</label>
      <div class="adm-row"><button type="button" class="adm-btn ghost" data-act="mk-prev">Pratinjau</button><button type="button" class="adm-btn" data-act="mk-pub">Terbitkan</button></div><p id="mk-out" role="status"></p>`;
    box.oninput = weightSum;
    box.onchange = ev => {
      const t = ev.target;
      if (t.id === 'mk-scen' && t.value) ['E', 'Q', 'aG', 'aS'].forEach((k, i) => { $('#mk-' + k).value = SCEN[t.value][1][i]; });
      if (t.matches('[data-cond]') && t.value !== '') t.closest('tr').querySelectorAll('[data-k^=f]').forEach(x => { x.value = t.value; });
    };
    weightSum();
  }
  function sendMarket(b, publish) {
    const a = { publish, override: $('#mk-override').checked, renames: {}, coRenames: {} };
    ['period', 'E', 'Q', 'aG', 'aS', 'reason'].forEach(k => { a[k] = $('#mk-' + k).value; });
    const val = (tr, k) => tr.querySelector(`[data-k="${k}"]`).value.replace(/[|\n]/g, ' ').trim();
    const cos = [...document.querySelectorAll('#mk-co tr')], cus = [...document.querySelectorAll('#mk-cu tr')];
    if ([...cos, ...cus].some(tr => !val(tr, 'name'))) return toast('Nama perusahaan dan mata uang tidak boleh kosong.', 'err');
    for (const list of [cos, cus]) { const n = list.map(tr => val(tr, 'name')); if (new Set(n).size !== n.length) return toast('Ada nama yang sama.', 'err'); }
    cos.forEach(tr => { const n = val(tr, 'name'); if (tr.dataset.old && tr.dataset.old !== n) a.coRenames[n] = tr.dataset.old; });
    a.companies = cos.map(tr => ['name', 'w', 'f0', 'f1', 'f2', 'f3', 'f4'].map(k => val(tr, k)).join('|')).join('\n');
    a.currencies = cus.map(tr => { const n = val(tr, 'name'); if (tr.dataset.old && tr.dataset.old !== n) a.renames[n] = tr.dataset.old; let s = val(tr, 'start'); if (!tr.dataset.old) s = String(parseAmount(s)); return [n, val(tr, 'K'), s].join('|'); }).join('\n');
    busy(b, async () => {
      const d = await api('rfas_market_save', a);
      $('#mk-out').textContent = `${publish ? 'Diterbitkan' : 'Pratinjau'}: IHSR periode ini (di luar efek transaksi susulan) ${d.index} (${d.change.toFixed(2)}%), Tael ${d.tael.total.toFixed(2)}%${d.review ? ' — ada nilai di luar batas, perlu persetujuan' : ''}`;
      if (publish) { const msg = $('#mk-out').textContent; await drawMarket(); drawStock(); $('#mk-out').textContent = msg; }
    });
  }
  const GNAME = { quiz: ['Kuis Requorion', 'Jawaban benar minimal (dari 10)'], patrol: ['Patroli Perbatasan', 'Skor minimal'], orbit: ['Pertahanan Orbit', 'Gelombang minimal'], vahala: ['Pertempuran Vahalaningrad', 'Menang (biarkan 1)'] };
  async function drawGames() {
    const list = await Rfas.rpc('rfas_game_config', {}, 6000).catch(() => null), box = $('#gm'); if (!box) return;
    if (!list) { box.innerHTML = '<p class="muted">Pengaturan hadiah belum bisa dimuat.</p>'; return; }
    box.innerHTML = `<p class="hint">Hadiah masuk kas negara secara otomatis. Negara harus sudah punya kas awal. Isi hadiah 0 untuk mematikan.</p>
      <div class="adm-scroll" data-lenis-prevent><table class="adm-table"><thead><tr><th>Game</th><th>Syarat</th><th>Hadiah (TE)</th><th>Maks. per negara per tahun RP</th><th></th></tr></thead><tbody>${list.filter(c => GNAME[c.game]).map(c => `<tr data-game="${e(c.game)}"><td><b>${GNAME[c.game][0]}</b></td><td><small>${GNAME[c.game][1]}</small>${cell('target', c.target, 'Syarat')}</td><td>${cell('reward', c.reward, 'Hadiah')}</td><td>${cell('max_year', c.max_year, 'Batas')}</td><td><button type="button" class="adm-btn sm" data-act="gm-save">Simpan</button></td></tr>`).join('')}</tbody></table></div>`;
  }
  async function drawStock() {
    const s = await Rfas.rpc('rfas_stock_state', {}, 6000).catch(() => null), box = $('#sx'); if (!box) return;
    if (!s) { box.innerHTML = '<p class="muted">Data saham belum bisa dimuat.</p>'; return; }
    if (!s.stocks.length) { box.innerHTML = '<p class="muted">Terbitkan data IHSR dulu agar ada perusahaan.</p>'; return; }
    const opt = (v, t) => `<option value="${e(v)}">${e(t)}</option>`;
    box.innerHTML = `<p class="hint">Harga minimal 20 TE. Tiap negara maksimal 1.000 lembar per perusahaan. Biaya 1%. Tiap 100 lembar menggeser harga 1% dan ikut menggerakkan IHSR sesuai bobot.</p>
      <div class="adm-scroll" data-lenis-prevent><table class="adm-table"><thead><tr><th>Perusahaan</th><th>Harga per lembar (TE)</th><th></th><th>Dividen per tahun (%, maks 20)</th><th></th></tr></thead><tbody>${s.stocks.map(x => `<tr data-sn="${e(x.name)}"><td><b>${e(x.name)}</b></td><td>${cell('price', x.price, 'Harga')}</td><td><button type="button" class="adm-btn ghost sm" data-act="sx-price">Simpan harga</button></td><td>${cell('rate', x.dividend, 'Dividen')}</td><td><button type="button" class="adm-btn ghost sm" data-act="sx-div">Simpan dividen</button></td></tr>`).join('')}</tbody></table></div>
      <h4>Transaksi</h4><div class="adm-row">
        <label>Negara<select id="sx-country">${S.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map(c => opt(c.id, c.name)).join('')}</select></label>
        <label>Perusahaan<select id="sx-company">${s.stocks.map(x => opt(x.name, x.name)).join('')}</select></label>
        <label>Jenis<select id="sx-side">${opt('buy', 'Beli')}${opt('sell', 'Jual')}</select></label>
        <label>Lembar (1–1000)<input id="sx-qty" inputmode="numeric"></label></div>
      <div class="adm-row"><button type="button" class="adm-btn ghost" data-act="sx-prev">Pratinjau</button><button type="button" class="adm-btn" data-act="sx-go">Proses</button></div><p id="sx-out" role="status"></p>
      <h4>Pemegang saham</h4><div class="adm-scroll" data-lenis-prevent><table class="adm-table"><thead><tr><th>Negara</th><th>Perusahaan</th><th>Lembar</th></tr></thead><tbody>${s.holdings.map(h => `<tr><td>${e(h.country)}</td><td>${e(h.company)}</td><td>${num(h.qty)}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">Belum ada.</td></tr>'}</tbody></table></div>`;
  }
  function sendTrade(b, publish) {
    const a = { publish, country: $('#sx-country').value, company: $('#sx-company').value, side: $('#sx-side').value, qty: parseAmount($('#sx-qty').value) };
    if (!Number.isInteger(a.qty) || a.qty < 1 || a.qty > 1000) return toast('Jumlah lembar harus 1–1000.', 'err');
    busy(b, async () => {
      const d = await api('rfas_stock_trade', a);
      const msg = `${publish ? 'Selesai' : 'Pratinjau'}: ${d.side === 'buy' ? 'beli' : 'jual'} ${num(d.qty)} lembar @ ${num(d.exec)}, ${d.side === 'buy' ? 'bayar' : 'terima'} ${num(d.total)} TE. Harga jadi ${num(d.price)}, saldo kas ${num(d.balance)}.`;
      if (publish) { await loadAll(); drawTreasury(); await drawStock(); }
      $('#sx-out').textContent = msg;
    });
  }
  function drawLoan() {
    const box = $('#ln'); if (!box) return;
    const inp = (id, t) => `<label>${t}<input id="ln-${id}" type="number" min="0"></label>`;
    box.innerHTML = `<div class="adm-row"><label>ID negara<input id="ln-country" placeholder="RQ-XXX-0000"></label>${inp('principal', 'Jumlah (TE)')}${inp('tenor', 'Tenor (tahun RP)')}</div>
      <p class="muted">Skor 0–100</p><div class="adm-row">${inp('income', 'Pendapatan')}${inp('stability', 'Stabilitas')}${inp('history', 'Riwayat bayar')}${inp('industry', 'Industri')}${inp('fiscal', 'Fiskal')}</div>
      <label>Alasan<input id="ln-reason"></label><div class="adm-row"><button type="button" class="adm-btn ghost" data-act="ln-prev">Pratinjau</button><button type="button" class="adm-btn" data-act="ln-pub">Cairkan</button></div><p id="ln-out" role="status"></p>`;
  }
  function sendLoan(b, publish) {
    const a = { publish };
    ['country', 'principal', 'tenor', 'income', 'stability', 'history', 'industry', 'fiscal', 'reason'].forEach(k => { a[k] = $('#ln-' + k).value; });
    busy(b, async () => {
      const d = await api('rfas_loan_save', a);
      $('#ln-out').textContent = `${publish ? 'Dicairkan' : 'Pratinjau'}: skor ${d.score.toFixed(1)} (${d.rating}), bunga ${d.rate}%, cicilan ${d.annual}/tahun, total ${d.total}, batas ${d.max}${d.allowed ? '' : ' — melebihi batas'}`;
    });
  }
  async function drawSatNotes() {
    const r = await Rfas.rpc('rfas_sat_status', {}, 5000).catch(() => null), box = $('#satc'); if (!box) return;
    const list = (r && r.comments) || [];
    box.innerHTML = !r ? '<p class="muted">Komentar belum bisa dimuat.</p>' : !list.length ? '<p class="muted">Belum ada komentar minggu ini.</p>' :
      `<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th><th>Suara</th><th>Komentar</th><th></th></tr></thead><tbody id="stbl">${list.map(c => `<tr><td>${e(c.country)}</td><td>${c.satisfied ? 'Puas' : 'Tidak puas'}</td><td>${e(c.text)}</td><td><button type="button" class="adm-btn ghost sm" data-act="sc-del" data-id="${e(c.id)}" data-week="${c.week}">Hapus</button></td></tr>`).join('')}</tbody></table></div>${moreBtn('sat')}`;
    clip('sat', $('#stbl'));
  }
  function drawAssess() {
    const tb = $('#tbl'); if (!tb) return;
    const f = S.fA, rows = S.states.filter(s => (!f.q || s.name.toLowerCase().includes(f.q) || s.id.toLowerCase().includes(f.q)) && (!f.d || s.div === f.d)).map(s => {
      const a = (S.eco.assessments || {})[s.id] || {}, c = Econ.calc(S.eco, a);
      return `<tr data-id="${e(s.id)}"><td><b>${e(s.name)}</b><br><small class="muted mono">${e(s.id)} · ${e(s.div)}</small></td>
        ${IND.map(k => `<td><select data-k="${k}">${Econ.LEVELS.map(v => `<option value="${v}"${(a[k] || 'normal') === v ? ' selected' : ''}>${COND[v]}</option>`).join('')}</select></td>`).join('')}
        <td><input data-k="note" maxlength="500" value="${e(a.note || '')}" placeholder="Catatan" style="min-width:150px"></td>
        <td class="prev" data-prev>${e(prev(c))}</td><td><button class="adm-btn sm" data-act="as-save">Simpan</button></td></tr>`;
    }).join('');
    tb.innerHTML = rows || '<tr><td colspan="10" class="muted">Tidak ada negara yang cocok.</td></tr>';
    clip('eco', tb);
  }
  function warnInfl() { const w = $('#i-warn'); if (!w) return; w.hidden = !(S.inflMode === 'inflation' && Number($('#i-rate').value) >= 75); }
  const rowAssess = tr => { const o = {}; tr.querySelectorAll('select[data-k]').forEach(s => { o[s.dataset.k] = s.value; }); return o; };

  /* ---------- 2. berita ---------- */
  const catLabel = k => S.ncats[k] || k;
  function newsView() {
    const sn = S.states.slice().sort((a, b) => a.name.localeCompare(b.name));
    const L = (suf, ph) => `<label>Judul<input data-f="title_${suf}" maxlength="300"></label><label>Subjudul (opsional)<input data-f="sub_${suf}" maxlength="400"></label><label>Isi berita<textarea data-f="body_${suf}" maxlength="40000" placeholder="${e(ph)}"></textarea></label>`;
    return `<section class="adm-panel"><h3>Input berita</h3><form id="nf" class="adm-form">
      <div class="adm-grid"><label>Kategori<select data-f="cat" id="n-cat"><optgroup label="Berita">${Object.keys(S.ncats).map(k => `<option value="${k}"${k === 'economy' ? ' selected' : ''}>${e(catLabel(k))}</option>`).join('')}</optgroup><optgroup label="Arsip Kekaisaran (tidak tampil di berita)">${Object.entries(ACAT).map(([k, l]) => `<option value="${k}">${e(l)}</option>`).join('')}</optgroup></select></label>
      <label id="n-num" hidden>Nomor dokumen (opsional)<input data-f="num" maxlength="40"></label>
      <label>Negara terkait<select data-f="country"><option value="">(Federasi / umum)</option>${sn.map(s => `<option value="${e(s.name)}">${e(s.name)}</option>`).join('')}</select></label>
      <label>Tanggal tampil<input data-f="date_label" maxlength="40" value="${e(todayWIB())}"></label>
      <label>Penulis<input data-f="author" maxlength="120" value="${e(S.me.name || '')}"></label></div>
      <label class="adm-row" style="text-transform:none;letter-spacing:0;font-family:inherit;font-size:.92rem;color:var(--silver)"><input type="checkbox" data-f="featured" style="width:auto"> Hotline — tampil di pita berita kilat di beranda</label>
      <p class="hint" id="n-arch-hint" hidden>Kategori ini masuk ke <b>Arsip Kekaisaran</b> (bagian setelah Arcade Hub) dan tidak tampil di halaman berita.</p>
      <div class="adm-tabs"><button type="button" data-act="ed-lang" data-v="id" class="on">Bahasa Indonesia</button><button type="button" data-act="ed-lang" data-v="en">English (opsional)</button></div>
      <div id="ed-id" class="adm-form">${L('id', 'Tulis isi berita. *teks tebal*  `kode`  — baris baru dipertahankan.')}</div>
      <div id="ed-en" class="adm-form" hidden>${L('en', 'Optional. If empty, English readers see the Indonesian text.')}</div>
      <div class="adm-row"><button class="adm-btn" type="submit">Terbitkan sekarang</button><span class="hint">Berita langsung tampil di Newsroom dan halaman negara terkait.</span></div></form></section>
      <section class="adm-panel"><h3>Kode anggota penulis</h3><p class="hint">Anggota menulis di <b>pages/tulis.html</b>. Mereka hanya bisa menambah dan membaca berita.</p><div class="adm-row"><label>Nama anggota<input id="mb-name" maxlength="60"></label><button type="button" class="adm-btn" data-act="mb-add">Buat kode</button></div><p id="mb-code" role="status"></p><div id="mb-list"></div></section>
      <section class="adm-panel"><h3>Berita dari dashboard</h3>
      <div class="adm-row" style="margin-bottom:.8rem"><input data-flt="fN.q" placeholder="Cari judul / negara…" value="${e(S.fN.q)}" style="max-width:260px">
      <select data-flt="fN.c" style="max-width:220px"><option value="">Semua kategori</option>${Object.keys(S.ncats).map(k => `<option value="${k}"${S.fN.c === k ? ' selected' : ''}>${e(catLabel(k))}</option>`).join('')}</select></div>
      <div id="nlist"></div></section>
      <section class="adm-panel"><h3>Arsip Kekaisaran dari dashboard</h3><div id="alist"></div></section>
      <section class="adm-panel"><h3>Berita lama (sebelum dashboard ada)</h3><p class="hint" style="margin-bottom:.8rem">Berita dan Hotline lama dari data situs. “Hapus” menyembunyikan berita dari situs (bisa dipulihkan); “Lepas Hotline” hanya mencabut statusnya dari pita berita kilat.</p><div id="slist"></div></section>
      <section class="adm-panel"><h3>Komentar terbaru</h3><p class="hint" style="margin-bottom:.8rem">Maksimal 100 karakter per komentar, 10 komentar per negara per hari. Hapus komentar yang tidak pantas.</p><div id="clist"></div></section>`;
  }
  const ovOf = key => S.overrides.find(o => o.key === key) || {};
  function syncNewsCat() {
    const c = $('#n-cat'); if (!c) return;
    const arch = !!ACAT[c.value], up = n => { const el = document.querySelector(`[data-f=${n}]`); return el && el.closest('label'); };
    $('#n-num').hidden = !arch; $('#n-arch-hint').hidden = !arch;
    ['country', 'author', 'featured'].forEach(n => { const l = up(n); if (l) l.hidden = arch; });
    const b = document.querySelector('#nf button[type=submit]'); if (b) b.textContent = arch ? 'Simpan ke Arsip Kekaisaran' : 'Terbitkan sekarang';
  }
  function drawExtraNews() {
    const al = $('#alist'), sl = $('#slist'), cl = $('#clist'); if (!al) return;
    al.innerHTML = `<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Judul</th><th>Jenis</th><th>Nomor</th><th>Tanggal</th><th></th></tr></thead><tbody>${S.archive.slice().reverse().map(a => `<tr data-aid="${e(a.id)}"><td><b>${e(a.title_id)}</b></td><td>${e(ACAT[a.cat] || a.cat)}</td><td>${e(a.num || '—')}</td><td>${e(a.date_label)}</td><td><button class="adm-btn danger sm" data-act="ar-del">Hapus</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Belum ada dokumen arsip dari dashboard.</td></tr>'}</tbody></table></div>`;
    sl.innerHTML = `<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Judul</th><th>Tanggal</th><th>Status</th><th></th></tr></thead><tbody>${S.staticNews.map(n => {
      const o = ovOf(n.key), st = o.hidden ? '<span class="pill draft">Disembunyikan</span>' : (n.hot && !o.unhot ? '<span class="pill star">Hotline</span>' : (o.unhot ? '<span class="pill">Hotline dilepas</span>' : '<span class="muted">—</span>'));
      const bt = o.hidden ? '<button class="adm-btn ghost sm" data-act="sn-restore">Pulihkan</button>'
        : `${n.hot && !o.unhot ? '<button class="adm-btn ghost sm" data-act="sn-unhot">Lepas Hotline</button>' : ''}${o.unhot ? '<button class="adm-btn ghost sm" data-act="sn-restore">Pulihkan Hotline</button>' : ''}<button class="adm-btn danger sm" data-act="sn-hide">Hapus</button>`;
      return `<tr data-sk="${e(n.key)}"><td><b>${e(n.title)}</b></td><td>${e(n.date)}</td><td>${st}</td><td class="adm-row" style="gap:.3rem">${bt}</td></tr>`;
    }).join('')}</tbody></table></div>`;
    cl.innerHTML = `<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Waktu</th><th>Negara</th><th>Komentar</th><th>Berita</th><th></th></tr></thead><tbody>${S.comments.map(c => `<tr data-cid2="${c.id}"><td>${e(new Date(c.at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</td><td>${e(c.country)}</td><td>${e(c.text)}</td><td>${e(c.news_title)}</td><td><button class="adm-btn danger sm" data-act="cm-del">Hapus</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Belum ada komentar.</td></tr>'}</tbody></table></div>`;
  }
  async function drawMembers() {
    const list = await api('rfas_member_code_list', {}).catch(() => null), box = $('#mb-list'); if (!box) return;
    if (!list) { box.innerHTML = '<p class="muted">Daftar kode belum bisa dimuat.</p>'; return; }
    box.innerHTML = `<div class="adm-scroll" data-lenis-prevent><table class="adm-table"><thead><tr><th>Anggota</th><th></th></tr></thead><tbody>${list.map(m => `<tr data-mb="${e(m.id)}"><td>${e(m.name)}</td><td><button type="button" class="adm-btn danger sm" data-act="mb-del">Cabut</button></td></tr>`).join('') || '<tr><td colspan="2" class="muted">Belum ada kode.</td></tr>'}</tbody></table></div>`;
  }
  function drawNewsList() {
    if ($('#mb-list') && !$('#mb-list').firstChild) drawMembers();
    drawExtraNews(); syncNewsCat();
    const host = $('#nlist'); if (!host) return;
    const f = S.fN, q = f.q;
    const rows = S.news.slice().reverse().filter(n => (!f.c || n.cat === f.c) && (!q || (n.title_id + ' ' + n.country).toLowerCase().includes(q)));
    host.innerHTML = `<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Judul</th><th>Kategori</th><th>Negara</th><th>Tanggal</th><th>Hotline</th><th></th></tr></thead><tbody>
      ${rows.map(n => `<tr data-nid="${e(n.id)}"><td><b>${e(n.title_id || '(tanpa judul)')}</b></td><td>${e(catLabel(n.cat))}</td><td>${e(n.country || '—')}</td><td>${e(n.date_label)}</td>
        <td>${n.featured ? '<span class="pill star">Hotline</span>' : '<span class="muted">—</span>'}</td>
        <td class="adm-row" style="gap:.3rem"><button class="adm-btn ghost sm" data-act="news-hot">${n.featured ? 'Lepas Hotline' : 'Jadikan Hotline'}</button><button class="adm-btn danger sm" data-act="news-del">Hapus</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada berita dari dashboard.</td></tr>'}
      </tbody></table></div>`;
  }

  /* ---------- 3. country: tambah, renew, hapus, pulihkan ---------- */
  const DIVNAME = { 1: 'ALNITAK', 2: 'ALNILAM', 3: 'MINTAKA' };
  const curPop = c => c.pop + (S.reg.perYear || 0) * Math.max(0, S.reg.year - (S.reg.baseYear || 0));
  function countryView() {
    return `<section class="adm-panel"><h3 id="c-title">Tambah negara</h3><form id="cf" class="adm-form" autocomplete="off">
      <div class="adm-grid">
        <label>Nama negara<input id="c-name" maxlength="120" required></label>
        <label>Nama pemimpin<input id="c-leader" maxlength="120" required></label>
        <label>Populasi (angka saat ini)<input id="c-pop" inputmode="numeric" required></label>
        <label>Ras<input id="c-race" maxlength="60" required></label>
        <label>Kode negara (3 huruf)<input id="c-code" maxlength="3" pattern="[A-Za-z0-9]{3}" required autocapitalize="characters" spellcheck="false"></label>
        <label>Divisi<select id="c-div"><option value="1">Alnitak (angka depan 1)</option><option value="2">Alnilam (angka depan 2)</option><option value="3">Mintaka (angka depan 3)</option></select></label></div>
      <p class="hint" id="c-prev"></p>
      <p class="hint" id="c-hint">ID dibuat otomatis: RQ-KODE-[divisi][nomor urut]. Kode 3 karakter harus unik; kode dan nomor urut tidak pernah dipakai ulang, termasuk milik negara yang dihapus. Populasi diisi dengan angka yang tampil sekarang.</p>
      <div class="adm-row"><button class="adm-btn" type="submit" id="c-btn">Tambah negara</button><button type="button" class="adm-btn ghost" data-act="c-cancel" id="c-cancel" hidden>Batal</button></div></form></section>
      <section class="adm-panel"><h3>Daftar negara</h3><p class="hint" id="c-count" style="margin-bottom:.8rem"></p>
      <div class="adm-row" style="margin-bottom:.8rem"><input data-flt="fC.q" placeholder="Cari nama atau ID…" value="${e(S.fC.q)}" style="max-width:260px">
      <select data-flt="fC.d" style="max-width:170px"><option value="">Semua divisi</option>${['alnitak', 'alnilam', 'mintaka'].map(d => `<option value="${d}"${S.fC.d === d ? ' selected' : ''}>${d.toUpperCase()}</option>`).join('')}</select>
      <select data-flt="fC.s" style="max-width:170px"><option value="active"${S.fC.s === 'active' ? ' selected' : ''}>Aktif</option><option value="removed"${S.fC.s === 'removed' ? ' selected' : ''}>Dihapus</option><option value=""${S.fC.s === '' ? ' selected' : ''}>Semua</option></select></div>
      <div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th><th>Divisi</th><th>Pemimpin</th><th>Populasi</th><th>Ras</th><th>Status</th><th></th></tr></thead><tbody id="ctbl"></tbody></table></div>${moreBtn('country')}</section>`;
  }
  function drawCountryList() {
    const tb = $('#ctbl'); if (!tb) return;
    const all = S.reg.countries, f = S.fC;
    const rows = all.filter(c => (!f.s || c.status === f.s) && (!f.d || c.div === f.d) && (!f.q || c.name.toLowerCase().includes(f.q) || c.id.toLowerCase().includes(f.q)));
    $('#c-count').textContent = `${all.filter(c => c.status === 'active').length} negara aktif · ${all.filter(c => c.status === 'removed').length} dihapus`;
    tb.innerHTML = rows.map(c => `<tr data-cid="${e(c.id)}"><td><b>${e(c.name)}</b><br><small class="muted mono">${e(c.id)}</small></td><td>${e(c.div.toUpperCase())}</td><td>${e(c.leader)}</td><td>${num(curPop(c))}</td><td>${e(c.race)}</td>
      <td>${c.status === 'active' ? '<span class="pill pub">Aktif</span>' : '<span class="pill draft">Dihapus</span>'}${c.fromBase ? '' : ' <span class="pill star">Baru</span>'}</td>
      <td class="adm-row" style="gap:.3rem">${c.status === 'active' ? '<button class="adm-btn ghost sm" data-act="c-edit">Renew</button><button class="adm-btn danger sm" data-act="c-remove">Hapus</button>' : '<button class="adm-btn ghost sm" data-act="c-restore">Pulihkan</button>'}</td></tr>`).join('')
      || '<tr><td colspan="7" class="muted">Tidak ada negara yang cocok.</td></tr>';
    clip('country', tb);
  }
  function previewId() {
    const p = $('#c-prev'); if (!p) return;
    if (S.cedit) { p.textContent = 'ID: ' + S.cedit + ' (tidak berubah).'; return; }
    const dv = Number($('#c-div').value), div = ['', 'alnitak', 'alnilam', 'mintaka'][dv], code = ($('#c-code').value || 'XXX').toUpperCase().padEnd(3, 'X');
    const seq = Math.max(0, ...S.reg.countries.filter(c => c.div === div).map(c => parseInt(c.id.slice(-3), 10) || 0)) + 1;
    p.textContent = 'ID yang akan dibuat: RQ-' + code + '-' + dv + String(seq).padStart(3, '0') + ' (divisi ' + DIVNAME[dv] + ').';
  }
  function fillCountryForm() {
    const c = S.cedit && S.reg.countries.find(x => x.id === S.cedit);
    if (!$('#cf')) return;
    $('#c-title').textContent = c ? 'Renew negara: ' + c.name : 'Tambah negara';
    $('#c-btn').textContent = c ? 'Simpan perubahan' : 'Tambah negara';
    $('#c-cancel').hidden = !c; $('#c-code').disabled = $('#c-div').disabled = !!c;
    if (c) { $('#c-name').value = c.name; $('#c-leader').value = c.leader; $('#c-pop').value = String(curPop(c)); $('#c-race').value = c.race; $('#c-code').value = c.id.slice(3, 6); $('#c-div').value = c.id.slice(-4, -3); }
    previewId();
  }

  /* ---------- 4. foto: Footage dan Wall of Fame ---------- */
  const MAIN_MAX = 1600000, THUMB_MAX = 240000, KB = n => (n < 1024 * 1024 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  const prettyName = f => f.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().replace(/(^|\s)(\p{L})/gu, (m, a, c) => a + c.toUpperCase());
  const loadBitmap = async file => {
    if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(file); } catch (x) { /* coba cara lain */ } }
    return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(), done = () => { clearTimeout(tm); URL.revokeObjectURL(u); }, tm = setTimeout(() => { done(); rej(new Error('decode')); }, 20000); im.onload = () => { done(); res(im); }; im.onerror = () => { done(); rej(new Error('decode')); }; im.src = u; });
  };
  const encode = (canvas, type, q) => new Promise(res => canvas.toBlob(res, type, q));
  async function render2(bm, maxSide, limit, first) {
    let w = bm.width || bm.naturalWidth, h = bm.height || bm.naturalHeight, k = Math.min(1, maxSide / Math.max(w, h));
    let useWebp = null;
    for (let round = 0; round < 5; round++) {
      const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k)), c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const g = c.getContext('2d'); if (!g) return null;
      if (useWebp === null) {
        g.drawImage(bm, 0, 0, cw, ch);
        const probe = await encode(c, 'image/webp', first);
        useWebp = !!(probe && probe.type === 'image/webp');
        if (useWebp && probe.size <= limit) return { blob: probe, w: cw, h: ch };
        if (!useWebp) { g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(bm, 0, 0, cw, ch); }
      } else {
        if (!useWebp) { g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); }
        g.drawImage(bm, 0, 0, cw, ch);
      }
      for (const q of [first, first - .08, first - .16, first - .26, first - .36]) {
        const b = await encode(c, useWebp ? 'image/webp' : 'image/jpeg', q);
        if (b && b.size <= limit) return { blob: b, w: cw, h: ch };
      }
      k *= .8;
    }
    return null;
  }
  async function prepareImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('INVALID_IMAGE');
    let bm = null; try { bm = await loadBitmap(file); } catch (x) { bm = null; }
    if (!bm) { if (file.size <= MAIN_MAX) return { main: file, thumb: file.size <= THUMB_MAX ? file : null, w: 0, h: 0 }; throw new Error('FILE_TOO_LARGE'); }
    const w = bm.width || bm.naturalWidth, h = bm.height || bm.naturalHeight;
    let main = null, mw = w, mh = h;
    if (file.size <= 1000000 && Math.max(w, h) <= 2200) main = file;
    else { const r = await render2(bm, 2000, MAIN_MAX, .88); if (!r) throw new Error('FILE_TOO_LARGE'); main = r.blob; mw = r.w; mh = r.h; }
    const t = await render2(bm, 520, THUMB_MAX, .8);
    if (bm.close) bm.close();
    return { main, thumb: t ? t.blob : null, w: mw, h: mh };
  }
  function photoView() {
    const cn = S.states.slice().sort((a, b) => a.name.localeCompare(b.name));
    return `<section class="adm-panel"><h3>Unggah foto</h3><div class="adm-form">
      <div class="adm-grid"><label>Kategori<select id="m-kind"><option value="footage">Footage (karusel di beranda)</option><option value="wof">Wall of Fame (poster)</option></select></label>
      <label id="m-wt-w" hidden>Jenis poster<select id="m-wtype"><option value="federation">Poster Federasi</option><option value="member">Poster Negara Anggota</option></select></label>
      <label id="m-cn-w" hidden>Negara<select id="m-country">${cn.map(s => `<option value="${e(s.id)}">${e(s.name)}</option>`).join('')}</select></label>
      <label>Tahun (opsional)<input id="m-year" maxlength="10"></label></div>
      <label>Keterangan (opsional, untuk semua foto di unggahan ini)<input id="m-cap" maxlength="500"></label>
      <div class="dz" id="dz"><span>Tarik foto ke sini, atau</span> <button type="button" class="adm-btn ghost sm" data-act="m-pick">pilih foto</button><input id="m-file" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden></div>
      <div id="m-queue"></div>
      <div class="adm-row"><button class="adm-btn" data-act="m-upload" id="m-up" disabled>Unggah semua</button><span class="hint">JPG, PNG, atau WebP. Foto dikecilkan otomatis (maks. 2000 px) supaya ringan; foto langsung tampil di situs setelah terunggah.</span></div></div></section>
      <div id="m-editbox"></div>
      <section class="adm-panel"><h3>Pustaka foto</h3><div class="adm-row" style="margin-bottom:.8rem"><div class="chips">${[['', 'Semua'], ['footage', 'Footage'], ['wof', 'Wall of Fame']].map(([k, l]) => `<button type="button" data-act="m-filter" data-k="${k}" class="${S.fM === k ? 'on' : ''}">${l}</button>`).join('')}</div><span class="hint" id="m-count"></span></div><div id="m-grid" class="mgrid"></div></section>`;
  }
  function syncKind() {
    const k = $('#m-kind'); if (!k) return;
    const wof = k.value === 'wof', mem = wof && $('#m-wtype').value === 'member';
    $('#m-wt-w').hidden = !wof; $('#m-cn-w').hidden = !mem;
  }
  function drawQueue() {
    const q = $('#m-queue'); if (!q) return;
    q.innerHTML = S.queue.map((x, i) => `<div class="mq" data-q="${i}"><img src="${e(x.url)}" alt=""><input data-qt maxlength="200" value="${e(x.title)}" placeholder="Judul foto"><span class="mq-s ${x.state}">${e(x.msg)}</span><button type="button" class="adm-btn ghost sm" data-act="m-unq"${x.state === 'jalan' ? ' disabled' : ''}>Buang</button></div>`).join('');
    $('#m-up').disabled = !S.queue.some(x => x.state === 'siap');
  }
  async function addFiles(files) {
    for (const f of files) {
      const it = { file: f, url: URL.createObjectURL(f), title: prettyName(f.name), state: 'siap', msg: 'Menyiapkan…', prep: null };
      S.queue.push(it); it.state = 'proses'; drawQueue();
      try { it.prep = await prepareImage(f); it.state = 'siap'; it.msg = 'Siap · ' + KB(it.prep.main.size); }
      catch (err) { it.state = 'gagal'; it.msg = ERR[err.message] || 'Foto tidak bisa diproses.'; }
      drawQueue();
    }
  }
  async function uploadOne(it, meta) {
    const fd = new FormData();
    fd.append('file', it.prep.main, 'foto'); if (it.prep.thumb) fd.append('thumb', it.prep.thumb, 'thumb');
    fd.append('meta', JSON.stringify(Object.assign({}, meta, { title_id: it.title.trim(), w: it.prep.w, h: it.prep.h })));
    const r = await fetch('/api/media', { method: 'POST', headers: { 'x-rfas-token': S.token }, body: fd });
    let j = null; try { j = await r.json(); } catch (x) { /* bukan JSON */ }
    if (!r.ok) { const er = new Error((j && j.message) || 'HTTP ' + r.status); if (er.message === 'SESSION_INVALID') await signOut('Sesi berakhir. Silakan masukkan ID Admin kembali.'); throw er; }
    return j;
  }
  function drawLibrary() {
    const g = $('#m-grid'); if (!g) return;
    const rows = S.media.slice().reverse().filter(m => !S.fM || m.kind === S.fM), name = id => (S.reg.countries.find(c => c.id === id) || {}).name || id;
    $('#m-count').textContent = `${S.media.filter(m => m.kind === 'footage').length} footage · ${S.media.filter(m => m.kind === 'wof').length} wall of fame`;
    g.innerHTML = rows.map(m => `<figure class="mc" data-mid="${e(m.id)}"><img src="/media/${e(m.id)}?t=1" alt="${e(m.title_id)}" loading="lazy">
      <figcaption><b>${e(m.title_id || '(tanpa judul)')}</b><small>${m.kind === 'footage' ? 'Footage' : 'Wall of Fame · ' + (m.wtype === 'federation' ? 'Federasi' : e(name(m.country)))}${m.year ? ' · ' + e(m.year) : ''} · ${KB(m.bytes)}</small>
      <span class="adm-row" style="gap:.3rem;margin-top:.4rem"><button class="adm-btn ghost sm" data-act="m-edit">Ubah</button><button class="adm-btn danger sm" data-act="m-del">Hapus</button></span></figcaption></figure>`).join('') || '<p class="muted">Belum ada foto dari dashboard.</p>';
  }
  function drawEditBox() {
    const box = $('#m-editbox'); if (!box) return;
    const m = S.medit && S.media.find(x => x.id === S.medit);
    if (!m) { box.innerHTML = ''; return; }
    const cn = S.states.slice().sort((a, b) => a.name.localeCompare(b.name));
    box.innerHTML = `<section class="adm-panel"><h3>Ubah foto</h3><form id="mf" class="adm-form"><div class="adm-row"><img src="/media/${e(m.id)}?t=1" alt="" style="height:90px"></div>
      <div class="adm-grid"><label>Kategori<select id="e-kind"><option value="footage"${m.kind === 'footage' ? ' selected' : ''}>Footage</option><option value="wof"${m.kind === 'wof' ? ' selected' : ''}>Wall of Fame</option></select></label>
      <label>Jenis poster<select id="e-wtype"><option value="federation"${m.wtype !== 'member' ? ' selected' : ''}>Poster Federasi</option><option value="member"${m.wtype === 'member' ? ' selected' : ''}>Poster Negara Anggota</option></select></label>
      <label>Negara<select id="e-country">${cn.map(s => `<option value="${e(s.id)}"${m.country === s.id ? ' selected' : ''}>${e(s.name)}</option>`).join('')}</select></label>
      <label>Tahun<input id="e-year" maxlength="10" value="${e(m.year)}"></label>
      <label>Judul (ID)<input id="e-tid" maxlength="200" value="${e(m.title_id)}"></label><label>Title (EN)<input id="e-ten" maxlength="200" value="${e(m.title_en)}"></label>
      <label>Keterangan (ID)<input id="e-cid" maxlength="500" value="${e(m.caption_id)}"></label><label>Caption (EN)<input id="e-cen" maxlength="500" value="${e(m.caption_en)}"></label></div>
      <div class="adm-row"><button class="adm-btn" type="submit">Simpan</button><button type="button" class="adm-btn ghost" data-act="m-ecancel">Batal</button></div></form></section>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- aksi ---------- */
  async function busy(btn, fn) {
    if (btn) btn.disabled = true;
    try { await fn(); } catch (err) { if (!/SESSION_INVALID/.test(err.message)) fail(err); } finally { if (btn) btn.disabled = false; }
  }
  const actions = {
    logout: () => signOut(),
    more: b => {
      const k = b.dataset.k, tb = $({ kas: '#ttbl', sat: '#stbl', eco: '#tbl', country: '#ctbl' }[k]);
      S.more[k] = !S.more[k]; clip(k, tb);
      if (!S.more[k]) { const box = tb.closest('.adm-scroll'); box.scrollTop = 0; box.closest('section').scrollIntoView({ block: 'start' }); }
    },
    'h-del': b => { if (!confirm('Hapus riwayat ini? Tidak bisa dibatalkan.')) return; busy(b, async () => { await api('rfas_inflation_delete', { p_id: Number(b.dataset.id) }); await loadAll(); drawView(); toast('Riwayat dihapus.'); }); },
    'infl-on': b => { S.inflMode = b.dataset.v; document.querySelectorAll('[data-act="infl-on"]').forEach(x => x.classList.toggle('on', x.dataset.v === S.inflMode)); warnInfl(); },
    't-log': b => busy(b, async () => {
      const id = b.closest('tr').dataset.tid, rows = await api('rfas_treasury_log', { p_country: id }), nm = (S.reg.countries.find(c => c.id === id) || {}).name || id;
      $('#tlog').innerHTML = `<h4>Riwayat kas: ${e(nm)}</h4><ul class="log">${rows.map(r => `<li><time>${e(new Date(r.at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }))} WIB</time><span><b>${{ init: 'Kas awal', income: r.year == null ? 'Pemasukan' : 'Pendapatan tahunan', spend: 'Pengurangan' }[r.kind]}</b> ${r.kind === 'spend' ? '−' : '+'}${num(r.amount)} → saldo ${num(r.balance_after)}${r.note ? ' — ' + e(r.note) : ''} <small class="muted">(${e(r.actor || '')})</small></span></li>`).join('') || '<li class="muted">Belum ada riwayat.</li>'}</ul>`;
    }),
    'save-infl': b => busy(b, async () => {
      const rate = Number($('#i-rate').value);
      if (!isFinite(rate) || rate < 0 || rate > 10000) return toast('Tarif inflasi harus 0–10000.', 'err');
      const mode = S.inflMode === 'off' ? ((S.eco.inflation && S.eco.inflation.mode) || 'inflation') : S.inflMode;
      if (mode === 'deflation' && rate > 95) return toast('Tarif deflasi maksimal 95%.', 'err');
      const r = await api('rfas_set_inflation', { p_on: S.inflMode !== 'off', p_rate: rate, p_mode: mode, p_date: $('#i-date').value.trim(), p_note: $('#i-note').value.trim() });
      await loadAll(); drawView(); toast(r && r.changed ? 'Inflasi disimpan. Semua negara dihitung ulang.' : 'Tidak ada perubahan pada inflasi.');
    }),
    'as-save': b => busy(b, async () => {
      const tr = b.closest('tr'), id = tr.dataset.id, ind = rowAssess(tr), note = tr.querySelector('[data-k=note]').value.trim();
      await api('rfas_set_assessment', { p_country: id, p_ind: ind, p_note: note });
      S.eco.assessments = S.eco.assessments || {}; S.eco.assessments[id] = Object.assign({}, ind, { note });
      toast('Faktor pendapatan ' + id + ' disimpan.');
    }),
    'm-pick': () => $('#m-file').click(),
    'm-unq': b => { const q = S.queue[Number(b.closest('[data-q]').dataset.q)]; if (q) { try { URL.revokeObjectURL(q.url); } catch (x) { /* abaikan */ } S.queue.splice(S.queue.indexOf(q), 1); } drawQueue(); },
    'm-filter': b => { S.fM = b.dataset.k; document.querySelectorAll('[data-act=m-filter]').forEach(x => x.classList.toggle('on', x === b)); drawLibrary(); },
    'm-upload': async b => {
      const kind = $('#m-kind').value, wtype = kind === 'wof' ? $('#m-wtype').value : '', country = wtype === 'member' ? $('#m-country').value : '';
      const meta = { kind, wtype, country, year: $('#m-year').value.trim(), caption_id: $('#m-cap').value.trim() };
      const todo = S.queue.filter(x => x.state === 'siap'); b.disabled = true; let okn = 0;
      for (const it of todo) {
        it.state = 'jalan'; it.msg = 'Mengunggah…'; drawQueue();
        try { await uploadOne(it, meta); it.state = 'ok'; it.msg = 'Terunggah ✓'; okn++; }
        catch (err) { it.state = 'gagal'; it.msg = ERR[err.message] || err.message || 'Gagal mengunggah'; }
        drawQueue();
      }
      if (okn) { S.queue = S.queue.filter(x => x.state !== 'ok'); await loadAll(); drawQueue(); drawLibrary(); toast(okn + ' foto diunggah dan langsung tampil di situs.'); } else toast('Tidak ada foto yang berhasil diunggah.', 'err');
    },
    'm-edit': b => { S.medit = b.closest('[data-mid]').dataset.mid; drawEditBox(); },
    'm-ecancel': () => { S.medit = ''; drawEditBox(); },
    'm-del': b => busy(b, async () => {
      const m = S.media.find(x => x.id === b.closest('[data-mid]').dataset.mid);
      if (!confirm('Hapus foto "' + (m.title_id || 'tanpa judul') + '" secara permanen?')) return;
      await api('rfas_media_delete', { p_id: m.id }); await loadAll(); drawLibrary(); toast('Foto dihapus.');
    }),
    'c-edit': b => { S.cedit = b.closest('tr').dataset.cid; fillCountryForm(); $('#cf').scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    'c-cancel': () => { S.cedit = ''; $('#cf').reset(); fillCountryForm(); },
    'c-remove': b => busy(b, async () => {
      const c = S.reg.countries.find(x => x.id === b.closest('tr').dataset.cid);
      if (!confirm('Hapus ' + c.name + ' (' + c.id + ') dari Federasi?\nNegara hilang dari situs dan tidak bisa memberi suara. Data tetap tersimpan dan bisa dipulihkan.')) return;
      await api('rfas_country_remove', { p_id: c.id }); await loadAll(); drawView(); toast(c.name + ' dihapus.');
    }),
    'c-restore': b => busy(b, async () => {
      const c = S.reg.countries.find(x => x.id === b.closest('tr').dataset.cid);
      await api('rfas_country_restore', { p_id: c.id }); await loadAll(); drawView(); toast(c.name + ' dipulihkan.');
    }),
    'sn-hide': b => busy(b, async () => { const k = b.closest('tr').dataset.sk, n = S.staticNews.find(x => x.key === k); if (!confirm('Hapus berita lama "' + n.title + '" dari situs?\nBisa dipulihkan lagi dari daftar ini.')) return; await api('rfas_news_override', { p_key: k, p_hidden: true, p_unhot: !!ovOf(k).unhot }); await loadAll(); drawNewsList(); toast('Berita lama disembunyikan dari situs.'); }),
    'sn-unhot': b => busy(b, async () => { const k = b.closest('tr').dataset.sk; await api('rfas_news_override', { p_key: k, p_hidden: false, p_unhot: true }); await loadAll(); drawNewsList(); toast('Hotline dilepas dari pita berita kilat.'); }),
    'sn-restore': b => busy(b, async () => { const k = b.closest('tr').dataset.sk; await api('rfas_news_override', { p_key: k, p_hidden: false, p_unhot: false }); await loadAll(); drawNewsList(); toast('Dipulihkan.'); }),
    'ar-del': b => busy(b, async () => { const a = S.archive.find(x => x.id === b.closest('tr').dataset.aid); if (!confirm('Hapus dokumen arsip "' + a.title_id + '" secara permanen?')) return; await api('rfas_archive_delete', { p_id: a.id }); await loadAll(); drawNewsList(); toast('Dokumen arsip dihapus.'); }),
    'mk-add-co': () => { $('#mk-co').insertAdjacentHTML('beforeend', coRow({})); weightSum(); },
    'mk-add-cu': () => $('#mk-cu').insertAdjacentHTML('beforeend', cuRow({})),
    'mk-del': b => { if (!confirm('Hapus baris ini? Berlaku setelah diterbitkan.')) return; b.closest('tr').remove(); weightSum(); },
    'mk-even': () => { const w = [...document.querySelectorAll('#mk-co [data-k=w]')]; if (!w.length) return; const each = Math.floor(10000 / w.length) / 100; w.forEach((x, i) => { x.value = i === w.length - 1 ? Math.round((100 - each * (w.length - 1)) * 100) / 100 : each; }); weightSum(); },
    'gm-save': b => busy(b, async () => {
      const tr = b.closest('tr'), a = { game: tr.dataset.game };
      ['target', 'reward', 'max_year'].forEach(k => { a[k] = Number(tr.querySelector(`[data-k=${k}]`).value.replace(',', '.')); });
      await api('rfas_game_config_save', a); toast('Hadiah ' + GNAME[a.game][0] + ' disimpan.');
    }),
    'sx-prev': b => sendTrade(b, false), 'sx-go': b => { if (confirm('Proses transaksi ini? Kas negara langsung berubah.')) sendTrade(b, true); },
    'sx-div': b => busy(b, async () => { const tr = b.closest('tr'); await api('rfas_dividend_save', { company: tr.dataset.sn, rate: parseAmount(tr.querySelector('[data-k=rate]').value) }); await drawStock(); toast('Dividen disimpan.'); }),
    'sx-price': b => busy(b, async () => { const tr = b.closest('tr'); await api('rfas_stock_price', { company: tr.dataset.sn, price: parseAmount(tr.querySelector('[data-k=price]').value) }); await drawStock(); toast('Harga disimpan.'); }),
    'mb-add': b => busy(b, async () => {
      const name = $('#mb-name').value.trim(); if (!name) return toast('Isi nama anggota.', 'err');
      const d = await api('rfas_member_code_add', { name });
      $('#mb-code').textContent = `Kode untuk ${name}: ${d.code} — salin sekarang, kode hanya ditampilkan sekali. Kirim lewat chat pribadi.`;
      $('#mb-name').value = ''; await drawMembers();
    }),
    'mb-del': b => busy(b, async () => { if (!confirm('Cabut kode ini? Anggota tidak bisa menulis lagi.')) return; await api('rfas_member_code_revoke', { id: b.closest('tr').dataset.mb }); await drawMembers(); }),
    'ln-prev': b => sendLoan(b, false), 'ln-pub': b => { if (confirm('Cairkan pinjaman ini ke kas negara?')) sendLoan(b, true); },
    'mk-prev': b => sendMarket(b, false), 'mk-pub': b => { if (confirm('Terbitkan data pasar periode ini?')) sendMarket(b, true); },
    'sc-del': b => { if (!confirm('Hapus komentar ini? Suaranya tetap dihitung.')) return; busy(b, async () => { await api('rfas_satnote_delete', { p_week: Number(b.dataset.week), p_id: b.dataset.id }); await drawSatNotes(); toast('Komentar dihapus.'); }); },
    'cm-del': b => busy(b, async () => { await api('rfas_comment_delete', { p_id: Number(b.closest('tr').dataset.cid2) }); await loadAll(); drawNewsList(); toast('Komentar dihapus.'); }),
    'ed-lang': b => { const id = b.dataset.v === 'id'; $('#ed-id').hidden = !id; $('#ed-en').hidden = id; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); },
    'news-hot': b => busy(b, async () => {
      const n = S.news.find(x => x.id === b.closest('tr').dataset.nid);
      await api('rfas_news_set', { p_id: n.id, p_status: n.status, p_featured: !n.featured }); await loadAll(); drawNewsList(); toast(n.featured ? 'Hotline dilepas.' : 'Dijadikan Hotline.');
    }),
    'news-del': b => busy(b, async () => {
      const n = S.news.find(x => x.id === b.closest('tr').dataset.nid);
      if (!confirm('Hapus berita “' + (n.title_id || 'tanpa judul') + '” secara permanen?')) return;
      await api('rfas_news_delete', { p_id: n.id }); await loadAll(); drawNewsList(); toast('Berita dihapus.');
    })
  };
  document.addEventListener('click', ev => {
    const nav = ev.target.closest('[data-nav]');
    if (nav) { S.view = nav.dataset.nav; S.cedit = ''; S.medit = ''; try { history.replaceState(null, '', '#' + S.view); } catch (x) { /* abaikan */ } render(); return; }
    const a = ev.target.closest('[data-act]');
    if (a && actions[a.dataset.act]) actions[a.dataset.act](a);
  });
  function onField(ev) {
    const t = ev.target;
    if (t.dataset.flt) { const [k, p] = t.dataset.flt.split('.'); S[k][p] = p === 'q' ? t.value.trim().toLowerCase() : t.value; if (k === 'fA') drawAssess(); else if (k === 'fC') drawCountryList(); else drawNewsList(); return; }
    const tr = t.closest && t.closest('tr[data-id]');
    if (tr && S.view === 'eco') {
      const a = (S.eco.assessments || {})[tr.dataset.id] || {};
      tr.querySelector('[data-prev]').textContent = prev(Econ.calc(S.eco, Object.assign({}, a, rowAssess(tr))));
    }
  }
  function onFiles(ev) {
    const t = ev.target;
    if (t.id === 'm-file') { addFiles([...t.files]); t.value = ''; }
    if (t.id === 'm-kind' || t.id === 'm-wtype') syncKind();
    if (t.id === 'i-rate') warnInfl();
    if (t.id === 'c-code' || t.id === 'c-div') previewId();
    if (t.id === 'n-cat') syncNewsCat();
    if (t.matches && t.matches('[data-qt]')) { const q = S.queue[Number(t.closest('[data-q]').dataset.q)]; if (q) q.title = t.value; }
  }
  document.addEventListener('change', onFiles); document.addEventListener('input', onFiles);
  document.addEventListener('dragover', ev => { if (ev.target.closest && ev.target.closest('#dz')) { ev.preventDefault(); ev.target.closest('#dz').classList.add('over'); } });
  document.addEventListener('dragleave', ev => { if (ev.target.closest && ev.target.closest('#dz')) ev.target.closest('#dz').classList.remove('over'); });
  document.addEventListener('drop', ev => { const z = ev.target.closest && ev.target.closest('#dz'); if (!z) return; ev.preventDefault(); z.classList.remove('over'); addFiles([...ev.dataTransfer.files].filter(f => /^image\//.test(f.type))); });
  document.addEventListener('input', onField); document.addEventListener('change', onField);
  document.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (ev.target.id === 'lf') {
      if (S.busy) return;
      S.busy = true; S.loginErr = '';
      ev.target.querySelector('button').disabled = true;
      try {
        const r = await Rfas.rpc('rfas_login', { p_id: $('#aid').value }, 15000);
        if (!r || !r.ok) S.loginErr = r && r.error === 'LOCKED' ? 'Terlalu banyak percobaan dari perangkat ini. Coba lagi dalam 15 menit.' : 'ID Admin tidak terdaftar.';
        else { S.token = r.token; sessionStorage.setItem('rfas_t', r.token); S.loading = true; render(); await loadAll(); S.loading = false; }
      } catch (err) { S.token = ''; S.loginErr = 'Tidak dapat terhubung ke server. Coba lagi.'; sessionStorage.removeItem('rfas_t'); S.loading = false; }
      S.busy = false; render();
    } else if (ev.target.id === 'tf') {
      const id = $('#t-country').value, kind = $('#t-kind').value, amt = parseAmount($('#t-amt').value), note = $('#t-note').value.trim();
      if (!isFinite(amt) || amt < (kind === 'init' ? 0 : 0.01)) return toast('Isi jumlah yang valid.', 'err');
      if (kind !== 'init' && !note) return toast('Alasan wajib diisi.', 'err');
      busy(ev.target.querySelector('button[type=submit]'), async () => {
        const r = await api('rfas_treasury_' + kind, kind === 'init' ? { p_country: id, p_amount: amt } : { p_country: id, p_amount: amt, p_note: note });
        const nm = (S.reg.countries.find(c => c.id === id) || {}).name || id;
        await loadAll(); drawView(); toast(kind === 'init' ? 'Kas awal ' + nm + ' diatur: ' + num(r.balance) + ' Tael Emas.' : 'Kas ' + nm + (kind === 'add' ? ' ditambah' : ' dikurangi') + '. Saldo: ' + num(r.balance) + ' Tael Emas.');
      });
    } else if (ev.target.id === 'cf') {
      const editing = !!S.cedit, pop = String($('#c-pop').value).replace(/[^0-9]/g, '');
      const c = Object.assign(editing ? { id: S.cedit } : { code: $('#c-code').value.trim().toUpperCase(), div: Number($('#c-div').value) }, { name: $('#c-name').value.trim(), leader: $('#c-leader').value.trim(), pop: pop ? Number(pop) : NaN, race: $('#c-race').value.trim() });
      if (!c.name || !c.leader || !c.race || (!editing && !c.code)) return toast('Semua kolom wajib diisi.', 'err');
      if (!Number.isFinite(c.pop)) return toast('Populasi harus berupa angka.', 'err');
      busy($('#c-btn'), async () => {
        const r = await api(editing ? 'rfas_country_renew' : 'rfas_country_add', { p_country: c });
        const name = c.name; S.cedit = ''; await loadAll(); drawView(); toast(editing ? name + ' diperbarui.' : name + ' ditambahkan dengan ID ' + r.id + ' (divisi ' + DIVNAME[r.id.slice(-4, -3)] + ').');
      });
    } else if (ev.target.id === 'mf') {
      const m = S.media.find(x => x.id === S.medit); if (!m) return;
      const kind = $('#e-kind').value, wtype = kind === 'wof' ? $('#e-wtype').value : '';
      const meta = { kind, wtype, country: wtype === 'member' ? $('#e-country').value : '', year: $('#e-year').value.trim(), title_id: $('#e-tid').value.trim(), title_en: $('#e-ten').value.trim(), caption_id: $('#e-cid').value.trim(), caption_en: $('#e-cen').value.trim() };
      busy(ev.target.querySelector('button[type=submit]'), async () => { await api('rfas_media_update', { p_id: m.id, p_meta: meta }); S.medit = ''; await loadAll(); drawEditBox(); drawLibrary(); toast('Foto diperbarui.'); });
    } else if (ev.target.id === 'nf') {
      const n = { status: 'published', featured: false };
      ev.target.querySelectorAll('[data-f]').forEach(x => { n[x.dataset.f] = x.type === 'checkbox' ? x.checked : x.value; });
      if (!String(n.title_id || '').trim()) return toast('Judul (Indonesia) wajib diisi.', 'err');
      if (!String(n.body_id || '').trim()) return toast('Isi berita (Indonesia) wajib diisi.', 'err');
      const btn = ev.target.querySelector('button[type=submit]');
      if (ACAT[n.cat]) {
        return busy(btn, async () => { await api('rfas_archive_save', { p_item: { cat: n.cat, num: n.num || '', date_label: n.date_label || '', title_id: n.title_id, title_en: n.title_en || '', body_id: n.body_id, body_en: n.body_en || '' } }); await loadAll(); drawView(); toast('Dokumen disimpan ke Arsip Kekaisaran (' + ACAT[n.cat] + ').'); });
      }
      busy(btn, async () => { await api('rfas_news_save', { p_news: n }); await loadAll(); drawView(); toast('Berita diterbitkan' + (n.featured ? ' sebagai Hotline.' : '.')); });
    }
  });

  /* ---------- mulai ---------- */
  (async () => {
    S.loading = !!S.token; render();
    try { await loadStatic(); } catch (err) { S.loginErr = 'Data situs tidak dapat dimuat.'; }
    if (S.token) { try { await loadAll(); } catch (err) { S.token = ''; sessionStorage.removeItem('rfas_t'); S.me = null; } S.loading = false; render(); }
  })();
})();

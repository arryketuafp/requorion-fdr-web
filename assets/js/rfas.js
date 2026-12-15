/* RFAS — dashboard admin Requorion. Dua bagian saja:
   1) Ekonomi: inflasi global + pendapatan nasional tiap negara berdasarkan faktor pendapatan (diatur admin)
   2) Berita: input, hapus, dan tentukan Hotline.
   3) Country: tambah, renew (ubah data), hapus, dan pulihkan negara anggota.
   4) Foto: unggah foto (dikompres di browser) ke kategori Footage atau Wall of Fame, ubah keterangan, hapus.
   Masuk hanya dengan ID Admin. Semua perubahan lewat /api/rpc/* (Cloudflare Function + D1) dan langsung tampil di situs. */
(() => {
  'use strict';
  const e = Econ.e, $ = s => document.querySelector(s);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const IND = ['industry', 'trade', 'infra', 'hr', 'stability', 'external'];
  const COND = { good: 'Baik', normal: 'Normal', bad: 'Buruk' };
  const INDN = Econ.LB.id.ind;
  const todayWIB = () => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  const num = v => Econ.num(v, 'id');
  const rnd = () => 'f' + Math.random().toString(36).slice(2, 10);   // nama field acak: browser tidak menawarkan riwayat isian

  const S = {
    token: sessionStorage.getItem('rfas_t') || '', me: null, eco: null, news: [], states: [], ncats: {},
    view: ['news', 'country', 'photo'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'eco', reg: null, media: [], queue: [], medit: '', fM: '', cedit: '', fC: { q: '', d: '', s: 'active' }, inflOn: false, loading: false, busy: false, loginErr: '', fA: { q: '', d: '' }, fN: { q: '', c: '' }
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
  const ERR = { ID_EXISTS: 'ID itu sudah dipakai negara lain.', ID_REMOVED: 'ID itu milik negara yang sudah dihapus. Pakai tombol Pulihkan.', NAME_EXISTS: 'Nama negara itu sudah ada di divisi yang sama.',
    INVALID_ID: 'Format ID harus RQ-XXX-0000.', INVALID_ID_DIVISION: 'Angka pertama pada ID harus 1 (Alnitak), 2 (Alnilam), atau 3 (Mintaka).', INVALID_NAME: 'Nama negara wajib diisi (maks. 120 huruf).',
    INVALID_KIND: 'Pilih kategori foto.', INVALID_WTYPE: 'Pilih jenis poster (Federasi atau Negara Anggota).', INVALID_IMAGE: 'Berkas bukan gambar JPG, PNG, atau WebP yang valid.', FILE_TOO_LARGE: 'Foto masih terlalu besar setelah dikompres.', MEDIA_LIMIT: 'Batas jumlah foto tercapai.', MEDIA_NOT_FOUND: 'Foto tidak ditemukan.', INVALID_YEAR: 'Tahun tidak valid.',
    INVALID_LEADER: 'Nama pemimpin wajib diisi.', INVALID_RACE: 'Ras wajib diisi.', INVALID_POPULATION: 'Populasi harus bilangan bulat positif.', POPULATION_TOO_LOW: 'Populasi terlalu kecil (lebih kecil dari pertumbuhan tahun berjalan).',
    COUNTRY_NOT_FOUND: 'Negara tidak ditemukan.', COUNTRY_REMOVED: 'Negara ini sudah dihapus. Pulihkan dulu.', ALREADY_REMOVED: 'Negara sudah dihapus.', ALREADY_ACTIVE: 'Negara sudah aktif.' };
  const fail = err => toast('Gagal: ' + (ERR[err.message] || err.message || 'tidak dapat terhubung ke server'), 'err');
  async function loadStatic() {
    const I = await fetch('../assets/data/i18n.json').then(r => r.json());
    S.ncats = I.id.ncats;
  }
  async function loadAll() {
    const d = await api('rfas_admin_load', {});
    S.me = d.me; S.eco = d.economy; S.news = d.news; S.reg = d.registry; S.media = d.media || [];
    S.states = S.reg.countries.filter(c => c.status === 'active').map(c => ({ id: c.id, name: c.name, div: c.div }));
    S.inflOn = !!S.eco.inflation.on;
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
    if (S.view === 'eco') { v.innerHTML = ecoView(); drawAssess(); } else if (S.view === 'news') { v.innerHTML = newsView(); drawNewsList(); } else if (S.view === 'country') { v.innerHTML = countryView(); drawCountryList(); fillCountryForm(); } else { v.innerHTML = photoView(); drawQueue(); drawLibrary(); syncKind(); }
    if (window.fxScan) fxScan();
  }

  /* ---------- 1. ekonomi ---------- */
  const prev = c => `${Econ.pct(c.adj)} · nominal ${num(c.nominal)} · riil ${num(c.real)} · indeks ${c.index}`;
  function ecoView() {
    const E = S.eco, hist = (E.inflationHistory || []).slice().reverse().slice(0, 12);
    return `<section class="adm-panel"><h3>Inflasi global</h3><div class="adm-form">
      <p class="hint">Berlaku sama untuk semua negara anggota. Saat OFF, perhitungan memakai 0% dan tarif tetap tersimpan.</p>
      <div class="adm-row"><div class="seg" role="group" aria-label="Status inflasi"><button data-act="infl-on" data-v="1" class="${S.inflOn ? 'on' : ''}">ON</button><button data-act="infl-on" data-v="0" class="${S.inflOn ? '' : 'on'}">OFF</button></div></div>
      <div class="adm-grid"><label>Tarif inflasi (%)<input id="i-rate" type="number" min="0" max="10000" step="0.01" value="${e(E.inflation.rate)}"></label>
      <label>Tanggal perubahan<input id="i-date" type="text" maxlength="40" value="${e(todayWIB())}"></label>
      <label>Catatan<input id="i-note" type="text" maxlength="300" placeholder="Alasan perubahan"></label></div>
      <div class="adm-row"><button class="adm-btn" data-act="save-infl">Simpan inflasi</button><span class="hint">Pendapatan riil semua negara dihitung ulang otomatis dan langsung tampil di situs.</span></div>
      ${hist.length ? `<h4>Riwayat inflasi</h4><ul class="log">${hist.map(x => `<li><time>${e(x.date)}</time><span>${x.on ? 'ON · ' + num(x.rate) + '%' : 'OFF (tarif ' + num(x.rate) + '%)'}${x.note ? ' — ' + e(x.note) : ''}</span></li>`).join('')}</ul>` : ''}
      </div></section>
      <section class="adm-panel"><h3>Pendapatan nasional per negara</h3>
      <p class="hint" style="margin-bottom:.8rem">Pendapatan rata-rata negara <b>${num(E.baseIncome)} Tael Emas</b> per tahun. Faktor pendapatan menggeser angka itu: Baik menambah, Buruk mengurangi. Inflasi lalu dibagi untuk pendapatan riil.</p>
      <div class="adm-row" style="margin-bottom:.8rem"><input data-flt="fA.q" placeholder="Cari nama atau ID…" value="${e(S.fA.q)}" style="max-width:260px">
      <select data-flt="fA.d" style="max-width:180px"><option value="">Semua divisi</option>${['alnitak', 'alnilam', 'mintaka'].map(d => `<option value="${d}"${S.fA.d === d ? ' selected' : ''}>${d.toUpperCase()}</option>`).join('')}</select></div>
      <div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th>${IND.map(k => `<th>${e(INDN[k])}</th>`).join('')}<th>Catatan</th><th>Hasil</th><th></th></tr></thead><tbody id="tbl"></tbody></table></div></section>`;
  }
  function drawAssess() {
    const tb = $('#tbl'); if (!tb) return;
    const f = S.fA, rows = S.states.filter(s => (!f.q || s.name.toLowerCase().includes(f.q) || s.id.toLowerCase().includes(f.q)) && (!f.d || s.div === f.d)).map(s => {
      const a = (S.eco.assessments || {})[s.id] || {}, c = Econ.calc(S.eco, a);
      return `<tr data-id="${e(s.id)}"><td><b>${e(s.name)}</b><br><small class="muted mono">${e(s.id)} · ${e(s.div)}</small></td>
        ${IND.map(k => `<td><select data-k="${k}">${['good', 'normal', 'bad'].map(v => `<option value="${v}"${(a[k] || 'normal') === v ? ' selected' : ''}>${COND[v]}</option>`).join('')}</select></td>`).join('')}
        <td><input data-k="note" maxlength="500" value="${e(a.note || '')}" placeholder="Catatan" style="min-width:150px"></td>
        <td class="prev" data-prev>${e(prev(c))}</td><td><button class="adm-btn sm" data-act="as-save">Simpan</button></td></tr>`;
    }).join('');
    tb.innerHTML = rows || '<tr><td colspan="10" class="muted">Tidak ada negara yang cocok.</td></tr>';
  }
  const rowAssess = tr => { const o = {}; tr.querySelectorAll('select[data-k]').forEach(s => { o[s.dataset.k] = s.value; }); return o; };

  /* ---------- 2. berita ---------- */
  const catLabel = k => S.ncats[k] || k;
  function newsView() {
    const sn = S.states.slice().sort((a, b) => a.name.localeCompare(b.name));
    const L = (suf, ph) => `<label>Judul<input data-f="title_${suf}" maxlength="300"></label><label>Subjudul (opsional)<input data-f="sub_${suf}" maxlength="400"></label><label>Isi berita<textarea data-f="body_${suf}" maxlength="40000" placeholder="${e(ph)}"></textarea></label>`;
    return `<section class="adm-panel"><h3>Input berita</h3><form id="nf" class="adm-form">
      <div class="adm-grid"><label>Kategori<select data-f="cat">${Object.keys(S.ncats).map(k => `<option value="${k}"${k === 'economy' ? ' selected' : ''}>${e(catLabel(k))}</option>`).join('')}</select></label>
      <label>Negara terkait<select data-f="country"><option value="">(Federasi / umum)</option>${sn.map(s => `<option value="${e(s.name)}">${e(s.name)}</option>`).join('')}</select></label>
      <label>Tanggal tampil<input data-f="date_label" maxlength="40" value="${e(todayWIB())}"></label>
      <label>Penulis<input data-f="author" maxlength="120" value="${e(S.me.name || '')}"></label></div>
      <label class="adm-row" style="text-transform:none;letter-spacing:0;font-family:inherit;font-size:.92rem;color:var(--silver)"><input type="checkbox" data-f="featured" style="width:auto"> Hotline — tampil di pita berita kilat di beranda</label>
      <div class="adm-tabs"><button type="button" data-act="ed-lang" data-v="id" class="on">Bahasa Indonesia</button><button type="button" data-act="ed-lang" data-v="en">English (opsional)</button></div>
      <div id="ed-id" class="adm-form">${L('id', 'Tulis isi berita. *teks tebal*  `kode`  — baris baru dipertahankan.')}</div>
      <div id="ed-en" class="adm-form" hidden>${L('en', 'Optional. If empty, English readers see the Indonesian text.')}</div>
      <div class="adm-row"><button class="adm-btn" type="submit">Terbitkan sekarang</button><span class="hint">Berita langsung tampil di Newsroom dan halaman negara terkait.</span></div></form></section>
      <section class="adm-panel"><h3>Berita dari dashboard</h3>
      <div class="adm-row" style="margin-bottom:.8rem"><input data-flt="fN.q" placeholder="Cari judul / negara…" value="${e(S.fN.q)}" style="max-width:260px">
      <select data-flt="fN.c" style="max-width:220px"><option value="">Semua kategori</option>${Object.keys(S.ncats).map(k => `<option value="${k}"${S.fN.c === k ? ' selected' : ''}>${e(catLabel(k))}</option>`).join('')}</select></div>
      <div id="nlist"></div></section>`;
  }
  function drawNewsList() {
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
        <label>ID<input id="c-id" maxlength="11" required placeholder="RQ-XXX-0000" autocapitalize="characters" spellcheck="false"></label></div>
      <p class="hint" id="c-hint">Divisi mengikuti ID: angka pertama 1 = Alnitak, 2 = Alnilam, 3 = Mintaka. Populasi diisi dengan angka yang tampil sekarang; pertumbuhan per tahun dihitung otomatis.</p>
      <div class="adm-row"><button class="adm-btn" type="submit" id="c-btn">Tambah negara</button><button type="button" class="adm-btn ghost" data-act="c-cancel" id="c-cancel" hidden>Batal</button></div></form></section>
      <section class="adm-panel"><h3>Daftar negara</h3><p class="hint" id="c-count" style="margin-bottom:.8rem"></p>
      <div class="adm-row" style="margin-bottom:.8rem"><input data-flt="fC.q" placeholder="Cari nama atau ID…" value="${e(S.fC.q)}" style="max-width:260px">
      <select data-flt="fC.d" style="max-width:170px"><option value="">Semua divisi</option>${['alnitak', 'alnilam', 'mintaka'].map(d => `<option value="${d}"${S.fC.d === d ? ' selected' : ''}>${d.toUpperCase()}</option>`).join('')}</select>
      <select data-flt="fC.s" style="max-width:170px"><option value="active"${S.fC.s === 'active' ? ' selected' : ''}>Aktif</option><option value="removed"${S.fC.s === 'removed' ? ' selected' : ''}>Dihapus</option><option value=""${S.fC.s === '' ? ' selected' : ''}>Semua</option></select></div>
      <div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th><th>Divisi</th><th>Pemimpin</th><th>Populasi</th><th>Ras</th><th>Status</th><th></th></tr></thead><tbody id="ctbl"></tbody></table></div></section>`;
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
  }
  function fillCountryForm() {
    const c = S.cedit && S.reg.countries.find(x => x.id === S.cedit);
    if (!$('#cf')) return;
    $('#c-title').textContent = c ? 'Renew negara: ' + c.name : 'Tambah negara';
    $('#c-btn').textContent = c ? 'Simpan perubahan' : 'Tambah negara';
    $('#c-cancel').hidden = !c; $('#c-id').readOnly = !!c;
    if (c) { $('#c-name').value = c.name; $('#c-leader').value = c.leader; $('#c-pop').value = String(curPop(c)); $('#c-race').value = c.race; $('#c-id').value = c.id; }
  }

  /* ---------- 4. foto: Footage dan Wall of Fame ---------- */
  const MAIN_MAX = 1600000, THUMB_MAX = 240000, KB = n => (n < 1024 * 1024 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
  const prettyName = f => f.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().replace(/(^|\s)(\p{L})/gu, (m, a, c) => a + c.toUpperCase());
  const loadBitmap = async file => {
    if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(file); } catch (x) { /* coba cara lain */ } }
    return new Promise((res, rej) => { const u = URL.createObjectURL(file), im = new Image(), tm = setTimeout(() => rej(new Error('decode')), 20000); im.onload = () => { clearTimeout(tm); res(im); }; im.onerror = () => { clearTimeout(tm); rej(new Error('decode')); }; im.src = u; });
  };
  const encode = (canvas, type, q) => new Promise(res => canvas.toBlob(res, type, q));
  async function render2(bm, maxSide, limit, first) {
    let w = bm.width || bm.naturalWidth, h = bm.height || bm.naturalHeight, k = Math.min(1, maxSide / Math.max(w, h));
    for (let round = 0; round < 5; round++) {
      const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k)), c = document.createElement('canvas'); c.width = cw; c.height = ch;
      const g = c.getContext('2d'); if (!g) return null;
      for (const q of [first, first - .08, first - .16, first - .26, first - .36]) {
        let b = await encode(c, 'image/webp', q);
        if (!b || b.type !== 'image/webp') { g.clearRect(0, 0, cw, ch); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(bm, 0, 0, cw, ch); b = await encode(c, 'image/jpeg', q); }
        else { g.clearRect(0, 0, cw, ch); g.drawImage(bm, 0, 0, cw, ch); b = await encode(c, 'image/webp', q); }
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
    'infl-on': b => { S.inflOn = b.dataset.v === '1'; document.querySelectorAll('[data-act="infl-on"]').forEach(x => x.classList.toggle('on', (x.dataset.v === '1') === S.inflOn)); },
    'save-infl': b => busy(b, async () => {
      const rate = Number($('#i-rate').value);
      if (!isFinite(rate) || rate < 0 || rate > 10000) return toast('Tarif inflasi harus 0–10000.', 'err');
      const r = await api('rfas_set_inflation', { p_on: S.inflOn, p_rate: rate, p_date: $('#i-date').value.trim(), p_note: $('#i-note').value.trim() });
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
    } else if (ev.target.id === 'cf') {
      const editing = !!S.cedit, pop = String($('#c-pop').value).replace(/[^0-9]/g, '');
      const c = { id: $('#c-id').value.trim().toUpperCase(), name: $('#c-name').value.trim(), leader: $('#c-leader').value.trim(), pop: pop ? Number(pop) : NaN, race: $('#c-race').value.trim() };
      if (!c.name || !c.leader || !c.race || !c.id) return toast('Semua kolom wajib diisi.', 'err');
      if (!Number.isFinite(c.pop)) return toast('Populasi harus berupa angka.', 'err');
      busy($('#c-btn'), async () => {
        await api(editing ? 'rfas_country_renew' : 'rfas_country_add', { p_country: c });
        const name = c.name; S.cedit = ''; await loadAll(); drawView(); toast(editing ? name + ' diperbarui.' : name + ' ditambahkan (divisi ' + DIVNAME[c.id.slice(-4, -3)] + ').');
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

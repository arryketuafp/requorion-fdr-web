/* RFAS — Requorion Federal Administration System · dashboard admin.
   Login: ID Admin + kata sandi → token sesi (sessionStorage). Semua perubahan lewat fungsi database yang memeriksa token
   (lihat supabase/rfas.sql); halaman ini tidak punya kunci rahasia apa pun. */
(() => {
  'use strict';
  const e = Econ.e, $ = s => document.querySelector(s);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const IND = ['industry', 'trade', 'infra', 'hr', 'stability', 'external'];
  const COND = { good: 'Baik', normal: 'Normal', bad: 'Buruk' };
  const ST = Econ.LB.id.st, INDN = Econ.LB.id.ind;
  const todayWIB = () => { const d = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
  const fmtTime = iso => new Date(iso).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' WIB';
  const num = v => Econ.num(v, 'id');

  const S = {
    token: sessionStorage.getItem('rfas_t') || '', me: null, eco: null, news: [], audit: [], states: [], ncats: {},
    view: (['home', 'eco', 'news', 'sec'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'), tab: 'infl', inflOn: false, editor: null, lang: 'id', loading: false, loginErr: '', busy: false,
    fA: { q: '', d: '' }, fS: { q: '', d: '' }, fN: { q: '', s: '', c: '' }
  };

  /* ---------- API ---------- */
  async function api(fn, args) {
    try { return await Rfas.rpc(fn, Object.assign({ p_token: S.token }, args || {}), 15000); }
    catch (err) { if (/SESSION_INVALID/.test(err.message)) await signOut('Sesi berakhir. Silakan masuk kembali.'); throw err; }
  }
  function toast(msg, type) {
    const t = $('#toast'); if (!t) return;
    t.innerHTML = `<div class="${type === 'err' ? 'err' : ''}">${e(msg)}</div>`;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.innerHTML = ''; }, 4200);
  }
  const fail = err => toast('Gagal: ' + (err.message || 'tidak dapat terhubung ke server'), 'err');

  async function loadStatic() {
    const [D, I] = await Promise.all([fetch('../assets/data/data.json').then(r => r.json()), fetch('../assets/data/i18n.json').then(r => r.json())]);
    S.states = D.states.map(s => ({ id: s.id, name: s.name, div: s.div })).filter(s => s.id);
    S.ncats = I.id.ncats;
  }
  async function loadAll() {
    const d = await api('rfas_admin_load', {});
    S.me = d.me; S.eco = d.economy; S.news = d.news; S.audit = d.audit;
    S.inflOn = !!S.eco.inflation.on;
  }
  async function signOut(msg) {
    const t = S.token; S.token = ''; S.me = null; sessionStorage.removeItem('rfas_t'); S.loginErr = msg || '';
    if (t && !msg) { try { await Rfas.rpc('rfas_logout', { p_token: t }, 5000); } catch (x) { /* abaikan */ } }
    render();
  }

  /* ---------- tampilan: login ---------- */
  const rnd = () => 'f' + Math.random().toString(36).slice(2, 10);   // nama field acak: browser tidak menawarkan riwayat isian
  function loginView() {
    return `<main class="adm-wrap"><div class="lot r" data-lottie="orbit" aria-hidden="true"></div>
      <section class="adm-login"><img src="../assets/images/logo.png" alt=""><h1>DASHBOARD ADMIN</h1>
      <p class="muted" style="margin:0">Registrasi administrator Federasi Requorion</p>
      <form id="lf" autocomplete="off">
        <label>ID Admin<input id="aid" name="${rnd()}" type="text" required placeholder="Silakan masukkan ID Admin" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" data-lpignore="true" data-1p-ignore></label>
        <label>Kata sandi<input id="apw" name="${rnd()}" type="password" required autocomplete="off" data-lpignore="true" data-1p-ignore></label>
        ${S.loginErr ? `<p class="err" role="alert">${e(S.loginErr)}</p>` : ''}
        <button class="adm-btn" type="submit"${S.busy ? ' disabled' : ''}>Masuk</button></form></section></main>`;
  }

  /* ---------- tampilan: kerangka ---------- */
  const NAV = [['home', 'Beranda'], ['eco', 'Ekonomi'], ['news', 'Berita'], ['sec', 'Keamanan']];
  const TITLES = { home: 'Beranda administrasi', eco: 'Administrasi ekonomi', news: 'Administrasi berita', sec: 'Keamanan akun' };
  function shell() {
    return `<div class="adm-shell"><aside class="adm-side">
      <div class="adm-brand"><img src="../assets/images/logo.png" alt=""><div><b>RFAS</b><span>Requorion Federal Administration System</span></div></div>
      <nav class="adm-nav">${NAV.map(([k, l]) => `<button data-nav="${k}" class="${S.view === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <div class="adm-who"><div><strong>${e(S.me.name || S.me.admin_id)}</strong><small>${e(S.me.admin_id)}</small></div><button class="adm-btn ghost sm" data-act="logout">Keluar</button></div>
    </aside><main class="adm-main"><div class="adm-top"><h2>${TITLES[S.view]}</h2></div><div id="view"></div></main></div>`;
  }
  function render() {
    const root = $('#root');
    if (!S.token || !S.me) { root.innerHTML = S.loading ? '<main class="adm-wrap"><p class="muted">Memuat…</p></main>' : loginView(); if (window.fxScan) fxScan(); return; }
    root.innerHTML = shell(); drawView();
  }
  function drawView() {
    const v = $('#view'); if (!v) return;
    v.innerHTML = S.view === 'home' ? homeView() : S.view === 'eco' ? ecoView() : S.view === 'news' ? newsView() : secView();
    if (S.view === 'eco') drawEcoTab();
    if (S.view === 'news' && !S.editor) drawNewsList();
    if (window.fxScan) fxScan();
  }
  const actLabel = r => {
    const m = { login: 'masuk ke dashboard', login_locked: 'akun terkunci (terlalu banyak percobaan)', inflation: 'mengubah inflasi global', base_income: 'mengubah pendapatan dasar',
      model: 'mengubah rumus ekonomi', assessment: 'memperbarui penilaian ' + (r.target || ''), news_create: 'membuat berita', news_update: 'mengubah berita',
      news_status: 'mengubah status berita', news_delete: 'menghapus berita', password_change: 'mengganti kata sandi' };
    const t = (r.detail && r.detail.title) ? ' “' + r.detail.title + '”' : '';
    return (m[r.action] || r.action) + t;
  };
  const logList = rows => rows.length ? `<ul class="log">${rows.map(r => `<li><time>${e(fmtTime(r.at))}</time><span><b>${e(r.admin_id || 'sistem')}</b> ${e(actLabel(r))}</span></li>`).join('')}</ul>` : '<p class="muted">Belum ada aktivitas.</p>';

  /* ---------- beranda ---------- */
  function stats() {
    const E = S.eco, rows = S.states.map(s => ({ s, c: Econ.calc(E, (E.assessments || {})[s.id]) }));
    const avg = rows.length ? Math.round(rows.reduce((t, x) => t + x.c.index, 0) / rows.length) : 0;
    const sa = Econ.satAvg(E, S.states.map(s => s.id));
    return { rows, avg, sa,
      prosp: rows.filter(x => x.c.status.id === 'prosperity').length,
      crisis: rows.filter(x => ['recession', 'depression'].includes(x.c.status.id)).length };
  }
  function homeView() {
    const st = stats(), E = S.eco, b = Econ.base(E);
    const drafts = S.news.filter(n => n.status === 'draft').length, pub = S.news.filter(n => n.status === 'published').length;
    const cards = [
      ['Total negara anggota', S.states.length, ''],
      ['Inflasi global saat ini', E.inflation.on ? num(E.inflation.rate) + '%' : 'Nonaktif', E.inflation.on ? 'aktif untuk semua negara' : 'tarif tersimpan: ' + num(E.inflation.rate) + '%'],
      ['Pendapatan dasar', num(b.value), b.provisional ? 'sementara — belum ditetapkan' : 'Tael Emas per tahun'],
      ['Rata-rata kesehatan ekonomi', st.avg + ' · ' + ST[Econ.band(E, st.avg).id], ''],
      ['Negara Prosperity', st.prosp, ''], ['Negara Recession / Depression', st.crisis, ''],
      ['Indeks kepuasan Federasi', st.sa.avg === null ? '—' : st.sa.avg + ' · ' + Econ.satLabel(st.sa.avg, 'id'), st.sa.n + ' negara dinilai'],
      ['Draf berita tertunda', drafts, pub + ' berita terbit']
    ];
    return `<div class="adm-stats">${cards.map(([k, v, s]) => `<div class="adm-stat"><small>${e(k)}</small><b>${e(v)}</b><em>${e(s)}</em></div>`).join('')}</div>
      <section class="adm-panel"><h3>Aktivitas administratif terbaru</h3>${logList(S.audit.slice(0, 12))}</section>`;
  }

  /* ---------- ekonomi ---------- */
  const ETABS = [['infl', 'Inflasi & pendapatan'], ['assess', 'Penilaian negara'], ['sat', 'Kepuasan Federasi'], ['model', 'Rumus'], ['hist', 'Riwayat']];
  function ecoView() {
    return `<div class="adm-tabs">${ETABS.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="tab"></div>`;
  }
  function drawEcoTab() {
    const t = $('#tab'); if (!t) return;
    t.innerHTML = { infl: inflTab, assess: assessTab, sat: satTab, model: modelTab, hist: histTab }[S.tab]();
    if (S.tab === 'assess') drawAssess();
    if (S.tab === 'sat') drawSat();
    if (window.fxScan) fxScan();
  }
  function inflTab() {
    const E = S.eco, b = Econ.base(E);
    return `<section class="adm-panel"><h3>Inflasi global</h3><div class="adm-form">
      <p class="hint">Berlaku sama untuk semua negara anggota. Saat OFF, perhitungan memakai 0% dan tarif di bawah tetap tersimpan.</p>
      <div class="adm-row"><div class="seg" role="group" aria-label="Status inflasi"><button data-act="infl-on" data-v="1" class="${S.inflOn ? 'on' : ''}">ON</button><button data-act="infl-on" data-v="0" class="${S.inflOn ? '' : 'on'}">OFF</button></div></div>
      <div class="adm-grid"><label>Tarif inflasi (%)<input id="i-rate" type="number" min="0" max="10000" step="0.01" value="${e(E.inflation.rate)}"></label>
      <label>Tanggal perubahan (tampil di riwayat)<input id="i-date" type="text" maxlength="40" value="${e(todayWIB())}"></label>
      <label>Catatan<input id="i-note" type="text" maxlength="300" placeholder="Alasan perubahan"></label></div>
      <div class="adm-row"><button class="adm-btn" data-act="save-infl">Simpan inflasi</button><span class="hint">Semua pendapatan riil dan indeks kesehatan dihitung ulang otomatis.</span></div></div></section>
      <section class="adm-panel"><h3>Pendapatan dasar nasional</h3><div class="adm-form">
      <p class="hint">Ditetapkan setelah polling federasi (usulan 20.000–30.000 Tael Emas per tahun). Kosong = situs memakai nilai sementara ${num(E.provisionalBaseIncome)} dengan peringatan.</p>
      <div class="adm-grid"><label>Pendapatan dasar (Tael Emas / tahun)<input id="b-val" type="number" min="1" step="1" value="${e(E.baseIncome ?? '')}" placeholder="belum ditetapkan"></label></div>
      <div class="adm-row"><button class="adm-btn" data-act="save-base">Simpan pendapatan dasar</button><button class="adm-btn ghost" data-act="clear-base">Kosongkan</button><span class="hint">Saat ini: ${b.provisional ? 'sementara (' + num(b.value) + ')' : 'ditetapkan (' + num(b.value) + ')'}.</span></div></div></section>`;
  }
  const prev = c => `${Econ.pct(c.adj)} · ${c.index} ${ST[c.status.id]}`;
  const filt = (arr, f) => arr.filter(s => (!f.q || s.name.toLowerCase().includes(f.q) || s.id.toLowerCase().includes(f.q)) && (!f.d || s.div === f.d));
  const filterBar = (key, f) => `<div class="adm-row" style="margin-bottom:.8rem"><input data-flt="${key}.q" placeholder="Cari nama atau ID…" value="${e(f.q)}" style="max-width:260px"><select data-flt="${key}.d" style="max-width:180px"><option value="">Semua divisi</option>${['alnitak', 'alnilam', 'mintaka'].map(d => `<option value="${d}"${f.d === d ? ' selected' : ''}>${d.toUpperCase()}</option>`).join('')}</select></div>`;
  function assessTab() {
    return `<section class="adm-panel"><h3>Penilaian ekonomi negara anggota</h3><p class="hint" style="margin-bottom:.8rem">Setiap indikator: Baik / Normal / Buruk. Klik “Simpan” pada baris yang diubah.</p>${filterBar('fA', S.fA)}<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th>${IND.map(k => `<th>${e(INDN[k])}</th>`).join('')}<th>Catatan</th><th>Hasil</th><th></th></tr></thead><tbody id="tbl"></tbody></table></div></section>`;
  }
  function drawAssess() {
    const rows = filt(S.states, S.fA).map(s => {
      const a = (S.eco.assessments || {})[s.id] || {}, c = Econ.calc(S.eco, a);
      return `<tr data-id="${e(s.id)}"><td><b>${e(s.name)}</b><br><small class="muted mono">${e(s.id)} · ${e(s.div)}</small></td>
        ${IND.map(k => `<td><select data-k="${k}">${['good', 'normal', 'bad'].map(v => `<option value="${v}"${(a[k] || 'normal') === v ? ' selected' : ''}>${COND[v]}</option>`).join('')}</select></td>`).join('')}
        <td><input data-k="note" maxlength="500" value="${e(a.note || '')}" placeholder="Catatan" style="min-width:150px"></td>
        <td class="prev" data-prev>${e(prev(c))}</td><td><button class="adm-btn sm" data-act="as-save">Simpan</button></td></tr>`;
    }).join('');
    $('#tbl').innerHTML = rows || '<tr><td colspan="10" class="muted">Tidak ada negara yang cocok.</td></tr>';
  }
  function satTab() {
    const sa = Econ.satAvg(S.eco, S.states.map(s => s.id));
    return `<section class="adm-panel"><h3>Indeks kepuasan Federasi</h3>
      <p class="hint">Skor 0–100 per negara: seberapa puas negara anggota terhadap Federasi. Indeks Federasi = rata-rata negara yang sudah dinilai. Kosong = belum dinilai.</p>
      <div class="adm-stats" style="margin:.8rem 0"><div class="adm-stat"><small>Indeks Federasi</small><b>${sa.avg === null ? '—' : sa.avg}</b><em>${sa.avg === null ? 'belum ada penilaian' : e(Econ.satLabel(sa.avg, 'id')) + ' · ' + sa.n + ' negara dinilai'}</em></div></div>
      ${filterBar('fS', S.fS)}<div class="adm-scroll"><table class="adm-table"><thead><tr><th>Negara</th><th>Skor (0–100)</th><th>Tingkat</th><th></th></tr></thead><tbody id="stbl"></tbody></table></div></section>`;
  }
  function drawSat() {
    const rows = filt(S.states, S.fS).map(s => {
      const a = (S.eco.assessments || {})[s.id] || {}, v = a.sat;
      return `<tr data-id="${e(s.id)}"><td><b>${e(s.name)}</b><br><small class="muted mono">${e(s.id)} · ${e(s.div)}</small></td>
        <td><input type="number" min="0" max="100" step="1" data-k="sat" value="${v === null || v === undefined ? '' : e(v)}"></td>
        <td class="prev" data-prev>${v === null || v === undefined ? 'belum dinilai' : e(Econ.satLabel(v, 'id'))}</td><td><button class="adm-btn sm" data-act="sat-save">Simpan</button></td></tr>`;
    }).join('');
    $('#stbl').innerHTML = rows || '<tr><td colspan="4" class="muted">Tidak ada negara yang cocok.</td></tr>';
  }
  function modelTab() {
    const m = S.eco.model, h = m.health;
    return `<section class="adm-panel"><h3>Rumus ekonomi</h3>
      <p class="hint">Penyesuaian total = jumlah poin enam indikator. Nominal = Dasar × (1 + penyesuaian/100). Riil = Nominal / (1 + inflasi/100).<br>Indeks kesehatan = dasar indeks + penyesuaian × bobot − inflasi × bobot (dibatasi 0–100).</p>
      <div class="adm-scroll"><table class="adm-table" id="mtbl"><thead><tr><th>Indikator</th><th>Poin Baik (+)</th><th>Poin Buruk (−)</th></tr></thead><tbody>
      ${m.indicators.map(i => `<tr><td>${e(INDN[i.id])}</td><td><input type="number" step="0.5" min="0" max="100" data-m="ind.${i.id}.good" value="${e(i.good)}"></td><td><input type="number" step="0.5" min="-100" max="0" data-m="ind.${i.id}.bad" value="${e(i.bad)}"></td></tr>`).join('')}
      </tbody></table></div>
      <h4>Indeks kesehatan ekonomi</h4><div class="adm-grid">
      <label>Dasar indeks<input type="number" step="1" data-m="h.base" value="${e(h.base)}"></label>
      <label>Bobot penyesuaian<input type="number" step="0.05" data-m="h.adjWeight" value="${e(h.adjWeight)}"></label>
      <label>Bobot inflasi<input type="number" step="0.05" data-m="h.inflationWeight" value="${e(h.inflationWeight)}"></label></div>
      <h4>Batas minimum status</h4><div class="adm-grid">${m.bands.map(b => `<label>${e(ST[b.id])} (mulai dari)<input type="number" step="1" data-m="band.${b.id}" value="${e(b.min)}"></label>`).join('')}</div>
      <div class="adm-row" style="margin-top:1rem"><button class="adm-btn" data-act="save-model">Simpan rumus</button><span class="hint">Berlaku untuk semua negara seketika.</span></div></section>`;
  }
  function histTab() {
    const h = (S.eco.inflationHistory || []).slice().reverse();
    return `<section class="adm-panel"><h3>Riwayat inflasi</h3>${h.length ? `<ul class="log">${h.map(x => `<li><time>${e(x.date)}</time><span>${x.on ? 'ON · ' + num(x.rate) + '%' : 'OFF (tarif ' + num(x.rate) + '%)'}${x.note ? ' — ' + e(x.note) : ''}</span></li>`).join('')}</ul>` : '<p class="muted">Belum ada perubahan inflasi.</p>'}</section>
      <section class="adm-panel"><h3>Log aktivitas</h3>${logList(S.audit)}</section>`;
  }

  /* ---------- berita ---------- */
  const catLabel = k => S.ncats[k] || k;
  function newsView() { return S.editor ? editorView() : `<div id="nlist"></div>`; }
  function drawNewsList() {
    const f = S.fN, q = f.q.toLowerCase();
    const rows = S.news.slice().reverse().filter(n => (!f.s || n.status === f.s) && (!f.c || n.cat === f.c) && (!q || (n.title_id + ' ' + n.country).toLowerCase().includes(q)));
    $('#nlist').innerHTML = `<section class="adm-panel"><h3>Berita</h3>
      <div class="adm-row" style="margin-bottom:.8rem"><button class="adm-btn" data-act="news-new">+ Berita baru</button>
      <input data-flt="fN.q" placeholder="Cari judul / negara…" value="${e(f.q)}" style="max-width:240px">
      <select data-flt="fN.s" style="max-width:160px"><option value="">Semua status</option><option value="published"${f.s === 'published' ? ' selected' : ''}>Terbit</option><option value="draft"${f.s === 'draft' ? ' selected' : ''}>Draf</option></select>
      <select data-flt="fN.c" style="max-width:220px"><option value="">Semua kategori</option>${Object.keys(S.ncats).map(k => `<option value="${k}"${f.c === k ? ' selected' : ''}>${e(catLabel(k))}</option>`).join('')}</select></div>
      <div class="adm-scroll"><table class="adm-table"><thead><tr><th>Judul</th><th>Kategori</th><th>Negara</th><th>Tanggal</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(n => `<tr data-nid="${e(n.id)}"><td><b>${e(n.title_id || '(tanpa judul)')}</b></td><td>${e(catLabel(n.cat))}</td><td>${e(n.country || '—')}</td><td>${e(n.date_label)}</td>
        <td><span class="pill ${n.status === 'published' ? 'pub' : 'draft'}">${n.status === 'published' ? 'Terbit' : 'Draf'}</span>${n.featured ? ' <span class="pill star">Unggulan</span>' : ''}</td>
        <td class="adm-row" style="gap:.3rem"><button class="adm-btn ghost sm" data-act="news-edit">Ubah</button>
        <button class="adm-btn ghost sm" data-act="news-toggle">${n.status === 'published' ? 'Tarik' : 'Terbitkan'}</button>
        <button class="adm-btn ghost sm" data-act="news-feat">${n.featured ? 'Lepas unggulan' : 'Unggulkan'}</button>
        <button class="adm-btn danger sm" data-act="news-del">Hapus</button></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Belum ada berita dari dashboard.</td></tr>'}
      </tbody></table></div></section>`;
  }
  const blankNews = () => ({ id: '', cat: 'economy', country: '', date_label: todayWIB(), title_id: '', sub_id: '', body_id: '', title_en: '', sub_en: '', body_en: '', author: S.me ? S.me.name : '', image_url: '', featured: false, status: 'draft' });
  function editorView() {
    const n = S.editor, L = (suf, ph) => `<label>Judul<input data-f="title_${suf}" maxlength="300" value="${e(n['title_' + suf])}"></label>
      <label>Subjudul<input data-f="sub_${suf}" maxlength="400" value="${e(n['sub_' + suf])}"></label>
      <label>Isi berita<textarea data-f="body_${suf}" maxlength="40000" placeholder="${e(ph)}">${e(n['body_' + suf])}</textarea></label>`;
    return `<section class="adm-panel"><h3>${n.id ? 'Ubah berita' : 'Berita baru'}</h3><div class="adm-form">
      <div class="adm-grid"><label>Kategori<select data-f="cat">${Object.keys(S.ncats).map(k => `<option value="${k}"${n.cat === k ? ' selected' : ''}>${e(catLabel(k))}</option>`).join('')}</select></label>
      <label>Negara terkait<select data-f="country"><option value="">(Federasi / umum)</option>${S.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map(s => `<option value="${e(s.name)}"${n.country === s.name ? ' selected' : ''}>${e(s.name)}</option>`).join('')}</select></label>
      <label>Tanggal tampil<input data-f="date_label" maxlength="40" value="${e(n.date_label)}"></label>
      <label>Penulis<input data-f="author" maxlength="120" value="${e(n.author)}"></label>
      <label>Gambar unggulan (URL, opsional)<input data-f="image_url" maxlength="600" placeholder="https://…" value="${e(n.image_url)}"></label></div>
      <label class="adm-row" style="text-transform:none;letter-spacing:0;font-family:inherit;font-size:.9rem;color:var(--silver)"><input type="checkbox" data-f="featured" style="width:auto"${n.featured ? ' checked' : ''}> Berita unggulan (tampil di pita berita kilat)</label>
      <div class="adm-tabs"><button data-act="ed-lang" data-v="id" class="on">Bahasa Indonesia</button><button data-act="ed-lang" data-v="en">English</button></div>
      <div id="ed-id" class="adm-form">${L('id', 'Tulis isi berita. *teks tebal*  `kode`  — baris baru dipertahankan.')}</div>
      <div id="ed-en" class="adm-form" hidden>${L('en', 'Optional. If empty, the Indonesian text is shown to English readers.')}</div>
      <div class="adm-row"><button class="adm-btn" data-act="news-save" data-st="published">Simpan & terbitkan</button><button class="adm-btn ghost" data-act="news-save" data-st="draft">Simpan sebagai draf</button><button class="adm-btn ghost" data-act="news-cancel">Batal</button></div>
      <p class="hint">Berita yang terbit otomatis muncul di Newsroom, halaman negara terkait, dan (bila unggulan) di pita berita kilat.</p></div></section>`;
  }

  /* ---------- keamanan ---------- */
  function secView() {
    return `<section class="adm-panel"><h3>Ganti kata sandi</h3><form id="pf" class="adm-form" style="max-width:420px">
      <label>Kata sandi sekarang<input id="p-old" type="password" autocomplete="current-password" required></label>
      <label>Kata sandi baru (min. 10 karakter)<input id="p-new" type="password" autocomplete="new-password" minlength="10" required></label>
      <label>Ulangi kata sandi baru<input id="p-new2" type="password" autocomplete="new-password" minlength="10" required></label>
      <div class="adm-row"><button class="adm-btn" type="submit">Ganti kata sandi</button></div>
      <p class="hint">Sesi di perangkat lain akan diakhiri. Gunakan kata sandi yang panjang dan unik; jangan dibagikan.</p></form></section>`;
  }

  /* ---------- aksi ---------- */
  const rowAssess = tr => {
    const o = {}; tr.querySelectorAll('select[data-k]').forEach(s => { o[s.dataset.k] = s.value; }); return o;
  };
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
      await loadAll(); drawEcoTab(); toast(r && r.changed ? 'Inflasi disimpan. Semua negara dihitung ulang.' : 'Tidak ada perubahan pada inflasi.');
    }),
    'save-base': b => busy(b, async () => {
      const v = Number($('#b-val').value);
      if (!$('#b-val').value || !isFinite(v) || v <= 0) return toast('Isi angka lebih dari 0, atau pakai “Kosongkan”.', 'err');
      await api('rfas_set_base_income', { p_value: v }); await loadAll(); drawEcoTab(); toast('Pendapatan dasar disimpan.');
    }),
    'clear-base': b => busy(b, async () => { await api('rfas_set_base_income', { p_value: null }); await loadAll(); drawEcoTab(); toast('Pendapatan dasar dikosongkan (situs memakai nilai sementara).'); }),
    'as-save': b => busy(b, async () => {
      const tr = b.closest('tr'), id = tr.dataset.id, a = (S.eco.assessments || {})[id] || {}, ind = rowAssess(tr), note = tr.querySelector('[data-k=note]').value.trim();
      await api('rfas_set_assessment', { p_country: id, p_ind: ind, p_note: note, p_sat: a.sat === undefined ? null : a.sat });
      S.eco.assessments = S.eco.assessments || {}; S.eco.assessments[id] = Object.assign({}, ind, { note, sat: a.sat === undefined ? null : a.sat });
      toast('Penilaian ' + id + ' disimpan.');
    }),
    'sat-save': b => busy(b, async () => {
      const tr = b.closest('tr'), id = tr.dataset.id, raw = tr.querySelector('[data-k=sat]').value.trim(), a = (S.eco.assessments || {})[id] || {};
      const sat = raw === '' ? null : Number(raw);
      if (sat !== null && (!Number.isInteger(sat) || sat < 0 || sat > 100)) return toast('Skor harus bilangan bulat 0–100.', 'err');
      const ind = {}; IND.forEach(k => { ind[k] = a[k] || 'normal'; });
      await api('rfas_set_assessment', { p_country: id, p_ind: ind, p_note: a.note || '', p_sat: sat });
      S.eco.assessments = S.eco.assessments || {}; S.eco.assessments[id] = Object.assign({}, ind, { note: a.note || '', sat });
      toast('Kepuasan ' + id + ' disimpan.');
    }),
    'save-model': b => busy(b, async () => {
      const g = k => document.querySelector(`[data-m="${k}"]`), n = k => Number(g(k).value), m = JSON.parse(JSON.stringify(S.eco.model));
      m.indicators.forEach(i => { i.good = n(`ind.${i.id}.good`); i.bad = n(`ind.${i.id}.bad`); });
      m.health = { base: n('h.base'), adjWeight: n('h.adjWeight'), inflationWeight: n('h.inflationWeight') };
      m.bands.forEach(x => { x.min = n('band.' + x.id); });
      const nums = [...m.indicators.flatMap(i => [i.good, i.bad]), m.health.base, m.health.adjWeight, m.health.inflationWeight, ...m.bands.map(x => x.min)];
      if (nums.some(v => !isFinite(v))) return toast('Semua kolom rumus harus berupa angka.', 'err');
      await api('rfas_set_model', { p_model: m }); await loadAll(); drawEcoTab(); toast('Rumus disimpan dan diterapkan ke semua negara.');
    }),
    'news-new': () => { S.editor = blankNews(); drawView(); },
    'news-edit': b => { const n = S.news.find(x => x.id === b.closest('tr').dataset.nid); S.editor = Object.assign(blankNews(), n); drawView(); },
    'news-cancel': () => { S.editor = null; drawView(); },
    'ed-lang': b => { const id = b.dataset.v === 'id'; $('#ed-id').hidden = !id; $('#ed-en').hidden = id; b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); },
    'news-save': b => busy(b, async () => {
      const n = S.editor, st = b.dataset.st;
      if (st === 'published' && !n.title_id.trim()) return toast('Judul (Indonesia) wajib diisi sebelum diterbitkan.', 'err');
      const id = await api('rfas_news_save', { p_news: Object.assign({}, n, { status: st, id: n.id || null }) });
      S.editor = null; await loadAll(); drawView(); toast(st === 'published' ? 'Berita diterbitkan.' : 'Draf disimpan.');
    }),
    'news-toggle': b => busy(b, async () => {
      const n = S.news.find(x => x.id === b.closest('tr').dataset.nid), st = n.status === 'published' ? 'draft' : 'published';
      if (st === 'published' && !n.title_id.trim()) return toast('Berita tanpa judul tidak bisa diterbitkan.', 'err');
      await api('rfas_news_set', { p_id: n.id, p_status: st, p_featured: n.featured }); await loadAll(); drawNewsList(); toast(st === 'published' ? 'Berita diterbitkan.' : 'Berita ditarik ke draf.');
    }),
    'news-feat': b => busy(b, async () => {
      const n = S.news.find(x => x.id === b.closest('tr').dataset.nid);
      await api('rfas_news_set', { p_id: n.id, p_status: n.status, p_featured: !n.featured }); await loadAll(); drawNewsList(); toast(n.featured ? 'Status unggulan dilepas.' : 'Berita dijadikan unggulan.');
    }),
    'news-del': b => busy(b, async () => {
      const n = S.news.find(x => x.id === b.closest('tr').dataset.nid);
      if (!confirm('Hapus berita “' + (n.title_id || 'tanpa judul') + '” secara permanen?')) return;
      await api('rfas_news_delete', { p_id: n.id }); await loadAll(); drawNewsList(); toast('Berita dihapus.');
    })
  };

  document.addEventListener('click', ev => {
    const nav = ev.target.closest('[data-nav]');
    if (nav) { S.view = nav.dataset.nav; S.editor = null; try { history.replaceState(null, '', '#' + S.view); } catch (x) { /* abaikan */ } render(); return; }
    const tab = ev.target.closest('[data-tab]');
    if (tab) { S.tab = tab.dataset.tab; render(); return; }
    const a = ev.target.closest('[data-act]');
    if (a && actions[a.dataset.act]) actions[a.dataset.act](a);
  });
  function onField(ev) {
    const t = ev.target;
    if (t.dataset.f && S.editor) { S.editor[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; return; }
    if (t.dataset.flt) { const [k, p] = t.dataset.flt.split('.'); S[k][p] = p === 'q' ? t.value.trim().toLowerCase() : t.value; if (k === 'fA') drawAssess(); else if (k === 'fS') drawSat(); else drawNewsList(); return; }
    const tr = t.closest && t.closest('tr[data-id]');
    if (tr && S.view === 'eco') {
      const a = (S.eco.assessments || {})[tr.dataset.id] || {}, cell = tr.querySelector('[data-prev]');
      if (S.tab === 'assess') cell.textContent = prev(Econ.calc(S.eco, Object.assign({}, a, rowAssess(tr))));
      if (S.tab === 'sat' && t.dataset.k === 'sat') { const v = t.value === '' ? null : Number(t.value); cell.textContent = v === null || !isFinite(v) ? 'belum dinilai' : Econ.satLabel(Math.min(100, Math.max(0, v)), 'id'); }
    }
  }
  document.addEventListener('input', onField); document.addEventListener('change', onField);
  document.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (ev.target.id === 'lf') {
      if (S.busy) return;
      S.busy = true; S.loginErr = '';
      const btn = ev.target.querySelector('button'); btn.disabled = true;
      try {
        const r = await Rfas.rpc('rfas_login', { p_id: $('#aid').value, p_pass: $('#apw').value }, 15000);
        if (!r || !r.ok) { S.loginErr = r && r.error === 'LOCKED' ? 'Terlalu banyak percobaan. Akun dikunci sementara; coba lagi dalam 15 menit.' : 'ID Admin atau kata sandi tidak valid.'; }
        else { S.token = r.token; sessionStorage.setItem('rfas_t', r.token); S.loading = true; render(); await loadAll(); S.loading = false; }
      } catch (err) { S.token = ''; S.loginErr = 'Tidak dapat terhubung ke server. Coba lagi.'; sessionStorage.removeItem('rfas_t'); S.loading = false; }
      S.busy = false; render();
    } else if (ev.target.id === 'pf') {
      const o = $('#p-old').value, n1 = $('#p-new').value, n2 = $('#p-new2').value;
      if (n1 !== n2) return toast('Kata sandi baru tidak sama.', 'err');
      try {
        const r = await api('rfas_change_password', { p_old: o, p_new: n1 });
        if (r.ok) { ev.target.reset(); toast('Kata sandi diganti.'); } else toast(r.error === 'WRONG_PASSWORD' ? 'Kata sandi sekarang salah.' : 'Kata sandi baru minimal 10 karakter.', 'err');
      } catch (err) { if (!/SESSION_INVALID/.test(err.message)) fail(err); }
    }
  });

  /* ---------- mulai ---------- */
  (async () => {
    S.loading = !!S.token; render();
    try { await loadStatic(); } catch (err) { S.loginErr = 'Data situs tidak dapat dimuat.'; }
    if (S.token) { try { await loadAll(); } catch (err) { S.token = ''; sessionStorage.removeItem('rfas_t'); S.me = null; } S.loading = false; render(); }
  })();
})();

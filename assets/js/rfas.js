/* RFAS — Requorion Federal Administration System · Fase 1: login, peran, beranda.
   URL dan kunci "publishable" di bawah memang publik. Keamanan dijaga oleh Row Level Security di database,
   bukan oleh kerahasiaan kunci ini. JANGAN PERNAH menaruh kunci service_role di file ini. */
(() => {
  const CFG = {
    url: 'https://yvjeoifqaurzkdtcqnjw.supabase.co',
    key: 'sb_publishable_z0WKNGnC-FsaSpYib0kJDQ_e1_ZcSmw'
  };
  const sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true } });
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let L = localStorage.getItem('lang') === 'en' ? 'en' : 'id';
  const T = {
    id: {
      sys: 'Sistem Administrasi Federal Requorion', email: 'Email', pw: 'Kata sandi', enter: 'Masuk', bad: 'Email atau kata sandi salah.',
      noacc: 'Akun ini belum memiliki peran administrator. Minta Super Admin untuk memberikan akses.', out: 'Keluar', loading: 'Memuat…',
      home: 'Beranda', econ: 'Ekonomi', news: 'Berita', p2: 'Fase 2', p3: 'Fase 3', p4: 'Fase 4', p5: 'Fase 5',
      dash: 'Beranda administrasi',
      c_states: 'Total negara anggota', c_infl: 'Inflasi global saat ini', c_health: 'Rata-rata kesehatan ekonomi',
      c_prosp: 'Negara Prosperity', c_crisis: 'Negara Recession atau Depression', c_drafts: 'Draf berita tertunda',
      act: 'Aktivitas administratif terbaru', none: 'Belum ada aktivitas tercatat.', system: 'Sistem',
      a_INSERT: 'menambah', a_UPDATE: 'mengubah', a_DELETE: 'menghapus',
      super_admin: 'Super Admin', economic_admin: 'Administrator Ekonomi', news_editor: 'Editor Berita'
    },
    en: {
      sys: 'Requorion Federal Administration System', email: 'Email', pw: 'Password', enter: 'Sign in', bad: 'Incorrect email or password.',
      noacc: 'This account has no administrator role yet. Ask a Super Admin to grant access.', out: 'Sign out', loading: 'Loading…',
      home: 'Home', econ: 'Economic', news: 'News', p2: 'Phase 2', p3: 'Phase 3', p4: 'Phase 4', p5: 'Phase 5',
      dash: 'Administration home',
      c_states: 'Total member states', c_infl: 'Current global inflation', c_health: 'Average economic health',
      c_prosp: 'States in Prosperity', c_crisis: 'States in Recession or Depression', c_drafts: 'Pending news drafts',
      act: 'Recent administrative activity', none: 'No activity recorded yet.', system: 'System',
      a_INSERT: 'added to', a_UPDATE: 'updated', a_DELETE: 'deleted from',
      super_admin: 'Super Admin', economic_admin: 'Economic Administrator', news_editor: 'News Editor'
    }
  };
  const t = k => T[L][k] ?? k;

  const S = { session: null, uid: null, role: null, name: '', loaded: false, count: null, log: [], loginErr: '' };

  const fmtTime = iso => new Date(iso).toLocaleString(L === 'id' ? 'id-ID' : 'en-GB', {
    timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }) + ' WIB';

  const langBtns = () =>
    `<div class="lang"><button data-l="id"${L === 'id' ? ' class="on"' : ''}>ID</button><button data-l="en"${L === 'en' ? ' class="on"' : ''}>EN</button></div>`;

  function loginView() {
    return `<main class="login"><img src="../assets/images/logo.png" class="emb" alt="">
      <h1>RFAS</h1><p class="sub">${t('sys')}</p>
      <form id="lf"><label>${t('email')}<input id="em" type="email" required autocomplete="username"></label>
      <label>${t('pw')}<input id="pw" type="password" required autocomplete="current-password"></label>
      ${S.loginErr ? `<p class="err" role="alert">${esc(S.loginErr)}</p>` : ''}
      <button class="btn" type="submit">${t('enter')}</button></form>${langBtns()}</main>`;
  }

  function noticeView(msg, withOut) {
    return `<main class="notice"><h1>RFAS</h1><p>${esc(msg)}</p>${withOut ? `<button class="btn ghost" id="out">${t('out')}</button>` : ''}${langBtns()}</main>`;
  }

  function dashView() {
    const cards = [
      ['states', S.count == null ? '—' : S.count.toLocaleString(L === 'id' ? 'id-ID' : 'en-US'), ''],
      ['infl', '—', t('p2')], ['health', '—', t('p4')], ['prosp', '—', t('p4')], ['crisis', '—', t('p4')], ['drafts', '—', t('p5')]
    ].map(([k, v, n]) => `<article class="card"><small>${t('c_' + k)}</small><b>${esc(v)}</b><em>${esc(n)}</em></article>`).join('');
    const log = S.log.length
      ? `<ul class="log">${S.log.map(r => `<li><time datetime="${esc(r.at)}">${esc(fmtTime(r.at))}</time><span>${esc(r.actor_name || t('system'))} ${t('a_' + r.action)} ${esc(r.table_name)}${r.record_id ? ' (' + esc(r.record_id) + ')' : ''}</span></li>`).join('')}</ul>`
      : `<p class="muted">${t('none')}</p>`;
    return `<div class="shell"><aside class="side">
      <div class="brand"><img src="../assets/images/logo.png" class="emb sm" alt=""><div><b>RFAS</b><span>${t('sys')}</span></div></div>
      <nav><a class="on" aria-current="page">${t('home')}</a>
        <a class="off" aria-disabled="true">${t('econ')} <i>${t('p2')}</i></a>
        <a class="off" aria-disabled="true">${t('news')} <i>${t('p5')}</i></a></nav>
      <div class="who"><div><strong>${esc(S.name)}</strong><small>${esc(t(S.role))}</small></div><button class="btn ghost" id="out">${t('out')}</button></div>
    </aside><main class="main"><div class="top"><h2>${t('dash')}</h2>${langBtns()}</div>
      <section class="cards">${cards}</section>
      <section class="panel"><h3>${t('act')}</h3>${log}</section></main></div>`;
  }

  function render() {
    document.documentElement.lang = L;
    let h;
    if (!S.session) h = loginView();
    else if (!S.loaded) h = noticeView(t('loading'), false);
    else if (!S.role) h = noticeView(t('noacc'), true);
    else h = dashView();
    $('#root').innerHTML = h;
  }

  async function loadDash() {
    const [c, a] = await Promise.all([
      sb.from('member_states').select('key', { count: 'exact', head: true }).eq('active', true),
      sb.from('audit_log').select('at,actor_name,action,table_name,record_id').order('at', { ascending: false }).limit(10)
    ]);
    S.count = c.error ? null : c.count;
    S.log = a.error ? [] : a.data;
  }

  async function onSession(s) {
    if (!s) { Object.assign(S, { session: null, uid: null, role: null, loaded: false, count: null, log: [] }); render(); return; }
    if (S.uid === s.user.id && S.loaded) { S.session = s; return; }
    Object.assign(S, { session: s, uid: s.user.id, loaded: false, loginErr: '' });
    render();
    const { data: r } = await sb.from('admin_roles').select('role,display_name').eq('user_id', s.user.id).maybeSingle();
    S.role = r ? r.role : null;
    S.name = (r && r.display_name) || s.user.email;
    if (S.role) await loadDash();
    S.loaded = true;
    render();
  }

  document.addEventListener('submit', async e => {
    if (e.target.id !== 'lf') return;
    e.preventDefault();
    const b = e.target.querySelector('button');
    b.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value });
    if (error) { S.loginErr = t('bad'); render(); }
  });

  document.addEventListener('click', async e => {
    const l = e.target.closest('[data-l]');
    if (l) { L = l.dataset.l; localStorage.setItem('lang', L); render(); return; }
    if (e.target.closest('#out')) await sb.auth.signOut();
  });

  sb.auth.onAuthStateChange((ev, s) => {
    // dijalankan di luar callback agar tidak menahan antrean auth
    if (ev === 'SIGNED_OUT' || ev === 'SIGNED_IN' || ev === 'INITIAL_SESSION') setTimeout(() => onSession(s), 0);
  });
  render();
})();

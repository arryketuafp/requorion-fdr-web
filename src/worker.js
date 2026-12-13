/* RFAS backend — Cloudflare Worker + D1 (binding bernama DB) + Static Assets (binding ASSETS).  Rute: POST /api/rpc/<nama_fungsi>
   Publik : rfas_public_economy, rfas_public_news, rfas_sat_status, rfas_sat_vote
   Admin  : rfas_login (ID Admin), rfas_logout, rfas_admin_load, rfas_set_inflation, rfas_set_assessment,
            rfas_news_save, rfas_news_set, rfas_news_delete   (semua wajib token sesi dari rfas_login)
   Tabel tidak pernah dibuka langsung ke internet; semua akses lewat fungsi di bawah. */

const WEEK = 7 * 864e5;
const CATS = ['announcement', 'government', 'science', 'diplomacy', 'civilization', 'statenews', 'statearchive', 'doctrine', 'economy'];
const IND = ['industry', 'trade', 'infra', 'hr', 'stability', 'external'];
const COND = ['good', 'normal', 'bad'];
const enc = new TextEncoder();

class HttpErr extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = m => new HttpErr(400, m);

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
});

/* ---------- util ---------- */
const sha256hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const norm = p => String(p ?? '').replace(/\s+/g, '').toUpperCase();
const pretty = k => k.replace(/\(A\)$/, ' (A)');
const iso = t => (t === null || t === undefined ? null : new Date(t).toISOString());
const str = (v, max, code = 'TOO_LONG') => { const s = String(v ?? ''); if (s.length > max) throw bad(code); return s; };
const ipHash = async req => (await sha256hex('rfas|' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 24);

const staticCache = {};
async function getStatic(ctx, path) {
  const c = staticCache[path];
  if (c && Date.now() - c.t < 60000) return c.v;
  const r = await ctx.env.ASSETS.fetch(new URL(path, ctx.request.url));
  if (!r.ok) throw new HttpErr(500, 'STATIC_UNAVAILABLE');
  const v = await r.json();
  staticCache[path] = { t: Date.now(), v };
  return v;
}

/* Minggu kepuasan = tahun Requorion: Kamis 00:00 WIB sampai Kamis berikutnya (epoch dari calendar-config.json). */
async function weekInfo(ctx, now = Date.now()) {
  const cfg = await getStatic(ctx, '/assets/data/calendar-config.json');
  const epoch = Date.parse(cfg.epoch), idx = Math.floor((now - epoch) / WEEK);
  return { idx, year: cfg.startYear + idx, start: epoch + idx * WEEK, end: epoch + (idx + 1) * WEEK, epoch, startYear: cfg.startYear };
}

async function audit(db, key, action, target, detail) {
  return db.prepare('INSERT INTO rfas_audit(at,admin_id,action,target,detail) VALUES(?,?,?,?,?)')
    .bind(Date.now(), pretty(key), action, target ?? null, detail === undefined ? null : JSON.stringify(detail));
}

async function auth(db, token) {
  const r = await db.prepare('SELECT s.admin_key k FROM rfas_sessions s JOIN rfas_admins a ON a.admin_key = s.admin_key WHERE s.token_hash = ? AND s.expires_at > ? AND a.active = 1')
    .bind(await sha256hex(String(token ?? '')), Date.now()).first();
  if (!r) throw new HttpErr(403, 'SESSION_INVALID');
  return r.k;
}

const rfasBody = (sub, body, author) =>
  (sub ? '*' + String(sub).replace(/\*/g, '') + '*\n\n' : '') + (body || '') + (author ? '\n\n— ' + author : '');

/* ---------- registri negara: data.json (dasar) + penyesuaian dari dashboard (tabel rfas_countries) ---------- */
const DIVS = { 1: 'alnitak', 2: 'alnilam', 3: 'mintaka' };
const rowCountry = r => ({ id: r.id, name: r.name, leader: r.leader, pop: r.pop_base, race: r.race, div: r.div, status: r.status });
async function registry(ctx, db) {
  const base = await getStatic(ctx, '/assets/data/data.json');
  const rows = (await db.prepare('SELECT * FROM rfas_countries').all()).results;
  const ov = new Map(rows.map(r => [r.id, r])), seen = new Set(), list = [];
  for (const s of base.states) {
    if (!s.id) continue;
    seen.add(s.id);
    const r = ov.get(s.id);
    list.push(r ? { ...rowCountry(r), fromBase: true } : { id: s.id, name: s.name, leader: s.leader, pop: s.pop, race: s.race, div: s.div, status: 'active', fromBase: true });
  }
  for (const r of rows) if (!seen.has(r.id)) list.push({ ...rowCountry(r), fromBase: false });
  return { list, growth: base.growth || { perYear: 0, baseYear: 0 } };
}
const activeIds = async (ctx, db) => new Set((await registry(ctx, db)).list.filter(c => c.status === 'active').map(c => c.id));

async function publicCountries(db) {
  const rows = (await db.prepare('SELECT * FROM rfas_countries').all()).results;
  return { countries: rows.filter(r => r.status === 'active').map(r => ({ id: r.id, name: r.name, leader: r.leader, pop: r.pop_base, race: r.race, div: r.div })), removed: rows.filter(r => r.status === 'removed').map(r => r.id) };
}

const upsertCountry = (db, c, status, by, now) => db.prepare(`INSERT INTO rfas_countries(id, name, leader, pop_base, race, div, status, updated_at, updated_by) VALUES(?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, leader = excluded.leader, pop_base = excluded.pop_base, race = excluded.race, div = excluded.div, status = excluded.status, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
  .bind(c.id, c.name, c.leader, c.pop, c.race, c.div, status, now, by);

/* populasi yang diketik admin = angka yang tampil sekarang; yang disimpan = dasar (dikurangi pertumbuhan tahun berjalan) */
async function popBase(ctx, growth, shown) {
  const n = Number(shown);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1 || n > 1e12) throw bad('INVALID_POPULATION');
  const year = (await weekInfo(ctx)).year, base = n - (growth.perYear || 0) * Math.max(0, year - (growth.baseYear || 0));
  if (base < 1) throw bad('POPULATION_TOO_LOW');
  return base;
}
const cleanCountry = c => ({ name: String(c.name ?? '').trim(), leader: String(c.leader ?? '').trim(), race: String(c.race ?? '').trim() });

async function countryAdd(ctx, db, k, a) {
  const c = a.p_country && typeof a.p_country === 'object' ? a.p_country : {};
  const id = String(c.id ?? '').trim().toUpperCase();
  if (!/^RQ-[A-Z0-9]{3}-\d{4}$/.test(id)) throw bad('INVALID_ID');
  const div = DIVS[id.slice(-4, -3)];
  if (!div) throw bad('INVALID_ID_DIVISION');
  const f = cleanCountry(c);
  if (!f.name || f.name.length > 120) throw bad('INVALID_NAME');
  if (!f.leader || f.leader.length > 120) throw bad('INVALID_LEADER');
  if (!f.race || f.race.length > 60) throw bad('INVALID_RACE');
  const reg = await registry(ctx, db);
  const ex = reg.list.find(x => x.id === id);
  if (ex) throw new HttpErr(409, ex.status === 'removed' ? 'ID_REMOVED' : 'ID_EXISTS');
  if (reg.list.some(x => x.status === 'active' && x.div === div && x.name.toLowerCase() === f.name.toLowerCase())) throw new HttpErr(409, 'NAME_EXISTS');
  const pop = await popBase(ctx, reg.growth, c.pop);
  await db.batch([upsertCountry(db, { id, ...f, pop, div }, 'active', pretty(k), Date.now()), await audit(db, k, 'country_add', id, { name: f.name, div })]);
  return { id, div };
}

async function countryRenew(ctx, db, k, a) {
  const c = a.p_country && typeof a.p_country === 'object' ? a.p_country : {};
  const id = String(c.id ?? '').trim().toUpperCase();
  const reg = await registry(ctx, db);
  const cur = reg.list.find(x => x.id === id);
  if (!cur) throw new HttpErr(404, 'COUNTRY_NOT_FOUND');
  if (cur.status !== 'active') throw new HttpErr(409, 'COUNTRY_REMOVED');
  const f = { name: c.name === undefined ? cur.name : String(c.name).trim(), leader: c.leader === undefined ? cur.leader : String(c.leader).trim(), race: c.race === undefined ? cur.race : String(c.race).trim() };
  if (!f.name || f.name.length > 120) throw bad('INVALID_NAME');
  if (!f.leader || f.leader.length > 120) throw bad('INVALID_LEADER');
  if (!f.race || f.race.length > 60) throw bad('INVALID_RACE');
  if (reg.list.some(x => x.id !== id && x.status === 'active' && x.div === cur.div && x.name.toLowerCase() === f.name.toLowerCase())) throw new HttpErr(409, 'NAME_EXISTS');
  const pop = c.pop === undefined || c.pop === null || c.pop === '' ? cur.pop : await popBase(ctx, reg.growth, c.pop);
  await db.batch([upsertCountry(db, { id, ...f, pop, div: cur.div }, 'active', pretty(k), Date.now()), await audit(db, k, 'country_renew', id, { from: { name: cur.name, leader: cur.leader, race: cur.race, pop: cur.pop }, to: { ...f, pop } })]);
  return { id };
}

async function countrySetStatus(ctx, db, k, a, to) {
  const id = String(a.p_id ?? '').trim().toUpperCase();
  const reg = await registry(ctx, db);
  const cur = reg.list.find(x => x.id === id);
  if (!cur) throw new HttpErr(404, 'COUNTRY_NOT_FOUND');
  if (cur.status === to) throw new HttpErr(409, to === 'removed' ? 'ALREADY_REMOVED' : 'ALREADY_ACTIVE');
  await db.batch([upsertCountry(db, cur, to, pretty(k), Date.now()), await audit(db, k, to === 'removed' ? 'country_remove' : 'country_restore', id, { name: cur.name })]);
  return null;
}

/* ---------- publik ---------- */
async function publicEconomy(db) {
  const s = await db.prepare('SELECT * FROM rfas_settings WHERE id = 1').first();
  const hist = (await db.prepare('SELECT * FROM rfas_inflation_history ORDER BY id').all()).results;
  const asm = (await db.prepare('SELECT * FROM rfas_assessments').all()).results;
  const assessments = {};
  for (const a of asm) assessments[a.country_id] = { industry: a.industry, trade: a.trade, infra: a.infra, hr: a.hr, stability: a.stability, external: a.ext, note: a.note };
  return {
    currency: 'Tael Emas', updated: s.updated_label, baseIncome: s.base_income, provisionalBaseIncome: s.base_income,
    inflation: { on: !!s.infl_on, rate: s.infl_rate },
    inflationHistory: hist.map(h => ({ date: h.date_label, on: !!h.infl_on, rate: h.rate, note: h.note })),
    model: JSON.parse(s.model), assessments
  };
}

async function publicNews(db) {
  const rows = (await db.prepare("SELECT * FROM rfas_news WHERE status = 'published' ORDER BY COALESCE(published_at, created_at), created_at").all()).results;
  return rows.map(n => ({
    cats: [n.cat], country: n.country, date: n.date_label, hot: !!n.featured,
    id: [n.title_id, rfasBody(n.sub_id, n.body_id, n.author)],
    en: [n.title_en || n.title_id, n.body_en ? rfasBody(n.sub_en, n.body_en, n.author) : rfasBody(n.sub_id, n.body_id, n.author)],
    img: n.image_url, dbid: n.id
  }));
}

async function satStatus(ctx, db) {
  const w = await weekInfo(ctx), first = Math.max(0, w.idx - 8);
  const rows = (await db.prepare('SELECT week, COUNT(*) total, SUM(choice) sat FROM rfas_votes WHERE week >= ? AND week <= ? GROUP BY week').bind(first, w.idx).all()).results;
  const by = new Map(rows.map(r => [r.week, r]));
  const mk = idx => {
    const r = by.get(idx), total = r ? r.total : 0, sat = r ? r.sat : 0;
    return { year: w.startYear + idx, start: w.epoch + idx * WEEK, end: w.epoch + (idx + 1) * WEEK, total, satisfied: sat, pct: total ? Math.round(100 * sat / total) : null };
  };
  const hist = [];
  for (let i = first; i < w.idx; i++) hist.push(mk(i));
  const states = (await activeIds(ctx, db)).size;
  return { now: mk(w.idx), prev: w.idx > 0 ? mk(w.idx - 1) : null, history: hist, states };
}

async function satVote(ctx, db, a) {
  const id = String(a.country_id ?? '').trim().toUpperCase();
  const choice = a.choice === 'puas' ? 1 : a.choice === 'tidak' ? 0 : null;
  if (choice === null) throw bad('INVALID_CHOICE');
  const st = (await registry(ctx, db)).list.find(s => s.id === id && s.status === 'active');
  if (!st) throw bad('INVALID_COUNTRY');
  const ip = await ipHash(ctx.request), now = Date.now();
  await db.prepare('DELETE FROM rfas_ratelimit WHERE at < ?').bind(now - 2 * 3600e3).run();
  const n = await db.prepare("SELECT COUNT(*) n FROM rfas_ratelimit WHERE kind = 'vote' AND ip_hash = ? AND at > ?").bind(ip, now - 3600e3).first();
  if (n.n >= 12) throw new HttpErr(429, 'TOO_MANY_REQUESTS');
  await db.prepare("INSERT INTO rfas_ratelimit(kind, ip_hash, at) VALUES('vote', ?, ?)").bind(ip, now).run();
  const w = await weekInfo(ctx);
  const r = await db.prepare('INSERT OR IGNORE INTO rfas_votes(week, country_id, choice, at) VALUES(?,?,?,?)').bind(w.idx, id, choice, now).run();
  if (!r.meta.changes) throw new HttpErr(409, 'ALREADY_VOTED');
  return { ok: true, country: st.name, year: w.year, end: w.end };
}

/* ---------- admin ---------- */
async function login(ctx, db, a) {
  const k = norm(a.p_id), ip = await ipHash(ctx.request), now = Date.now();
  await db.prepare('DELETE FROM rfas_ratelimit WHERE at < ?').bind(now - 2 * 3600e3).run();
  const f = await db.prepare("SELECT COUNT(*) n FROM rfas_ratelimit WHERE kind = 'login_fail' AND ip_hash = ? AND at > ?").bind(ip, now - 15 * 60e3).first();
  if (f.n >= 8) return { ok: false, error: 'LOCKED' };
  const adm = await db.prepare('SELECT * FROM rfas_admins WHERE admin_key = ? AND active = 1').bind(k).first();
  if (!adm) {
    await db.prepare("INSERT INTO rfas_ratelimit(kind, ip_hash, at) VALUES('login_fail', ?, ?)").bind(ip, now).run();
    return { ok: false, error: 'LOGIN_FAILED' };
  }
  const tok = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
  await db.batch([
    db.prepare('DELETE FROM rfas_sessions WHERE expires_at < ?').bind(now),
    db.prepare('INSERT INTO rfas_sessions(token_hash, admin_key, expires_at) VALUES(?,?,?)').bind(await sha256hex(tok), k, now + 8 * 3600e3),
    db.prepare('UPDATE rfas_admins SET last_login = ? WHERE admin_key = ?').bind(now, k),
    await audit(db, k, 'login')
  ]);
  return { ok: true, token: tok, admin_id: adm.admin_id, name: adm.display_name };
}

async function adminLoad(ctx, db, k) {
  const me = await db.prepare('SELECT admin_id, display_name FROM rfas_admins WHERE admin_key = ?').bind(k).first();
  const news = (await db.prepare('SELECT * FROM rfas_news ORDER BY created_at').all()).results.map(n => ({
    ...n, featured: !!n.featured, created_at: iso(n.created_at), updated_at: iso(n.updated_at), published_at: iso(n.published_at)
  }));
  const log = (await db.prepare('SELECT * FROM rfas_audit ORDER BY id DESC LIMIT 40').all()).results.map(r => ({ ...r, at: iso(r.at), detail: r.detail ? JSON.parse(r.detail) : null }));
  const reg = await registry(ctx, db), wk = await weekInfo(ctx);
  return { me: { admin_id: me.admin_id, name: me.display_name }, economy: await publicEconomy(db), news, audit: log,
    registry: { countries: reg.list.map(c => ({ id: c.id, name: c.name, leader: c.leader, pop: c.pop, race: c.race, div: c.div, status: c.status, fromBase: c.fromBase })), year: wk.year, perYear: reg.growth.perYear, baseYear: reg.growth.baseYear } };
}

async function setInflation(db, k, a) {
  const on = a.p_on, rate = a.p_rate;
  if (typeof on !== 'boolean' || typeof rate !== 'number' || !isFinite(rate) || rate < 0 || rate > 10000) throw bad('INVALID_INFLATION');
  const date = str(a.p_date, 40), note = str(a.p_note, 300), now = Date.now();
  const s = await db.prepare('SELECT infl_on, infl_rate, updated_label FROM rfas_settings WHERE id = 1').first();
  const changed = !!s.infl_on !== on || s.infl_rate !== rate;
  const st = [db.prepare('UPDATE rfas_settings SET infl_on = ?, infl_rate = ?, updated_label = ?, updated_at = ? WHERE id = 1').bind(on ? 1 : 0, rate, date || s.updated_label, now)];
  if (changed) {
    st.push(db.prepare('INSERT INTO rfas_inflation_history(at, date_label, infl_on, rate, note, actor) VALUES(?,?,?,?,?,?)').bind(now, date, on ? 1 : 0, rate, note, pretty(k)));
    st.push(await audit(db, k, 'inflation', null, { from: { on: !!s.infl_on, rate: s.infl_rate }, to: { on, rate }, note }));
  }
  await db.batch(st);
  return { changed };
}

async function setAssessment(ctx, db, k, a) {
  const c = String(a.p_country ?? '').trim().toUpperCase();
  if (!/^RQ-[A-Z0-9]{3}-\d{4}$/.test(c) || !(await registry(ctx, db)).list.some(x => x.id === c)) throw bad('INVALID_COUNTRY');
  const ind = a.p_ind && typeof a.p_ind === 'object' ? a.p_ind : {};
  const v = IND.map(x => (ind[x] === undefined || ind[x] === null ? 'normal' : ind[x]));
  if (v.some(x => !COND.includes(x))) throw bad('INVALID_INDICATOR');
  const note = String(a.p_note ?? '').slice(0, 500), now = Date.now();
  const old = await db.prepare('SELECT * FROM rfas_assessments WHERE country_id = ?').bind(c).first();
  await db.batch([
    db.prepare(`INSERT INTO rfas_assessments(country_id, industry, trade, infra, hr, stability, ext, note, updated_at, updated_by) VALUES(?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(country_id) DO UPDATE SET industry = excluded.industry, trade = excluded.trade, infra = excluded.infra, hr = excluded.hr,
      stability = excluded.stability, ext = excluded.ext, note = excluded.note, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
      .bind(c, ...v, note, now, pretty(k)),
    await audit(db, k, 'assessment', c, { from: old || null, to: v })
  ]);
  return null;
}

async function newsSave(db, k, a) {
  const n = a.p_news && typeof a.p_news === 'object' ? a.p_news : {};
  if (!CATS.includes(n.cat)) throw bad('INVALID_CATEGORY');
  const status = n.status === undefined || n.status === null ? 'published' : n.status;
  if (!['draft', 'published'].includes(status)) throw bad('INVALID_STATUS');
  const f = {
    country: str(n.country, 120), date_label: str(n.date_label, 40), title_id: str(n.title_id, 300), sub_id: str(n.sub_id, 400), body_id: str(n.body_id, 40000),
    title_en: str(n.title_en, 300), sub_en: str(n.sub_en, 400), body_en: str(n.body_en, 40000), author: str(n.author, 120), image_url: str(n.image_url, 600)
  };
  if (status === 'published' && !f.title_id.trim()) throw bad('TITLE_REQUIRED');
  const now = Date.now(), me = pretty(k), feat = n.featured ? 1 : 0;
  if (!n.id) {
    const id = crypto.randomUUID();
    await db.batch([
      db.prepare(`INSERT INTO rfas_news(id, status, featured, cat, country, date_label, title_id, sub_id, body_id, title_en, sub_en, body_en, author, image_url, created_at, updated_at, published_at, created_by, updated_by)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
        .bind(id, status, feat, n.cat, f.country, f.date_label, f.title_id, f.sub_id, f.body_id, f.title_en, f.sub_en, f.body_en, f.author, f.image_url, now, now, status === 'published' ? now : null, me, me),
      await audit(db, k, 'news_create', id, { status, title: f.title_id, hot: !!feat })
    ]);
    return id;
  }
  const id = String(n.id);
  const r = await db.prepare(`UPDATE rfas_news SET status = ?, featured = ?, cat = ?, country = ?, date_label = ?, title_id = ?, sub_id = ?, body_id = ?, title_en = ?, sub_en = ?, body_en = ?,
      author = ?, image_url = ?, published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE NULL END, updated_at = ?, updated_by = ? WHERE id = ?`)
    .bind(status, feat, n.cat, f.country, f.date_label, f.title_id, f.sub_id, f.body_id, f.title_en, f.sub_en, f.body_en, f.author, f.image_url, status, now, now, me, id).run();
  if (!r.meta.changes) throw new HttpErr(404, 'NEWS_NOT_FOUND');
  await (await audit(db, k, 'news_update', id, { status, title: f.title_id })).run();
  return id;
}

async function newsSet(db, k, a) {
  const id = String(a.p_id ?? ''), now = Date.now();
  const cur = await db.prepare('SELECT status, featured FROM rfas_news WHERE id = ?').bind(id).first();
  if (!cur) throw new HttpErr(404, 'NEWS_NOT_FOUND');
  const status = a.p_status === undefined || a.p_status === null ? cur.status : a.p_status;
  if (!['draft', 'published'].includes(status)) throw bad('INVALID_STATUS');
  const feat = a.p_featured === undefined || a.p_featured === null ? cur.featured : (a.p_featured ? 1 : 0);
  await db.batch([
    db.prepare("UPDATE rfas_news SET status = ?, featured = ?, published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE NULL END, updated_at = ?, updated_by = ? WHERE id = ?")
      .bind(status, feat, status, now, now, pretty(k), id),
    await audit(db, k, 'news_status', id, { status, hot: !!feat })
  ]);
  return null;
}

async function newsDelete(db, k, a) {
  const id = String(a.p_id ?? '');
  const cur = await db.prepare('SELECT title_id FROM rfas_news WHERE id = ?').bind(id).first();
  if (!cur) throw new HttpErr(404, 'NEWS_NOT_FOUND');
  await db.batch([db.prepare('DELETE FROM rfas_news WHERE id = ?').bind(id), await audit(db, k, 'news_delete', id, { title: cur.title_id })]);
  return null;
}

/* ---------- peta fungsi ---------- */
const PUBLIC = {
  rfas_public_economy: (c, db) => publicEconomy(db),
  rfas_public_news: (c, db) => publicNews(db),
  rfas_public_countries: (c, db) => publicCountries(db),
  rfas_sat_status: (c, db) => satStatus(c, db),
  rfas_sat_vote: (c, db, a) => satVote(c, db, a),
  rfas_login: (c, db, a) => login(c, db, a)
};
const ADMIN = {
  rfas_logout: async (c, db, k, a) => { await db.prepare('DELETE FROM rfas_sessions WHERE token_hash = ?').bind(await sha256hex(String(a.p_token ?? ''))).run(); return null; },
  rfas_admin_load: (c, db, k) => adminLoad(c, db, k),
  rfas_set_inflation: (c, db, k, a) => setInflation(db, k, a),
  rfas_set_assessment: (c, db, k, a) => setAssessment(c, db, k, a),
  rfas_country_add: (c, db, k, a) => countryAdd(c, db, k, a),
  rfas_country_renew: (c, db, k, a) => countryRenew(c, db, k, a),
  rfas_country_remove: (c, db, k, a) => countrySetStatus(c, db, k, a, 'removed'),
  rfas_country_restore: (c, db, k, a) => countrySetStatus(c, db, k, a, 'active'),
  rfas_news_save: (c, db, k, a) => newsSave(db, k, a),
  rfas_news_set: (c, db, k, a) => newsSet(db, k, a),
  rfas_news_delete: (c, db, k, a) => newsDelete(db, k, a)
};

async function onRequestPost(ctx) {
  try {
    const { request, env, params } = ctx;
    if (!env.DB) throw new HttpErr(500, 'DB_NOT_BOUND');
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== new URL(request.url).host) throw new HttpErr(403, 'FORBIDDEN_ORIGIN');
    const raw = await request.text();
    if (raw.length > 300000) throw new HttpErr(413, 'TOO_LARGE');
    let args = {};
    if (raw) { try { args = JSON.parse(raw); } catch (e) { throw bad('INVALID_JSON'); } }
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw bad('INVALID_JSON');
    const fn = String(params.fn);
    if (Object.hasOwn(PUBLIC, fn)) return json(await PUBLIC[fn](ctx, env.DB, args));
    if (Object.hasOwn(ADMIN, fn)) {
      const k = await auth(env.DB, args.p_token);
      return json(await ADMIN[fn](ctx, env.DB, k, args));
    }
    throw new HttpErr(404, 'UNKNOWN_FUNCTION');
  } catch (e) {
    if (e instanceof HttpErr) return json({ message: e.message }, e.status);
    return json({ message: 'SERVER_ERROR' }, 500);
  }
}
/* Hanya /api/* yang masuk ke Worker (lihat run_worker_first di wrangler.jsonc); selain itu disajikan sebagai file statis. */
export default {
  async fetch(request, env) {
    const m = new URL(request.url).pathname.match(/^\/api\/rpc\/([A-Za-z0-9_]+)\/?$/);
    if (!m) return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return json({ message: 'METHOD_NOT_ALLOWED' }, 405);
    return onRequestPost({ request, env, params: { fn: m[1] } });
  }
};

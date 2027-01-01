/* RFAS backend — Cloudflare Worker + D1 (binding bernama DB) + Static Assets (binding ASSETS).  Rute: POST /api/rpc/<nama_fungsi>
   Publik : rfas_public_economy, rfas_public_news, rfas_sat_status, rfas_sat_vote
   Admin  : rfas_login (ID Admin), rfas_logout, rfas_admin_load, rfas_set_inflation, rfas_set_assessment,
            rfas_news_save, rfas_news_set, rfas_news_delete   (semua wajib token sesi dari rfas_login)
   Tabel tidak pernah dibuka langsung ke internet; semua akses lewat fungsi di bawah. */

const WEEK = 7 * 864e5;
const CATS = ['announcement', 'government', 'science', 'diplomacy', 'civilization', 'statenews', 'statearchive', 'doctrine', 'economy'];
const IND = ['industry', 'trade', 'infra', 'hr', 'stability', 'external'];
const COND = ['vgood', 'good', 'normal', 'bad', 'vbad'];   // sangat baik, baik, normal, buruk, sangat buruk
import { ensureSchema } from './migrate.js';
import Engine from '../assets/js/engine.js';
import Econ from '../assets/js/economy.js';   // rumus sama persis dengan yang dipakai situs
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
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
const money = x => Math.round(x * 100) / 100;
const wibDay = t => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
const ipHash = async req => (await sha256hex('rfas|' + (req.headers.get('cf-connecting-ip') || 'local'))).slice(0, 24);

const staticCache = {};
async function getStatic(ctx, path) {
  const c = staticCache[path];
  if (c && Date.now() - c.t < 60000) return c.v;
  const r = await ctx.env.ASSETS.fetch(new URL(path, ctx.request ? ctx.request.url : 'https://assets.invalid/'));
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

const upsertCountry = (db, c, status, by, now) => db.prepare(`INSERT INTO rfas_countries(id, name, leader, pop_base, race, div, seq, status, updated_at, updated_by) VALUES(?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET name = excluded.name, leader = excluded.leader, pop_base = excluded.pop_base, race = excluded.race, div = excluded.div, status = excluded.status, updated_at = excluded.updated_at, updated_by = excluded.updated_by`)
  .bind(c.id, c.name, c.leader, c.pop, c.race, c.div, parseInt(c.id.slice(-3), 10), status, now, by);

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
  const code = String(c.code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{3}$/.test(code)) throw bad('INVALID_CODE');
  const dv = Number(c.div);
  if (!DIVS[dv]) throw bad('INVALID_DIVISION');
  const div = DIVS[dv], f = cleanCountry(c);
  if (!f.name || f.name.length > 120) throw bad('INVALID_NAME');
  if (!f.leader || f.leader.length > 120) throw bad('INVALID_LEADER');
  if (!f.race || f.race.length > 60) throw bad('INVALID_RACE');
  let reg = await registry(ctx, db);
  if (reg.list.some(x => x.id.slice(3, 6) === code)) throw new HttpErr(409, 'CODE_EXISTS');
  if (reg.list.some(x => x.status === 'active' && x.div === div && x.name.toLowerCase() === f.name.toLowerCase())) throw new HttpErr(409, 'NAME_EXISTS');
  const pop = await popBase(ctx, reg.growth, c.pop);
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) reg = await registry(ctx, db);
    // nomor urut = nomor tertinggi di divisi itu (termasuk negara yang dihapus) + 1; nomor tidak pernah dipakai ulang
    const seq = Math.max(0, ...reg.list.filter(x => x.div === div).map(x => parseInt(x.id.slice(-3), 10) || 0)) + 1;
    if (seq > 999) throw new HttpErr(409, 'DIVISION_FULL');
    const id = `RQ-${code}-${dv}${String(seq).padStart(3, '0')}`;
    try {
      await db.batch([upsertCountry(db, { id, ...f, pop, div }, 'active', pretty(k), Date.now()), await audit(db, k, 'country_add', id, { name: f.name, div })]);
      return { id, div, seq };
    } catch (e) { if (!/UNIQUE|constraint/i.test(String(e && e.message))) throw e; }
  }
  throw new HttpErr(409, 'ID_CONFLICT');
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

/* ---------- foto: Footage dan Wall of Fame (disimpan di D1; foto sudah dikompres di browser) ---------- */
const MAX_MAIN = 1700000, MAX_THUMB = 260000, MAX_ROW = 1950000, MAX_ITEMS = 2000;
const sniff = u8 => {
  if (u8.length > 12 && u8[0] === 0xFF && u8[1] === 0xD8 && u8[2] === 0xFF) return 'image/jpeg';
  if (u8.length > 12 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4E && u8[3] === 0x47) return 'image/png';
  if (u8.length > 12 && u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) return 'image/webp';
  return null;
};
const MEDIA_COLS = 'id, kind, title_id, title_en, caption_id, caption_en, wtype, country, year, mime, w, h, bytes, created_at';
const mediaMeta = r => ({ ...r, created_at: iso(r.created_at) });

async function cleanMediaMeta(ctx, db, m) {
  m = m && typeof m === 'object' ? m : {};
  if (!['footage', 'wof'].includes(m.kind)) throw bad('INVALID_KIND');
  let wtype = '', country = '';
  if (m.kind === 'wof') {
    wtype = m.wtype === 'federation' || m.wtype === 'member' ? m.wtype : null;
    if (wtype === null) throw bad('INVALID_WTYPE');
    if (wtype === 'member') {
      country = String(m.country ?? '').trim().toUpperCase();
      if (!(await registry(ctx, db)).list.some(x => x.id === country)) throw bad('INVALID_COUNTRY');
    }
  }
  const year = str(m.year, 10);
  if (year && !/^[0-9A-Za-z .\-/]{1,10}$/.test(year)) throw bad('INVALID_YEAR');
  return { kind: m.kind, wtype, country, year, title_id: str(m.title_id, 200).trim(), title_en: str(m.title_en, 200).trim(), caption_id: str(m.caption_id, 500).trim(), caption_en: str(m.caption_en, 500).trim() };
}

async function mediaUpload(ctx, request, env) {
  if (request.method !== 'POST') throw new HttpErr(405, 'METHOD_NOT_ALLOWED');
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) throw new HttpErr(403, 'FORBIDDEN_ORIGIN');
  const db = env.DB;
  const k = await auth(db, request.headers.get('x-rfas-token'));
  if (Number(request.headers.get('content-length') || 0) > 2600000) throw new HttpErr(413, 'TOO_LARGE');
  let fd;
  try { fd = await request.formData(); } catch (e) { throw bad('INVALID_FORM'); }
  const file = fd.get('file'), thumb = fd.get('thumb');
  if (!file || typeof file === 'string') throw bad('FILE_REQUIRED');
  if (file.size < 100 || file.size > MAX_MAIN) throw new HttpErr(413, 'FILE_TOO_LARGE');
  const buf = new Uint8Array(await file.arrayBuffer()), mime = sniff(buf);
  if (!mime) throw bad('INVALID_IMAGE');
  let tbuf = null, tmime = null;
  if (thumb && typeof thumb !== 'string' && thumb.size) {
    if (thumb.size > MAX_THUMB) throw new HttpErr(413, 'THUMB_TOO_LARGE');
    tbuf = new Uint8Array(await thumb.arrayBuffer()); tmime = sniff(tbuf);
    if (!tmime) throw bad('INVALID_IMAGE');
  }
  if (buf.length + (tbuf ? tbuf.length : 0) > MAX_ROW) throw new HttpErr(413, 'FILE_TOO_LARGE');
  let meta;
  try { meta = JSON.parse(String(fd.get('meta') ?? '{}')); } catch (e) { throw bad('INVALID_JSON'); }
  const m = await cleanMediaMeta(ctx, db, meta);
  const n = await db.prepare('SELECT COUNT(*) n FROM rfas_media').first();
  if (n.n >= MAX_ITEMS) throw new HttpErr(409, 'MEDIA_LIMIT');
  const dim = v => { const x = Math.round(Number(v)); return Number.isFinite(x) && x > 0 && x < 30000 ? x : 0; };
  const id = crypto.randomUUID(), now = Date.now();
  await db.batch([
    db.prepare(`INSERT INTO rfas_media(id, kind, title_id, title_en, caption_id, caption_en, wtype, country, year, mime, thumb_mime, w, h, bytes, data, thumb, created_at, created_by)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .bind(id, m.kind, m.title_id, m.title_en, m.caption_id, m.caption_en, m.wtype, m.country, m.year, mime, tmime, dim(meta.w), dim(meta.h), buf.length, buf, tbuf, now, pretty(k)),
    await audit(db, k, 'media_upload', id, { kind: m.kind, title: m.title_id, bytes: buf.length })
  ]);
  return json({ id, kind: m.kind });
}

async function mediaServe(ctx, request, env, id) {
  const url = new URL(request.url), wantThumb = url.searchParams.get('t') === '1';
  const etag = '"' + id + (wantThumb ? '-t' : '') + '"';
  /* cache browser 1 hari (bukan 1 tahun): foto yang dihapus admin ikut hilang dalam waktu singkat */
  const hdr = { 'cache-control': 'public, max-age=86400', etag, 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" };
  if (request.headers.get('if-none-match') === etag) {
    const ex = await env.DB.prepare('SELECT 1 x FROM rfas_media WHERE id = ?').bind(id).first();
    return ex ? new Response(null, { status: 304, headers: hdr }) : json({ message: 'NOT_FOUND' }, 404);
  }
  const r = await env.DB.prepare('SELECT mime, thumb_mime, data, thumb FROM rfas_media WHERE id = ?').bind(id).first();
  if (!r) return json({ message: 'NOT_FOUND' }, 404);
  const useThumb = wantThumb && r.thumb;
  const body = new Uint8Array(useThumb ? r.thumb : r.data);
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: { ...hdr, 'content-type': useThumb ? r.thumb_mime : r.mime, 'content-length': String(body.length) } });
}

async function publicMedia(db) {
  const rows = (await db.prepare(`SELECT ${MEDIA_COLS} FROM rfas_media ORDER BY created_at`).all()).results;
  return {
    footage: rows.filter(r => r.kind === 'footage').map(r => ({ id: r.id, src: '/media/' + r.id, alt: r.title_id || r.title_en || 'Requorion Footage', alt_en: r.title_en || r.title_id || '' })),
    wof: rows.filter(r => r.kind === 'wof').map(r => ({ id: r.id, src: '/media/' + r.id, thumb: '/media/' + r.id + '?t=1', title: { id: r.title_id, en: r.title_en || r.title_id }, caption: { id: r.caption_id, en: r.caption_en || r.caption_id },
      type: r.wtype, country: r.country, countryName: '', year: r.year, dbid: r.id }))
  };
}

async function mediaUpdate(ctx, db, k, a) {
  const id = String(a.p_id ?? '');
  const cur = await db.prepare('SELECT id FROM rfas_media WHERE id = ?').bind(id).first();
  if (!cur) throw new HttpErr(404, 'MEDIA_NOT_FOUND');
  const m = await cleanMediaMeta(ctx, db, a.p_meta);
  await db.batch([
    db.prepare('UPDATE rfas_media SET kind = ?, title_id = ?, title_en = ?, caption_id = ?, caption_en = ?, wtype = ?, country = ?, year = ? WHERE id = ?')
      .bind(m.kind, m.title_id, m.title_en, m.caption_id, m.caption_en, m.wtype, m.country, m.year, id),
    await audit(db, k, 'media_update', id, { kind: m.kind, title: m.title_id })
  ]);
  return null;
}

async function mediaDelete(db, k, a) {
  const id = String(a.p_id ?? '');
  const cur = await db.prepare('SELECT title_id, kind FROM rfas_media WHERE id = ?').bind(id).first();
  if (!cur) throw new HttpErr(404, 'MEDIA_NOT_FOUND');
  await db.batch([db.prepare('DELETE FROM rfas_media WHERE id = ?').bind(id), await audit(db, k, 'media_delete', id, { kind: cur.kind, title: cur.title_id })]);
  return null;
}

/* ---------- publik ---------- */
async function economyCore(db) {
  const s = await db.prepare('SELECT * FROM rfas_settings WHERE id = 1').first();
  const hist = (await db.prepare('SELECT * FROM rfas_inflation_history ORDER BY id').all()).results;
  const asm = (await db.prepare('SELECT * FROM rfas_assessments').all()).results;
  const assessments = {};
  for (const a of asm) assessments[a.country_id] = { industry: a.industry, trade: a.trade, infra: a.infra, hr: a.hr, stability: a.stability, external: a.ext, note: a.note };
  return {
    currency: 'Tael Emas', updated: s.updated_label, baseIncome: s.base_income, provisionalBaseIncome: s.base_income,
    inflation: { on: !!s.infl_on, rate: s.infl_rate, mode: s.infl_mode },
    inflationHistory: hist.map(h => ({ id: h.id, date: h.date_label, on: !!h.infl_on, rate: h.rate, mode: h.mode, note: h.note })),
    model: JSON.parse(s.model), assessments
  };
}

/* Kas negara: tiap pergantian tahun Requorion (Kamis 00.00 WIB) server menambah kas sebesar pendapatan RIIL negara.
   Berjalan lewat Cron Trigger; juga "menyusul" saat ada yang membuka data (aman diulang: satu tahun hanya dikreditkan sekali). */
async function settleTreasury(ctx, db) { const n = await settleIncome(ctx, db); await settleDividends(ctx, db); await settleLoans(db); return n; }

/* dividen: tiap tahun RP, lembar x harga x persen masuk kas. Satu batch + last_year = tidak bisa dobel */
async function settleDividends(ctx, db) {
  const cur = (await weekInfo(ctx)).year;
  for (const d of (await db.prepare('SELECT name, rate, last_year FROM rfas_dividend WHERE last_year < ?').bind(cur).all()).results) {
    const hold = (await db.prepare('SELECT country_id, qty FROM rfas_holdings WHERE company = ? AND qty > 0').bind(d.name).all()).results;
    const price = (await db.prepare('SELECT price FROM rfas_stock WHERE name = ?').bind(d.name).first())?.price ?? MIN_PRICE;
    for (let y = d.last_year + 1; y <= cur && y - d.last_year <= 520; y++) {
      const guard = 'EXISTS(SELECT 1 FROM rfas_dividend WHERE name = ? AND last_year = ?)', q = [];
      for (const h of hold) {
        const amt = money(h.qty * price * d.rate / 100);
        if (!(amt > 0)) continue;
        q.push(db.prepare('UPDATE rfas_treasury SET balance = round(balance + ?, 2), updated_at = ? WHERE country_id = ? AND ' + guard).bind(amt, Date.now(), h.country_id, d.name, y - 1),
          db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) SELECT ?, country_id, 'income', ?, balance, NULL, ?, 'server' FROM rfas_treasury WHERE country_id = ? AND " + guard).bind(Date.now(), amt, 'Dividen ' + d.name + ' tahun ' + y, h.country_id, d.name, y - 1));
      }
      q.push(db.prepare('UPDATE rfas_dividend SET last_year = ? WHERE name = ? AND last_year = ?').bind(y, d.name, y - 1));
      await db.batch(q);
    }
  }
}
async function dividendSave(ctx, db, k, a) {
  const name = String(a.company ?? ''), rate = Number(a.rate);
  if (!(await companiesNow(db)).some(c => c.name === name)) throw bad('COMPANY_INVALID');
  if (!(rate >= 0 && rate <= 20)) throw bad('NUMBER_INVALID');
  await settleTreasury(ctx, db);
  const cur = (await weekInfo(ctx)).year;
  await db.batch([db.prepare('INSERT INTO rfas_dividend(name, rate, last_year) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET rate = excluded.rate').bind(name, rate, cur), await audit(db, k, 'dividend_rate', name, { rate })]);
  return null;
}

/* cicilan: satu pinjaman + satu tahun RP hanya sekali (kolom last_year); kas tidak minus */
async function settleLoans(db) {
  const list = (await db.prepare("SELECT l.*, t.last_year AS upto FROM rfas_loans l JOIN rfas_treasury t ON t.country_id = l.country_id WHERE l.status <> 'Repaid' AND l.last_year < t.last_year").all()).results;
  for (const l of list) {
    let { last_year: y, arrears, outstanding, status } = l;
    while (y < l.upto && outstanding > 0) {
      const cash = (await db.prepare('SELECT balance FROM rfas_treasury WHERE country_id = ?').bind(l.country_id).first()).balance;
      const p = Engine.pay({ annual: l.annual, arrears, outstanding, status, paidYears: [] }, y + 1, cash);
      const guard = 'EXISTS(SELECT 1 FROM rfas_loans WHERE id = ? AND last_year = ?)';
      await db.batch([
        db.prepare('UPDATE rfas_treasury SET balance = round(balance - ?, 2) WHERE country_id = ? AND ' + guard).bind(p.paid, l.country_id, l.id, y),
        db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) SELECT ?, country_id, 'spend', ?, balance, ?, ?, 'server' FROM rfas_treasury WHERE country_id = ? AND " + guard).bind(Date.now(), p.paid, y + 1, 'Cicilan pinjaman Federasi', l.country_id, l.id, y),
        db.prepare('UPDATE rfas_loans SET outstanding = ?, arrears = ?, status = ?, last_year = ? WHERE id = ? AND last_year = ?').bind(p.loan.outstanding, p.loan.arrears, p.loan.status, y + 1, l.id, y)
      ]);
      ({ arrears, outstanding, status } = p.loan); y++;
    }
  }
}

async function loanList(ctx, db) {
  await settleTreasury(ctx, db);
  const names = new Map((await registry(ctx, db)).list.map(s => [s.id, s.name]));
  return (await db.prepare('SELECT country_id, principal, rate, tenor, rating, annual, outstanding, arrears, status FROM rfas_loans ORDER BY id DESC LIMIT 100').all()).results
    .map(({ country_id, ...r }) => ({ country: names.get(country_id) || country_id, ...r }));
}

async function loanSave(ctx, db, k, a) {
  await settleTreasury(ctx, db);
  const id = String(a.country ?? '').trim().toUpperCase(), P = money(Number(a.principal)), n = Number(a.tenor), reason = str(String(a.reason ?? '').trim(), 200);
  if (!(await activeIds(ctx, db)).has(id)) throw bad('INVALID_COUNTRY');
  if (!(P > 0 && P <= 1e15) || !Number.isInteger(n) || n < 1 || n > 10) throw bad('LOAN_INVALID');
  const parts = {};
  for (const key of ['income', 'stability', 'history', 'industry', 'fiscal']) { const v = Number(a[key] === '' ? NaN : a[key]); if (!(v >= 0 && v <= 100)) throw bad('SCORE_INVALID'); parts[key] = v; }
  const c = Engine.credit(parts);
  if (c.rate === null) throw bad('NOT_ELIGIBLE');
  if (!(await db.prepare('SELECT 1 x FROM rfas_treasury WHERE country_id = ?').bind(id).first())) throw bad('TREASURY_NOT_INIT');
  if (await db.prepare("SELECT 1 x FROM rfas_loans WHERE country_id = ? AND status <> 'Repaid'").bind(id).first()) throw new HttpErr(409, 'LOAN_ACTIVE');
  const E = await economyCore(db), income = money(Econ.calc(E, E.assessments[id]).real), q = Engine.loan(P, c.rate, n, income);
  const out = { score: c.score, rating: c.rating, rate: c.rate, annual: q.annual, total: q.total, max: money(.4 * income / (1 / n + c.rate / 100)), allowed: q.allowed };
  if (!a.publish) return out;
  if (!q.allowed) throw bad('OVER_LIMIT');
  if (!reason) throw bad('REASON_REQUIRED');
  const year = (await weekInfo(ctx)).year, now = Date.now();
  await db.batch([
    db.prepare("INSERT INTO rfas_loans(country_id, principal, rate, tenor, rating, annual, outstanding, arrears, status, last_year, at) VALUES(?,?,?,?,?,?,?,0,'Active',?,?)").bind(id, P, c.rate, n, c.rating, q.annual, q.total, year, now),
    db.prepare('UPDATE rfas_treasury SET balance = round(balance + ?, 2), updated_at = ? WHERE country_id = ?').bind(P, now, id),
    db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) SELECT ?, country_id, 'income', ?, balance, NULL, ?, ? FROM rfas_treasury WHERE country_id = ?").bind(now, P, 'Pinjaman Federasi: ' + reason, pretty(k), id),
    await audit(db, k, 'loan_grant', id, { principal: P, ...out, parts, reason })
  ]);
  return out;
}

async function settleIncome(ctx, db) {
  const cur = (await weekInfo(ctx)).year;
  const due = (await db.prepare('SELECT country_id, last_year FROM rfas_treasury WHERE last_year < ?').bind(cur).all()).results;
  if (!due.length) return 0;
  const E = await economyCore(db), active = new Set((await registry(ctx, db)).list.filter(c => c.status === 'active').map(c => c.id));
  let n = 0;
  for (const r of due) {
    if (!active.has(r.country_id)) { await db.prepare('UPDATE rfas_treasury SET last_year = ? WHERE country_id = ? AND last_year < ?').bind(cur, r.country_id, cur).run(); continue; }
    const real = money(Econ.calc(E, E.assessments[r.country_id]).real);
    for (let y = r.last_year + 1; y <= cur && y - r.last_year <= 520; y++) {
      const u = await db.prepare('UPDATE rfas_treasury SET balance = round(balance + ?, 2), last_year = ?, updated_at = ? WHERE country_id = ? AND last_year = ? RETURNING balance').bind(real, y, Date.now(), r.country_id, y - 1).first();
      if (!u) break;
      await db.prepare("INSERT OR IGNORE INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) VALUES(?,?,'income',?,?,?,?,'server')").bind(Date.now(), r.country_id, real, u.balance, y, 'Pendapatan riil tahun ' + y).run();
      n++;
    }
  }
  return n;
}

async function publicEconomy(ctx, db) {
  await settleTreasury(ctx, db);
  const E = await economyCore(db);
  E.treasury = {};
  for (const r of (await db.prepare('SELECT country_id, balance FROM rfas_treasury').all()).results) E.treasury[r.country_id] = r.balance;
  return E;
}

async function treasuryInit(ctx, db, k, a) {
  const id = String(a.p_country ?? '').trim().toUpperCase(), amt = a.p_amount;
  if (!(await activeIds(ctx, db)).has(id)) throw bad('INVALID_COUNTRY');
  if (typeof amt !== 'number' || !isFinite(amt) || amt < 0 || amt > 1e15) throw bad('INVALID_AMOUNT');
  if (await db.prepare('SELECT 1 x FROM rfas_treasury WHERE country_id = ?').bind(id).first()) throw new HttpErr(409, 'ALREADY_INIT');
  const year = (await weekInfo(ctx)).year, b = money(amt), now = Date.now();
  await db.batch([
    db.prepare('INSERT INTO rfas_treasury(country_id, balance, last_year, updated_at) VALUES(?,?,?,?)').bind(id, b, year, now),
    db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) VALUES(?,?,'init',?,?,?,?,?)").bind(now, id, b, b, year, 'Kas awal', pretty(k)),
    await audit(db, k, 'treasury_init', id, { amount: b })
  ]);
  return { balance: b };
}

async function treasurySpend(ctx, db, k, a) {
  const id = String(a.p_country ?? '').trim().toUpperCase(), amt = a.p_amount, note = String(a.p_note ?? '').trim();
  if (typeof amt !== 'number' || !isFinite(amt) || amt <= 0 || amt > 1e15) throw bad('INVALID_AMOUNT');
  if (!note || note.length > 200) throw bad('NOTE_REQUIRED');
  await settleTreasury(ctx, db);
  const cur = await db.prepare('SELECT balance FROM rfas_treasury WHERE country_id = ?').bind(id).first();
  if (!cur) throw new HttpErr(404, 'TREASURY_NOT_SET');
  const x = money(amt), now = Date.now();
  const u = await db.prepare('UPDATE rfas_treasury SET balance = round(balance - ?, 2), updated_at = ? WHERE country_id = ? AND balance >= ? RETURNING balance').bind(x, now, id, x).first();
  if (!u) throw new HttpErr(409, 'INSUFFICIENT_FUNDS');
  await db.batch([
    db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) VALUES(?,?,'spend',?,?,?,?,?)").bind(now, id, x, u.balance, (await weekInfo(ctx)).year, note, pretty(k)),
    await audit(db, k, 'treasury_spend', id, { amount: x, note })
  ]);
  return { balance: u.balance };
}

async function treasuryLog(db, a) {
  const id = String(a.p_country ?? '').trim().toUpperCase();
  const rows = (await db.prepare('SELECT * FROM rfas_treasury_log WHERE country_id = ? ORDER BY id DESC LIMIT 60').bind(id).all()).results;
  return rows.map(r => ({ ...r, at: iso(r.at) }));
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
  const names = new Map((await registry(ctx, db)).list.map(s => [s.id, s.name]));
  const notes = (await db.prepare('SELECT n.country_id, n.text, v.choice FROM rfas_vote_notes n JOIN rfas_votes v ON v.week = n.week AND v.country_id = n.country_id WHERE n.week = ? ORDER BY n.at DESC').bind(w.idx).all()).results;
  const comments = notes.map(r => ({ id: r.country_id, week: w.idx, country: names.get(r.country_id) || r.country_id, satisfied: !!r.choice, text: r.text }));
  return { comments, now: mk(w.idx), prev: w.idx > 0 ? mk(w.idx - 1) : null, history: hist, states };
}

async function satVote(ctx, db, a) {
  const id = String(a.country_id ?? '').trim().toUpperCase();
  const choice = a.choice === 'puas' ? 1 : a.choice === 'tidak' ? 0 : null;
  if (choice === null) throw bad('INVALID_CHOICE');
  const st = (await registry(ctx, db)).list.find(s => s.id === id && s.status === 'active');
  if (!st) throw bad('INVALID_COUNTRY');
  const comment = str(String(a.comment ?? '').replace(/\s+/g, ' ').trim(), 50);
  const ip = await ipHash(ctx.request), now = Date.now();
  await db.prepare('DELETE FROM rfas_ratelimit WHERE at < ?').bind(now - 2 * 3600e3).run();
  const n = await db.prepare("SELECT COUNT(*) n FROM rfas_ratelimit WHERE kind = 'vote' AND ip_hash = ? AND at > ?").bind(ip, now - 3600e3).first();
  if (n.n >= 12) throw new HttpErr(429, 'TOO_MANY_REQUESTS');
  await db.prepare("INSERT INTO rfas_ratelimit(kind, ip_hash, at) VALUES('vote', ?, ?)").bind(ip, now).run();
  const w = await weekInfo(ctx);
  const r = await db.prepare('INSERT OR IGNORE INTO rfas_votes(week, country_id, choice, at) VALUES(?,?,?,?)').bind(w.idx, id, choice, now).run();
  if (!r.meta.changes) throw new HttpErr(409, 'ALREADY_VOTED');
  if (comment) await db.prepare('INSERT OR REPLACE INTO rfas_vote_notes(week, country_id, text, at) VALUES(?,?,?,?)').bind(w.idx, id, comment, now).run();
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
  const media = (await db.prepare(`SELECT ${MEDIA_COLS} FROM rfas_media ORDER BY created_at`).all()).results.map(mediaMeta);
  const archive = (await db.prepare('SELECT id, cat, num, date_label, title_id, title_en, created_at FROM rfas_archive ORDER BY created_at').all()).results.map(r => ({ ...r, created_at: iso(r.created_at) }));
  const treasury = (await db.prepare('SELECT country_id, balance, last_year FROM rfas_treasury').all()).results;
  return { media, archive, treasury, overrides: await publicOverrides(db), comments: await commentsRecent(ctx, db),
    me: { admin_id: me.admin_id, name: me.display_name }, economy: await publicEconomy(ctx, db), news, audit: log,
    registry: { countries: reg.list.map(c => ({ id: c.id, name: c.name, leader: c.leader, pop: c.pop, race: c.race, div: c.div, status: c.status, fromBase: c.fromBase })), year: wk.year, perYear: reg.growth.perYear, baseYear: reg.growth.baseYear } };
}

async function treasuryAdd(ctx, db, k, a) {
  const id = String(a.p_country ?? '').trim().toUpperCase(), amt = a.p_amount, note = String(a.p_note ?? '').trim();
  if (typeof amt !== 'number' || !isFinite(amt) || amt < 0.01 || amt > 1e15) throw bad('INVALID_AMOUNT');
  if (!note || note.length > 200) throw bad('NOTE_REQUIRED');
  await settleTreasury(ctx, db);
  const x = money(amt), now = Date.now();
  const u = await db.prepare('UPDATE rfas_treasury SET balance = round(balance + ?, 2), updated_at = ? WHERE country_id = ? RETURNING balance').bind(x, now, id).first();
  if (!u) throw new HttpErr(404, 'TREASURY_NOT_SET');
  // year NULL = pemasukan manual (tidak bentrok dengan pendapatan tahunan)
  await db.batch([
    db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) VALUES(?,?,'income',?,?,NULL,?,?)").bind(now, id, x, u.balance, note, pretty(k)),
    await audit(db, k, 'treasury_add', id, { amount: x, note })
  ]);
  return { balance: u.balance };
}

async function inflationDelete(db, k, a) {
  const id = Number(a.p_id);
  const h = await db.prepare('SELECT * FROM rfas_inflation_history WHERE id = ?').bind(id).first();
  if (!h) throw new HttpErr(404, 'NOT_FOUND');
  await db.batch([
    db.prepare('DELETE FROM rfas_inflation_history WHERE id = ?').bind(id),
    await audit(db, k, 'inflation_delete', null, { date: h.date_label, rate: h.rate, mode: h.mode, note: h.note })
  ]);
  return null;
}

async function setInflation(db, k, a) {
  const on = a.p_on, rate = a.p_rate, mode = a.p_mode === undefined || a.p_mode === null ? 'inflation' : a.p_mode;
  if (!['inflation', 'deflation'].includes(mode)) throw bad('INVALID_MODE');
  if (typeof on !== 'boolean' || typeof rate !== 'number' || !isFinite(rate) || rate < 0 || rate > (mode === 'deflation' ? 95 : 10000)) throw bad('INVALID_INFLATION');
  const date = str(a.p_date, 40), note = str(a.p_note, 300), now = Date.now();
  const s = await db.prepare('SELECT infl_on, infl_rate, infl_mode, updated_label FROM rfas_settings WHERE id = 1').first();
  const changed = !!s.infl_on !== on || s.infl_rate !== rate || s.infl_mode !== mode;
  const st = [db.prepare('UPDATE rfas_settings SET infl_on = ?, infl_rate = ?, infl_mode = ?, updated_label = ?, updated_at = ? WHERE id = 1').bind(on ? 1 : 0, rate, mode, date || s.updated_label, now)];
  if (changed) {
    st.push(db.prepare('INSERT INTO rfas_inflation_history(at, date_label, infl_on, rate, mode, note, actor) VALUES(?,?,?,?,?,?,?)').bind(now, date, on ? 1 : 0, rate, mode, note, pretty(k)));
    st.push(await audit(db, k, 'inflation', null, { from: { on: !!s.infl_on, rate: s.infl_rate, mode: s.infl_mode }, to: { on, rate, mode }, note }));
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

/* ---------- berita lama (data.json): sembunyikan / lepas Hotline ---------- */
async function staticNews(ctx) {
  const D = await getStatic(ctx, '/assets/data/data.json');
  const m = new Map();
  for (const n of D.news || []) m.set(fnv(String(n.date) + '|' + String(n.id && n.id[0])), String((n.id && n.id[0]) || ''));
  return m;
}
async function newsOverride(ctx, db, k, a) {
  const key = String(a.p_key ?? '');
  if (!/^[0-9a-f]{8}$/.test(key)) throw bad('INVALID_KEY');
  const title = (await staticNews(ctx)).get(key);
  if (title === undefined) throw new HttpErr(404, 'NEWS_NOT_FOUND');
  const hidden = a.p_hidden ? 1 : 0, unhot = a.p_unhot ? 1 : 0;
  await db.batch([
    hidden || unhot
      ? db.prepare('INSERT INTO rfas_news_overrides(key, title, hidden, unhot, updated_at, updated_by) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET hidden = excluded.hidden, unhot = excluded.unhot, updated_at = excluded.updated_at, updated_by = excluded.updated_by').bind(key, title.slice(0, 200), hidden, unhot, Date.now(), pretty(k))
      : db.prepare('DELETE FROM rfas_news_overrides WHERE key = ?').bind(key),
    await audit(db, k, 'news_override', key, { title, hidden: !!hidden, unhot: !!unhot })
  ]);
  return null;
}
const publicOverrides = async db => (await db.prepare('SELECT key, hidden, unhot FROM rfas_news_overrides').all()).results.map(r => ({ key: r.key, hidden: !!r.hidden, unhot: !!r.unhot }));

/* ---------- arsip dari dashboard: Dekret, Titah, Peraturan Kekaisaran, Peraturan Menteri ---------- */
const ACATS = ['decree', 'edict', 'imperial', 'ministerial'];
const excerpt = (t, n = 170) => { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…'; };
const archiveItem = r => ({ cat: r.cat, num: r.num, date: r.date_label, file: 'arsip:db-' + r.id, text: [r.body_id, r.body_en || r.body_id],
  id: [r.title_id, excerpt(r.body_id)], en: [r.title_en || r.title_id, excerpt(r.body_en || r.body_id)], dbid: r.id });
const publicArchive = async db => (await db.prepare('SELECT * FROM rfas_archive ORDER BY created_at').all()).results.map(archiveItem);
async function archiveSave(db, k, a) {
  const it = a.p_item && typeof a.p_item === 'object' ? a.p_item : {};
  if (!ACATS.includes(it.cat)) throw bad('INVALID_CATEGORY');
  const f = { num: str(it.num, 40), date_label: str(it.date_label, 40), title_id: str(it.title_id, 300).trim(), title_en: str(it.title_en, 300).trim(), body_id: str(it.body_id, 40000), body_en: str(it.body_en, 40000) };
  if (!f.title_id) throw bad('TITLE_REQUIRED');
  if (!f.body_id.trim()) throw bad('BODY_REQUIRED');
  const now = Date.now();
  if (!it.id) {
    const id = crypto.randomUUID();
    await db.batch([db.prepare('INSERT INTO rfas_archive(id, cat, num, date_label, title_id, title_en, body_id, body_en, created_at, created_by) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .bind(id, it.cat, f.num, f.date_label, f.title_id, f.title_en, f.body_id, f.body_en, now, pretty(k)), await audit(db, k, 'archive_create', id, { cat: it.cat, title: f.title_id })]);
    return id;
  }
  const r = await db.prepare('UPDATE rfas_archive SET cat = ?, num = ?, date_label = ?, title_id = ?, title_en = ?, body_id = ?, body_en = ? WHERE id = ?')
    .bind(it.cat, f.num, f.date_label, f.title_id, f.title_en, f.body_id, f.body_en, String(it.id)).run();
  if (!r.meta.changes) throw new HttpErr(404, 'ARCHIVE_NOT_FOUND');
  await (await audit(db, k, 'archive_update', String(it.id), { cat: it.cat, title: f.title_id })).run();
  return String(it.id);
}
async function archiveDelete(db, k, a) {
  const id = String(a.p_id ?? '');
  const cur = await db.prepare('SELECT title_id FROM rfas_archive WHERE id = ?').bind(id).first();
  if (!cur) throw new HttpErr(404, 'ARCHIVE_NOT_FOUND');
  await db.batch([db.prepare('DELETE FROM rfas_archive WHERE id = ?').bind(id), await audit(db, k, 'archive_delete', id, { title: cur.title_id })]);
  return null;
}

/* ---------- komentar berita: maks. 100 karakter, 10 komentar per negara per hari (hari nyata, WIB), tanpa login ---------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function newsKeyOk(ctx, db, key) {
  if (/^[0-9a-f]{8}$/.test(key)) return (await staticNews(ctx)).has(key);
  if (UUID.test(key)) return !!(await db.prepare("SELECT 1 x FROM rfas_news WHERE id = ? AND status = 'published'").bind(key).first());
  return false;
}
const commentCounts = async db => { const o = {}; for (const r of (await db.prepare('SELECT news_key, COUNT(*) n FROM rfas_comments GROUP BY news_key').all()).results) o[r.news_key] = r.n; return o; };
async function commentsList(ctx, db, a) {
  const key = String(a.p_news_key ?? '');
  if (!(await newsKeyOk(ctx, db, key))) throw new HttpErr(404, 'NEWS_NOT_FOUND');
  const names = new Map((await registry(ctx, db)).list.map(c => [c.id, c.name]));
  const total = (await db.prepare('SELECT COUNT(*) n FROM rfas_comments WHERE news_key = ?').bind(key).first()).n;
  const rows = (await db.prepare('SELECT id, country_id, text, at FROM rfas_comments WHERE news_key = ? ORDER BY id DESC LIMIT 100').bind(key).all()).results.reverse();
  return { total, comments: rows.map(r => ({ id: r.id, country_id: r.country_id, country: names.get(r.country_id) || r.country_id, text: r.text, at: r.at })) };
}
async function commentAdd(ctx, db, a) {
  const key = String(a.p_news_key ?? ''), id = String(a.p_country ?? '').trim().toUpperCase();
  const text = String(a.p_text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  const len = Array.from(text).length;
  if (len < 1) throw bad('TEXT_REQUIRED');
  if (len > 100) throw bad('TEXT_TOO_LONG');
  if (!(await newsKeyOk(ctx, db, key))) throw new HttpErr(404, 'NEWS_NOT_FOUND');
  if (!(await activeIds(ctx, db)).has(id)) throw bad('INVALID_COUNTRY');
  const now = Date.now(), day = wibDay(now), ip = await ipHash(ctx.request);
  await db.prepare('DELETE FROM rfas_ratelimit WHERE at < ?').bind(now - 2 * 3600e3).run();
  const lim = await db.prepare("SELECT COUNT(*) n FROM rfas_ratelimit WHERE kind = 'comment' AND ip_hash = ? AND at > ?").bind(ip, now - 3600e3).first();
  if (lim.n >= 30) throw new HttpErr(429, 'TOO_MANY_REQUESTS');
  const today = await db.prepare('SELECT COUNT(*) n FROM rfas_comments WHERE country_id = ? AND day = ?').bind(id, day).first();
  if (today.n >= 10) throw new HttpErr(429, 'DAILY_LIMIT');
  const dup = await db.prepare('SELECT 1 x FROM rfas_comments WHERE news_key = ? AND country_id = ? AND text = ? AND at > ?').bind(key, id, text, now - 600e3).first();
  if (dup) throw new HttpErr(409, 'DUPLICATE');
  await db.batch([db.prepare("INSERT INTO rfas_ratelimit(kind, ip_hash, at) VALUES('comment', ?, ?)").bind(ip, now),
    db.prepare('INSERT INTO rfas_comments(news_key, country_id, text, at, day) VALUES(?,?,?,?,?)').bind(key, id, text, now, day)]);
  const c = await db.prepare('SELECT COUNT(*) n FROM rfas_comments WHERE news_key = ?').bind(key).first();
  return { ok: true, count: c.n, left: 10 - today.n - 1 };
}
async function satNoteDelete(db, k, a) {
  const week = Number(a.p_week), id = String(a.p_id ?? '');
  const cur = Number.isInteger(week) ? await db.prepare('SELECT text FROM rfas_vote_notes WHERE week = ? AND country_id = ?').bind(week, id).first() : null;
  if (!cur) throw new HttpErr(404, 'COMMENT_NOT_FOUND');
  await db.batch([db.prepare('DELETE FROM rfas_vote_notes WHERE week = ? AND country_id = ?').bind(week, id), await audit(db, k, 'sat_comment_delete', id, { text: cur.text })]);
  return null;
}

async function commentDelete(db, k, a) {
  const id = Number(a.p_id);
  const cur = Number.isInteger(id) ? await db.prepare('SELECT country_id, text FROM rfas_comments WHERE id = ?').bind(id).first() : null;
  if (!cur) throw new HttpErr(404, 'COMMENT_NOT_FOUND');
  await db.batch([db.prepare('DELETE FROM rfas_comments WHERE id = ?').bind(id), await audit(db, k, 'comment_delete', String(id), { country: cur.country_id, text: cur.text })]);
  return null;
}
async function commentsRecent(ctx, db) {
  const names = new Map((await registry(ctx, db)).list.map(c => [c.id, c.name])), st = await staticNews(ctx);
  const titles = new Map((await db.prepare('SELECT id, title_id FROM rfas_news').all()).results.map(r => [r.id, r.title_id]));
  return (await db.prepare('SELECT id, news_key, country_id, text, at FROM rfas_comments ORDER BY id DESC LIMIT 100').all()).results
    .map(r => ({ id: r.id, news_key: r.news_key, news_title: st.get(r.news_key) ?? titles.get(r.news_key) ?? '(berita dihapus)', country: names.get(r.country_id) || r.country_id, text: r.text, at: iso(r.at) }));
}

/* ---------- IHSR & Tael ---------- */
async function marketRows(db) { // revisi terbaru tiap periode, urut lama -> baru
  const r = (await db.prepare('SELECT period, data FROM rfas_market WHERE id IN (SELECT MAX(id) FROM rfas_market GROUP BY period) ORDER BY period').all()).results;
  return r.map(x => ({ period: x.period, ...JSON.parse(x.data) }));
}
async function marketSave(db, k, a) {
  const period = String(a.period ?? ''), reason = str(String(a.reason ?? '').trim(), 200);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw bad('PERIOD_INVALID');
  const num = v => { const n = Number(String(v ?? '').trim().replace(',', '.') || NaN); if (!isFinite(n)) throw bad('NUMBER_INVALID'); return n; };
  const lines = (t, len) => String(t ?? '').slice(0, 4000).split('\n').map(x => x.trim()).filter(Boolean).map(x => { const p = x.split('|').map(y => y.trim()); if (p.length !== len || !p[0]) throw bad('LINE_INVALID'); return p; });
  const rows = await marketRows(db), last = rows.at(-1), prev = rows.filter(x => x.period < period).at(-1);
  if (last && period < last.period) throw bad('PERIOD_OLD');
  let data;
  try {
    const companies = lines(a.companies, 7).map(([name, wt, ...f]) => { const [F, I, S, T, P] = f.map(num), s = Engine.stock({ F, I, S, T, P }); return { name, w: num(wt), f: [F, I, S, T, P], r: s.value, review: s.review }; });
    const ren = a.renames && typeof a.renames === 'object' ? a.renames : {};
    const ix = Engine.index(await indexBefore(db, period), companies);
    const inp = { E: num(a.E), Q: num(a.Q), aG: num(a.aG), aS: num(a.aS) };
    const tael = Engine.tael(Engine.base(ix.value, inp.E, inp.Q), inp.aG, inp.aS);
    const currencies = lines(a.currencies, 3).map(([name, K, start]) => { const old = prev && prev.currencies.find(c => c.name === (Object.hasOwn(ren, name) ? ren[name] : name)), x = Engine.fx(old ? old.fx : num(start), tael.value, num(K)); return { name, K: num(K), start: num(start), local: x.local, fx: x.fx }; });
    data = { index: ix.index, change: ix.value, tael: { gold: tael.gold, silver: tael.silver, total: tael.value }, inputs: inp, companies, currencies, review: ix.review || tael.review || companies.some(c => c.review) };
  } catch (e) { if (e instanceof HttpErr) throw e; throw bad(e.message); }
  if (!a.publish) return data;
  if (!reason) throw bad('REASON_REQUIRED');
  if (data.review && !a.override) throw bad('NEEDS_OVERRIDE');
  const coRen = a.coRenames && typeof a.coRenames === 'object' ? a.coRenames : {};
  const same = last && last.period === period ? last : null, moves = [], renames = [];
  const held = (await db.prepare('SELECT DISTINCT company FROM rfas_holdings WHERE qty > 0').all()).results.map(r => r.company);
  if (held.some(h => !data.companies.some(c => (Object.hasOwn(coRen, c.name) ? coRen[c.name] : c.name) === h))) throw bad('HOLDINGS_EXIST');
  for (const c of data.companies) {
    const was = Object.hasOwn(coRen, c.name) ? String(coRen[c.name]) : c.name;
    if (was !== c.name) for (const [t, col] of [['rfas_stock', 'name'], ['rfas_holdings', 'company'], ['rfas_trades', 'company'], ['rfas_dividend', 'name']]) renames.push(db.prepare(`UPDATE ${t} SET ${col} = ? WHERE ${col} = ?`).bind(c.name, was));
    const before = same?.companies.find(x => x.name === was)?.r || 0;
    moves.push(db.prepare('INSERT OR IGNORE INTO rfas_stock(name, price) VALUES(?,?)').bind(c.name, MIN_PRICE),
      db.prepare('UPDATE rfas_stock SET price = max(?, round(price * ?, 2)) WHERE name = ?').bind(MIN_PRICE, (1 + c.r / 100) / (1 + before / 100), c.name));
  }
  await db.batch([...renames, ...moves, db.prepare('INSERT INTO rfas_market(period, at, data) VALUES(?,?,?)').bind(period, Date.now(), JSON.stringify(data)),
    await audit(db, k, 'market_publish', period, { reason, before: last ? last.index : 1000, after: data.index, override: !!a.override })]);
  return data;
}

/* ---------- hadiah mini game: server yang menentukan jumlah, batas, dan mengisi kas ---------- */
const MIN_SEC = { quiz: 15, patrol: 40, orbit: 90, vahala: 45 };   // selesai lebih cepat dari ini = ditolak
const GAME_NAME = { quiz: 'Kuis Requorion', patrol: 'Patroli Perbatasan', orbit: 'Pertahanan Orbit', vahala: 'Pertempuran Vahalaningrad' };
const gameConfig = async db => (await db.prepare('SELECT game, reward, target, max_year FROM rfas_game_config').all()).results;

async function gameStart(ctx, db, a) {
  const id = String(a.country ?? '').trim().toUpperCase(), game = String(a.game ?? '');
  if (!Object.hasOwn(MIN_SEC, game)) throw bad('GAME_INVALID');
  if (!(await activeIds(ctx, db)).has(id)) throw bad('INVALID_COUNTRY');
  const now = Date.now(), ip = await ipHash(ctx.request);
  await db.prepare('DELETE FROM rfas_game_runs WHERE paid IS NULL AND at < ?').bind(now - 2 * 3600e3).run();
  if ((await db.prepare('SELECT COUNT(*) n FROM rfas_game_runs WHERE ip = ? AND at > ?').bind(ip, now - 3600e3).first()).n >= 60) throw new HttpErr(429, 'TOO_MANY_REQUESTS');
  const run = crypto.randomUUID(), year = (await weekInfo(ctx)).year;
  await db.prepare('INSERT INTO rfas_game_runs(id, country_id, game, year, at, ip) VALUES(?,?,?,?,?,?)').bind(run, id, game, year, now, ip).run();
  return { run, config: (await gameConfig(db)).find(c => c.game === game) };
}

async function gameFinish(ctx, db, a) {
  const r = await db.prepare('SELECT * FROM rfas_game_runs WHERE id = ?').bind(String(a.run ?? '')).first();
  if (!r || r.paid !== null) throw bad('RUN_INVALID');
  const now = Date.now(), c = (await gameConfig(db)).find(x => x.game === r.game), score = Number(a.score);
  if (now - r.at < MIN_SEC[r.game] * 1000) throw bad('TOO_FAST');
  if (!(score >= c.target)) throw bad('TARGET_NOT_MET');
  if (!(c.reward > 0)) throw bad('REWARD_OFF');
  const year = (await weekInfo(ctx)).year;
  await settleTreasury(ctx, db);
  if (!(await db.prepare('SELECT 1 x FROM rfas_treasury WHERE country_id = ?').bind(r.country_id).first())) throw bad('TREASURY_NOT_INIT');
  const guard = 'EXISTS(SELECT 1 FROM rfas_game_runs WHERE id = ? AND paid_at = ?)';
  await db.batch([
    db.prepare('UPDATE rfas_game_runs SET paid = ?, paid_at = ?, year = ? WHERE id = ? AND paid IS NULL AND (SELECT COUNT(*) FROM rfas_game_runs WHERE country_id = ? AND game = ? AND year = ? AND paid IS NOT NULL) < ?').bind(c.reward, now, year, r.id, r.country_id, r.game, year, c.max_year),
    db.prepare('UPDATE rfas_treasury SET balance = round(balance + ?, 2), updated_at = ? WHERE country_id = ? AND ' + guard).bind(c.reward, now, r.country_id, r.id, now),
    db.prepare("INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) SELECT ?, country_id, 'income', ?, balance, NULL, ?, 'mini-game' FROM rfas_treasury WHERE country_id = ? AND " + guard).bind(now, c.reward, 'Hadiah game: ' + GAME_NAME[r.game], r.country_id, r.id, now)
  ]);
  const done = await db.prepare('SELECT paid FROM rfas_game_runs WHERE id = ?').bind(r.id).first();
  if (done.paid === null) throw new HttpErr(429, 'REWARD_LIMIT');
  const cash = await db.prepare('SELECT balance FROM rfas_treasury WHERE country_id = ?').bind(r.country_id).first();
  return { reward: done.paid, balance: cash.balance };
}

async function gameConfigSave(db, k, a) {
  const game = String(a.game ?? ''), reward = Number(a.reward), target = Number(a.target), max = Number(a.max_year);
  if (!Object.hasOwn(MIN_SEC, game)) throw bad('GAME_INVALID');
  if (!(reward >= 0 && reward <= 1e6) || !Number.isInteger(target) || target < 1 || !Number.isInteger(max) || max < 0 || max > 100) throw bad('NUMBER_INVALID');
  await db.batch([db.prepare('UPDATE rfas_game_config SET reward = ?, target = ?, max_year = ? WHERE game = ?').bind(money(reward), target, max, game),
    await audit(db, k, 'game_config', game, { reward, target, max_year: max })]);
  return null;
}

/* ---------- jual beli saham (diproses admin) ---------- */
const MIN_PRICE = 20, MAX_LOT = 1000, FEE = 0.01;
/* riwayat IHSR: satu titik untuk setiap data yang dimasukkan (terbitan, revisi, atau transaksi).
   Revisi periode yang sama menggantikan perubahan lamanya, bukan menumpuk. */
async function marketEvents(db) {
  const pubs = (await db.prepare('SELECT period, at, data FROM rfas_market ORDER BY id').all()).results;
  const trades = (await db.prepare('SELECT at, factor FROM rfas_trades ORDER BY id').all()).results;
  const ev = [...pubs.map(r => ({ at: r.at, period: r.period, f: 1 + JSON.parse(r.data).change / 100 })), ...trades.map(t => ({ at: t.at, f: t.factor }))].sort((a, b) => a.at - b.at);
  const applied = new Map(); let v = 1000;
  return ev.map(x => {
    if (x.period) { v *= x.f / (applied.get(x.period) || 1); applied.set(x.period, x.f); } else v *= x.factor ?? x.f;
    return { at: x.at, v: money(v) };
  });
}
async function indexBefore(db, period) { // nilai indeks tepat sebelum periode ini pertama kali terbit
  const f = await db.prepare('SELECT MIN(at) at FROM rfas_market WHERE period = ?').bind(period).first();
  const ev = (await marketEvents(db)).filter(x => f.at === null || x.at < f.at);
  return ev.length ? ev.at(-1).v : 1000;
}
const companiesNow = async db => (await marketRows(db)).at(-1)?.companies || [];

async function stockState(ctx, db) {
  const names = new Map((await registry(ctx, db)).list.map(s => [s.id, s.name]));
  const prices = new Map((await db.prepare('SELECT name, price FROM rfas_stock').all()).results.map(r => [r.name, r.price]));
  const named = q => q.results.map(({ country_id, ...r }) => ({ country_id, country: names.get(country_id) || country_id, ...r }));
  const div = new Map((await db.prepare('SELECT name, rate FROM rfas_dividend').all()).results.map(r => [r.name, r.rate]));
  return {
    chart: await marketEvents(db),
    stocks: (await companiesNow(db)).map(c => ({ name: c.name, price: prices.get(c.name) ?? MIN_PRICE, dividend: div.get(c.name) || 0 })),
    holdings: named(await db.prepare('SELECT country_id, company, qty FROM rfas_holdings WHERE qty > 0 ORDER BY company, qty DESC').all()),
    trades: named(await db.prepare('SELECT country_id, at, company, side, qty, price, total FROM rfas_trades ORDER BY id DESC LIMIT 50').all())
  };
}

async function priceSave(db, k, a) {
  const name = String(a.company ?? ''), price = money(Number(a.price));
  if (!(await companiesNow(db)).some(c => c.name === name)) throw bad('COMPANY_INVALID');
  if (!(price >= MIN_PRICE && price <= 1e9)) throw bad('PRICE_MIN');
  await db.batch([db.prepare('INSERT INTO rfas_stock(name, price) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET price = excluded.price').bind(name, price), await audit(db, k, 'stock_price', name, { price })]);
  return null;
}

async function trade(ctx, db, k, a) {
  const id = String(a.country ?? '').trim().toUpperCase(), name = String(a.company ?? ''), side = a.side === 'sell' ? 'sell' : 'buy', qty = Number(a.qty);
  if (!(await activeIds(ctx, db)).has(id)) throw bad('INVALID_COUNTRY');
  const co = (await companiesNow(db)).find(c => c.name === name);
  if (!co) throw bad('COMPANY_INVALID');
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_LOT) throw bad('QTY_INVALID');
  await settleTreasury(ctx, db);
  const cash = await db.prepare('SELECT balance FROM rfas_treasury WHERE country_id = ?').bind(id).first();
  if (!cash) throw bad('TREASURY_NOT_INIT');
  const held = (await db.prepare('SELECT qty FROM rfas_holdings WHERE country_id = ? AND company = ?').bind(id, name).first())?.qty || 0;
  const next = side === 'buy' ? held + qty : held - qty;
  if (next > MAX_LOT) throw bad('LOT_LIMIT');
  if (next < 0) throw bad('NOT_ENOUGH_SHARES');
  /* 100 lembar menggeser harga 1%; transaksi dieksekusi di harga tengah agar tidak bisa untung dari memompa harga sendiri */
  const old = (await db.prepare('SELECT price FROM rfas_stock WHERE name = ?').bind(name).first())?.price ?? MIN_PRICE;
  const move = (side === 'buy' ? 1 : -1) * qty / 10000, price = Math.max(MIN_PRICE, money(old * (1 + move))), exec = money((old + price) / 2);
  const total = money(exec * qty * (side === 'buy' ? 1 + FEE : 1 - FEE)), delta = side === 'buy' ? -total : total;
  if (cash.balance + delta < 0) throw bad('INSUFFICIENT_FUNDS');
  const factor = 1 + (co.w / 100) * (price / old - 1), now = Date.now();
  const out = { side, qty, company: name, exec, total, price, held: next, balance: money(cash.balance + delta) };
  if (!a.publish) return out;
  await db.batch([
    db.prepare('UPDATE rfas_treasury SET balance = round(balance + ?, 2), updated_at = ? WHERE country_id = ?').bind(delta, now, id),
    db.prepare('INSERT INTO rfas_treasury_log(at, country_id, kind, amount, balance_after, year, note, actor) SELECT ?, country_id, ?, ?, balance, NULL, ?, ? FROM rfas_treasury WHERE country_id = ?').bind(now, side === 'buy' ? 'spend' : 'income', total, (side === 'buy' ? 'Beli ' : 'Jual ') + qty + ' lembar ' + name, pretty(k), id),
    db.prepare('INSERT INTO rfas_holdings(country_id, company, qty) VALUES(?,?,?) ON CONFLICT(country_id, company) DO UPDATE SET qty = excluded.qty').bind(id, name, next),
    db.prepare('INSERT INTO rfas_stock(name, price) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET price = excluded.price').bind(name, price),
    db.prepare('INSERT INTO rfas_trades(at, country_id, company, side, qty, price, total, factor, actor) VALUES(?,?,?,?,?,?,?,?,?)').bind(now, id, name, side, qty, exec, total, factor, pretty(k)),
    await audit(db, k, 'stock_trade', id, out)
  ]);
  return out;
}

/* ---------- berita dari anggota: kode pribadi, hanya bisa menambah dan membaca; hapus tetap milik admin ---------- */
async function memberAuth(ctx, db, code) {
  const ip = await ipHash(ctx.request), now = Date.now();
  await db.prepare('DELETE FROM rfas_ratelimit WHERE at < ?').bind(now - 2 * 3600e3).run();
  if ((await db.prepare("SELECT COUNT(*) n FROM rfas_ratelimit WHERE kind = 'code_fail' AND ip_hash = ? AND at > ?").bind(ip, now - 15 * 60e3).first()).n >= 8) throw new HttpErr(429, 'TOO_MANY_REQUESTS');
  const m = await db.prepare('SELECT code_hash, name FROM rfas_member_codes WHERE code_hash = ? AND active = 1').bind(await sha256hex(norm(code))).first();
  if (!m) { await db.prepare("INSERT INTO rfas_ratelimit(kind, ip_hash, at) VALUES('code_fail', ?, ?)").bind(ip, now).run(); throw new HttpErr(403, 'CODE_INVALID'); }
  return m;
}

async function memberNews(ctx, db, a) {
  const m = await memberAuth(ctx, db, a.code);
  const news = (await db.prepare("SELECT cat, country, date_label, title_id, body_id, author FROM rfas_news WHERE status = 'published' ORDER BY COALESCE(published_at, created_at) DESC LIMIT 60").all()).results;
  return { name: m.name, news, countries: (await registry(ctx, db)).list.filter(s => s.status === 'active').map(s => s.name).sort() };
}

async function memberNewsAdd(ctx, db, a) {
  const m = await memberAuth(ctx, db, a.code), now = Date.now();
  const title = str(String(a.title ?? '').trim(), 300), body = str(String(a.body ?? '').trim(), 8000), country = str(a.country, 120);
  if (!title) throw bad('TITLE_REQUIRED');
  if (!body) throw bad('BODY_REQUIRED');
  if (!CATS.includes(a.cat)) throw bad('INVALID_CATEGORY');
  if (country && !(await registry(ctx, db)).list.some(s => s.name === country)) throw bad('INVALID_COUNTRY');
  const by = 'member:' + m.code_hash.slice(0, 12);
  if ((await db.prepare('SELECT COUNT(*) n FROM rfas_news WHERE created_by = ? AND created_at > ?').bind(by, now - 864e5).first()).n >= 10) throw new HttpErr(429, 'DAILY_LIMIT');
  if (await db.prepare('SELECT 1 x FROM rfas_news WHERE title_id = ? AND body_id = ?').bind(title, body).first()) throw new HttpErr(409, 'DUPLICATE');
  const date = new Date(now).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric' });
  const id = crypto.randomUUID();
  await db.prepare("INSERT INTO rfas_news(id, status, featured, cat, country, date_label, title_id, body_id, author, created_at, updated_at, published_at, created_by, updated_by) VALUES(?,'published',0,?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, a.cat, country, date, title, body, m.name, now, now, now, by, by).run();
  return { id };
}

async function memberCodeAdd(db, k, a) {
  const name = str(String(a.name ?? '').trim(), 60);
  if (!name) throw bad('NAME_REQUIRED');
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const code = 'RQN-' + [...crypto.getRandomValues(new Uint8Array(8))].map(b => abc[b % 32]).join('');
  await db.batch([db.prepare('INSERT INTO rfas_member_codes(code_hash, name, created_at) VALUES(?,?,?)').bind(await sha256hex(code), name, Date.now()), await audit(db, k, 'member_code_add', name)]);
  return { code };
}
const memberCodeList = async db => (await db.prepare('SELECT code_hash id, name, created_at FROM rfas_member_codes WHERE active = 1 ORDER BY created_at').all()).results;
async function memberCodeRevoke(db, k, a) {
  await db.batch([db.prepare('UPDATE rfas_member_codes SET active = 0 WHERE code_hash = ?').bind(String(a.id ?? '')), await audit(db, k, 'member_code_revoke', String(a.id ?? '').slice(0, 12))]);
  return null;
}

/* ---------- peta fungsi ---------- */
const PUBLIC = {
  rfas_game_config: (c, db) => gameConfig(db),
  rfas_game_start: (c, db, a) => gameStart(c, db, a),
  rfas_game_finish: (c, db, a) => gameFinish(c, db, a),
  rfas_stock_state: (c, db) => stockState(c, db),
  rfas_member_news: (c, db, a) => memberNews(c, db, a),
  rfas_member_news_add: (c, db, a) => memberNewsAdd(c, db, a),
  rfas_loans: (c, db) => loanList(c, db),
  rfas_market: (c, db) => marketRows(db),
  rfas_public_economy: (c, db) => publicEconomy(c, db),
  rfas_public_news: (c, db) => publicNews(db),
  rfas_public_countries: (c, db) => publicCountries(db),
  rfas_public_media: (c, db) => publicMedia(db),
  rfas_public_site: async (c, db) => { const [news, countries, media, overrides, archive, commentCounts_] = await Promise.all([publicNews(db), publicCountries(db), publicMedia(db), publicOverrides(db), publicArchive(db), commentCounts(db)]); return { news, countries, media, overrides, archive, commentCounts: commentCounts_ }; },
  rfas_comments_list: (c, db, a) => commentsList(c, db, a),
  rfas_comment_add: (c, db, a) => commentAdd(c, db, a),
  rfas_sat_status: (c, db) => satStatus(c, db),
  rfas_sat_vote: (c, db, a) => satVote(c, db, a),
  rfas_login: (c, db, a) => login(c, db, a)
};
const ADMIN = {
  rfas_game_config_save: (c, db, k, a) => gameConfigSave(db, k, a),
  rfas_dividend_save: (c, db, k, a) => dividendSave(c, db, k, a),
  rfas_stock_price: (c, db, k, a) => priceSave(db, k, a),
  rfas_stock_trade: (c, db, k, a) => trade(c, db, k, a),
  rfas_member_code_add: (c, db, k, a) => memberCodeAdd(db, k, a),
  rfas_member_code_list: (c, db) => memberCodeList(db),
  rfas_member_code_revoke: (c, db, k, a) => memberCodeRevoke(db, k, a),
  rfas_loan_save: (c, db, k, a) => loanSave(c, db, k, a),
  rfas_market_save: (c, db, k, a) => marketSave(db, k, a),
  rfas_logout: async (c, db, k, a) => { await db.prepare('DELETE FROM rfas_sessions WHERE token_hash = ?').bind(await sha256hex(String(a.p_token ?? ''))).run(); return null; },
  rfas_admin_load: (c, db, k) => adminLoad(c, db, k),
  rfas_set_inflation: (c, db, k, a) => setInflation(db, k, a),
  rfas_set_assessment: (c, db, k, a) => setAssessment(c, db, k, a),
  rfas_treasury_init: (c, db, k, a) => treasuryInit(c, db, k, a),
  rfas_treasury_spend: (c, db, k, a) => treasurySpend(c, db, k, a),
  rfas_treasury_log: (c, db, k, a) => treasuryLog(db, a),
  rfas_treasury_add: (c, db, k, a) => treasuryAdd(c, db, k, a),
  rfas_inflation_delete: (c, db, k, a) => inflationDelete(db, k, a),
  rfas_news_override: (c, db, k, a) => newsOverride(c, db, k, a),
  rfas_archive_save: (c, db, k, a) => archiveSave(db, k, a),
  rfas_archive_delete: (c, db, k, a) => archiveDelete(db, k, a),
  rfas_comment_delete: (c, db, k, a) => commentDelete(db, k, a),
  rfas_satnote_delete: (c, db, k, a) => satNoteDelete(db, k, a),
  rfas_media_update: (c, db, k, a) => mediaUpdate(c, db, k, a),
  rfas_media_delete: (c, db, k, a) => mediaDelete(db, k, a),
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
  async scheduled(event, env, ectx) { ectx.waitUntil(ensureSchema(env.DB).then(() => settleTreasury({ env, request: null }, env.DB))); },
  async fetch(request, env, ectx) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/') || path.startsWith('/media/')) await ensureSchema(env.DB);
    try {
      if (path === '/api/media') return await mediaUpload({ request, env }, request, env);
      const mm = path.match(/^\/media\/([0-9a-f-]{36})$/);
      if (mm) {
        if (request.method !== 'GET' && request.method !== 'HEAD') return json({ message: 'METHOD_NOT_ALLOWED' }, 405);
        return await mediaServe(ectx || {}, request, env, mm[1]);
      }
    } catch (e) {
      if (e instanceof HttpErr) return json({ message: e.message }, e.status);
      return json({ message: 'SERVER_ERROR' }, 500);
    }
    const m = path.match(/^\/api\/rpc\/([A-Za-z0-9_]+)\/?$/);
    if (!m) return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return json({ message: 'METHOD_NOT_ALLOWED' }, 405);
    return onRequestPost({ request, env, params: { fn: m[1] } });
  }
};

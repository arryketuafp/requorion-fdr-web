/* Migrasi otomatis v7 -> v8 (isi sama dengan d1/migrate_v8.sql). Berjalan sekali, saat Worker pertama kali dipakai.
   D1 batch bersifat transaksi: bila satu perintah gagal, semuanya dibatalkan. */
const STATEMENTS = [
 "ALTER TABLE rfas_settings ADD COLUMN infl_mode TEXT NOT NULL DEFAULT 'inflation'",
 "ALTER TABLE rfas_inflation_history ADD COLUMN mode TEXT NOT NULL DEFAULT 'inflation'",
 "ALTER TABLE rfas_countries ADD COLUMN seq INTEGER",
 "UPDATE rfas_countries SET seq = CAST(substr(id, -3) AS INTEGER) WHERE seq IS NULL",
 "CREATE UNIQUE INDEX IF NOT EXISTS rfas_countries_seq ON rfas_countries (div, seq)",
 "UPDATE rfas_settings SET model = '{\"indicators\":[{\"id\":\"industry\",\"vgood\":22,\"good\":15,\"bad\":-10,\"vbad\":-18},{\"id\":\"trade\",\"vgood\":18,\"good\":12,\"bad\":-10,\"vbad\":-18},{\"id\":\"infra\",\"vgood\":15,\"good\":10,\"bad\":-8,\"vbad\":-14},{\"id\":\"hr\",\"vgood\":12,\"good\":8,\"bad\":-7,\"vbad\":-12},{\"id\":\"stability\",\"vgood\":8,\"good\":5,\"bad\":-10,\"vbad\":-18},{\"id\":\"external\",\"vgood\":15,\"good\":10,\"bad\":-15,\"vbad\":-25}],\"health\":{\"base\":70,\"adjWeight\":0.5,\"inflationWeight\":0.5},\"bands\":[{\"min\":80,\"id\":\"prosperity\",\"color\":\"#2FBF71\"},{\"min\":60,\"id\":\"stable\",\"color\":\"#9AD14F\"},{\"min\":40,\"id\":\"warning\",\"color\":\"#E6C229\"},{\"min\":20,\"id\":\"recession\",\"color\":\"#F28C28\"},{\"min\":0,\"id\":\"depression\",\"color\":\"#D63B3B\"}]}' WHERE id = 1",
 "CREATE TABLE rfas_assessments_new (country_id TEXT PRIMARY KEY CHECK (length(country_id) = 11 AND country_id GLOB 'RQ-*'), industry TEXT NOT NULL DEFAULT 'normal' CHECK (industry IN ('vgood','good','normal','bad','vbad')), trade TEXT NOT NULL DEFAULT 'normal' CHECK (trade IN ('vgood','good','normal','bad','vbad')), infra TEXT NOT NULL DEFAULT 'normal' CHECK (infra IN ('vgood','good','normal','bad','vbad')), hr TEXT NOT NULL DEFAULT 'normal' CHECK (hr IN ('vgood','good','normal','bad','vbad')), stability TEXT NOT NULL DEFAULT 'normal' CHECK (stability IN ('vgood','good','normal','bad','vbad')), ext TEXT NOT NULL DEFAULT 'normal' CHECK (ext IN ('vgood','good','normal','bad','vbad')), note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 500), updated_at INTEGER NOT NULL DEFAULT (strftime('%s','now') * 1000), updated_by TEXT)",
 "INSERT INTO rfas_assessments_new (country_id, industry, trade, infra, hr, stability, ext, note, updated_at, updated_by) SELECT country_id, industry, trade, infra, hr, stability, ext, note, updated_at, updated_by FROM rfas_assessments",
 "DROP TABLE rfas_assessments",
 "ALTER TABLE rfas_assessments_new RENAME TO rfas_assessments",
 "CREATE TABLE IF NOT EXISTS rfas_treasury (country_id TEXT PRIMARY KEY CHECK (length(country_id) = 11 AND country_id GLOB 'RQ-*'), balance REAL NOT NULL CHECK (balance >= 0), last_year INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS rfas_treasury_log (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, country_id TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('init','income','spend')), amount REAL NOT NULL, balance_after REAL NOT NULL, year INTEGER, note TEXT NOT NULL DEFAULT '', actor TEXT)",
 "CREATE INDEX IF NOT EXISTS rfas_treasury_log_c ON rfas_treasury_log (country_id, id)",
 "CREATE UNIQUE INDEX IF NOT EXISTS rfas_treasury_income_once ON rfas_treasury_log (country_id, year) WHERE kind = 'income'",
 "CREATE TABLE IF NOT EXISTS rfas_news_overrides (key TEXT PRIMARY KEY CHECK (length(key) = 8), title TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0, unhot INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, updated_by TEXT)",
 "CREATE TABLE IF NOT EXISTS rfas_archive (id TEXT PRIMARY KEY, cat TEXT NOT NULL CHECK (cat IN ('decree','edict','imperial','ministerial')), num TEXT NOT NULL DEFAULT '', date_label TEXT NOT NULL DEFAULT '', title_id TEXT NOT NULL DEFAULT '', title_en TEXT NOT NULL DEFAULT '', body_id TEXT NOT NULL DEFAULT '', body_en TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, created_by TEXT)",
 "CREATE TABLE IF NOT EXISTS rfas_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, news_key TEXT NOT NULL, country_id TEXT NOT NULL, text TEXT NOT NULL CHECK (length(text) <= 100), at INTEGER NOT NULL, day TEXT NOT NULL)",
 "CREATE INDEX IF NOT EXISTS rfas_comments_news ON rfas_comments (news_key, id)",
 "CREATE INDEX IF NOT EXISTS rfas_comments_day ON rfas_comments (country_id, day)"
];

const SAT_NOTES = 'CREATE TABLE IF NOT EXISTS rfas_vote_notes (week INTEGER NOT NULL, country_id TEXT NOT NULL, text TEXT NOT NULL CHECK (length(text) <= 50), at INTEGER NOT NULL, PRIMARY KEY (week, country_id))';

const MARKET = 'CREATE TABLE IF NOT EXISTS rfas_market (id INTEGER PRIMARY KEY AUTOINCREMENT, period TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL)';

const LOANS = ["CREATE TABLE IF NOT EXISTS rfas_loans (id INTEGER PRIMARY KEY AUTOINCREMENT, country_id TEXT NOT NULL, principal REAL NOT NULL, rate REAL NOT NULL, tenor INTEGER NOT NULL, rating TEXT NOT NULL, annual REAL NOT NULL, outstanding REAL NOT NULL, arrears REAL NOT NULL, status TEXT NOT NULL, last_year INTEGER NOT NULL, at INTEGER NOT NULL)", "CREATE UNIQUE INDEX IF NOT EXISTS rfas_loans_one ON rfas_loans(country_id) WHERE status <> 'Repaid'"];

const GAMES = [
 "CREATE TABLE IF NOT EXISTS rfas_game_config (game TEXT PRIMARY KEY, reward REAL NOT NULL, target INTEGER NOT NULL, max_year INTEGER NOT NULL)",
 "INSERT OR IGNORE INTO rfas_game_config VALUES('quiz',50,8,3),('patrol',75,1000,3),('orbit',150,10,3),('vahala',250,1,3)",
 "CREATE TABLE IF NOT EXISTS rfas_game_runs (id TEXT PRIMARY KEY, country_id TEXT NOT NULL, game TEXT NOT NULL, year INTEGER NOT NULL, at INTEGER NOT NULL, ip TEXT NOT NULL, paid REAL, paid_at INTEGER)",
 "CREATE INDEX IF NOT EXISTS rfas_game_runs_c ON rfas_game_runs (country_id, game, year)"
];

const STOCKS = [
  "CREATE TABLE IF NOT EXISTS rfas_dividend (name TEXT PRIMARY KEY, rate REAL NOT NULL, last_year INTEGER NOT NULL)",
 "CREATE TABLE IF NOT EXISTS rfas_stock (name TEXT PRIMARY KEY, price REAL NOT NULL)",
 "CREATE TABLE IF NOT EXISTS rfas_holdings (country_id TEXT NOT NULL, company TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty >= 0 AND qty <= 1000), PRIMARY KEY (country_id, company))",
 "CREATE TABLE IF NOT EXISTS rfas_trades (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, country_id TEXT NOT NULL, company TEXT NOT NULL, side TEXT NOT NULL, qty INTEGER NOT NULL, price REAL NOT NULL, total REAL NOT NULL, factor REAL NOT NULL, actor TEXT)"
];

const MEMBERS = [
 "CREATE TABLE IF NOT EXISTS rfas_member_codes (code_hash TEXT PRIMARY KEY, name TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)"
];

let done = false;
const state = async db => (await db.prepare("SELECT (SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'rfas_settings') AS t, (SELECT COUNT(*) FROM pragma_table_info('rfas_settings') WHERE name = 'infl_mode') AS c").first());

export async function ensureSchema(db) {
  if (done || !db) return;
  try {
    const s = await state(db);
    if (!s.t) return;                       // database kosong: pakai d1/schema.sql
    if (!s.c) await db.batch(STATEMENTS.map(q => db.prepare(q)));
    await db.prepare(SAT_NOTES).run(); await db.prepare(MARKET).run(); for (const q of [...LOANS, ...GAMES, ...STOCKS, ...MEMBERS]) await db.prepare(q).run();      // komentar suara kepuasan
    done = true;
  } catch (e) {
    try { if ((await state(db)).c) { await db.prepare(SAT_NOTES).run(); await db.prepare(MARKET).run(); for (const q of [...LOANS, ...GAMES, ...STOCKS]) await db.prepare(q).run(); done = true; return; } } catch (x) { /* dicoba lagi pada permintaan berikutnya */ }
    console.error('MIGRATION_FAILED', e && e.message);
  }
}

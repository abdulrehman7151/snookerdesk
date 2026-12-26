// SnookerDesk data layer — relational schema (TiDB/MySQL in production,
// node:sqlite locally when DATABASE_URL is absent, same portable SQL subset).
// Legacy single-row JSON (snooker_state) is backed up, then migrated once
// into the relational tables on first request. Original table is kept.
import crypto from 'crypto';

export const uuid = () => crypto.randomUUID();
export const now = () => Date.now();
const isMysql = () => !!(process.env.DATABASE_URL || process.env.TIDB_HOST);
export const usingTiDB = isMysql;

let backend = null; // {kind:'mysql'|'sqlite', pool?, db?, mutex}
let readyPromise = null;

function mysqlConfig() {
  if (process.env.DATABASE_URL) {
    const u = new URL(process.env.DATABASE_URL);
    return {
      host: u.hostname, port: +(u.port || 4000),
      user: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.replace(/^\//, '')) || 'snookerdesk',
      ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
      connectionLimit: 5, waitForConnections: true, queueLimit: 50,
      enableKeepAlive: true, connectTimeout: 10000,
    };
  }
  return {
    host: process.env.TIDB_HOST, port: +(process.env.TIDB_PORT || 4000),
    user: process.env.TIDB_USER, password: process.env.TIDB_PASSWORD,
    database: process.env.TIDB_DATABASE || 'snookerdesk',
    ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
    connectionLimit: 5, waitForConnections: true, queueLimit: 50,
    enableKeepAlive: true, connectTimeout: 10000,
  };
}

async function initBackend() {
  if (backend) return backend;
  if (isMysql()) {
    const mysql = (await import('mysql2/promise')).default;
    backend = { kind: 'mysql', pool: mysql.createPool(mysqlConfig()) };
  } else {
    if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_SQLITE) {
      throw new Error('DATABASE_URL is required in production');
    }
    const { DatabaseSync } = await import('node:sqlite');
    const path = process.env.SQLITE_PATH || ':memory:';
    const db = new DatabaseSync(path);
    db.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
    backend = { kind: 'sqlite', db, queue: Promise.resolve() };
  }
  return backend;
}

// Run fn(q) where q(sql, params) -> rows array (SELECT) or {affectedRows, insertId}
export async function withDb(fn) {
  const b = await initBackend();
  if (b.kind === 'mysql') {
    const q = async (sql, params = []) => {
      const [rows] = await b.pool.query(sql, params);
      return rows;
    };
    return fn(q, b);
  }
  // sqlite: serialize all access on the single connection
  let release;
  const prev = b.queue;
  b.queue = new Promise(r => (release = r));
  await prev;
  try {
    const q = async (sql, params = []) => {
      const stmt = b.db.prepare(sql);
      if (/^\s*(SELECT|WITH|PRAGMA)/i.test(sql)) return stmt.all(...params);
      const r = stmt.run(...params);
      return { affectedRows: Number(r.changes), insertId: Number(r.lastInsertRowid) };
    };
    return await fn(q, b);
  } finally { release(); }
}

export async function tx(fn) {
  return withDb(async (q, b) => {
    if (b.kind === 'mysql') {
      const conn = await b.pool.getConnection();
      const cq = async (sql, params = []) => (await conn.query(sql, params))[0];
      try {
        await conn.beginTransaction();
        const out = await fn(cq, b);
        await conn.commit();
        return out;
      } catch (e) { try { await conn.rollback(); } catch {} throw e; }
      finally { conn.release(); }
    }
    await q('BEGIN IMMEDIATE');
    try { const out = await fn(q, b); await q('COMMIT'); return out; }
    catch (e) { try { await q('ROLLBACK'); } catch {} throw e; }
  });
}

export const forUpdate = () => (isMysql() ? ' FOR UPDATE' : '');

// ---------- schema ----------
function ddl(kind) {
  const cat = kind === 'mysql' ? "CONCAT(club_id,':',table_id)" : "club_id || ':' || table_id";
  const gen = (expr) => kind === 'mysql'
    ? `VARCHAR(160) GENERATED ALWAYS AS (${expr}) STORED`
    : `TEXT GENERATED ALWAYS AS (${expr}) STORED`;
  return [
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      version INT PRIMARY KEY, applied_at BIGINT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS clubs (
      id VARCHAR(64) PRIMARY KEY, slug VARCHAR(120) NOT NULL UNIQUE,
      shop_name VARCHAR(120) NOT NULL, owner_name VARCHAR(120) NOT NULL,
      phone VARCHAR(32) NOT NULL DEFAULT '', city VARCHAR(80) NOT NULL DEFAULT '',
      address VARCHAR(255) NOT NULL DEFAULT '', rate_per_hour INT NOT NULL DEFAULT 300,
      pay_bank VARCHAR(80) NOT NULL DEFAULT '', pay_account_title VARCHAR(120) NOT NULL DEFAULT '',
      pay_account_number VARCHAR(64) NOT NULL DEFAULT '', pay_note VARCHAR(255) NOT NULL DEFAULT '',
      is_demo INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL,
      name VARCHAR(120) NOT NULL, role VARCHAR(20) NOT NULL DEFAULT 'owner',
      failed_logins INT NOT NULL DEFAULT 0, locked_until BIGINT NULL,
      last_login_at BIGINT NULL, created_at BIGINT NOT NULL,
      FOREIGN KEY (club_id) REFERENCES clubs(id))`,
    `CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash VARCHAR(64) PRIMARY KEY, user_id VARCHAR(64) NOT NULL,
      club_id VARCHAR(64) NOT NULL, expires_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL, ip_hash VARCHAR(64) NULL, user_agent VARCHAR(255) NULL,
      FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (club_id) REFERENCES clubs(id))`,
    `CREATE TABLE IF NOT EXISTS club_tables (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NOT NULL,
      legacy_id VARCHAR(64) NOT NULL, name VARCHAR(80) NOT NULL,
      rate_per_hour INT NOT NULL DEFAULT 300, sort_order INT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL, UNIQUE (club_id, legacy_id),
      FOREIGN KEY (club_id) REFERENCES clubs(id))`,
    `CREATE TABLE IF NOT EXISTS canteen_items (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NOT NULL,
      legacy_id VARCHAR(64) NOT NULL, name VARCHAR(80) NOT NULL,
      price INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL,
      UNIQUE (club_id, legacy_id), FOREIGN KEY (club_id) REFERENCES clubs(id))`,
    `CREATE TABLE IF NOT EXISTS members (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NOT NULL,
      legacy_id VARCHAR(64) NOT NULL, name VARCHAR(120) NOT NULL,
      phone VARCHAR(32) NOT NULL DEFAULT '', balance INT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL, UNIQUE (club_id, legacy_id),
      FOREIGN KEY (club_id) REFERENCES clubs(id))`,
    `CREATE TABLE IF NOT EXISTS game_sessions (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NOT NULL,
      legacy_id VARCHAR(64) NOT NULL, table_id VARCHAR(64) NULL,
      player_name VARCHAR(80) NOT NULL DEFAULT 'Player',
      started_at BIGINT NOT NULL, ended_at BIGINT NULL, paused_at BIGINT NULL,
      paused_total_ms BIGINT NOT NULL DEFAULT 0, bill_id VARCHAR(64) NULL,
      active_key ${gen(`CASE WHEN ended_at IS NULL THEN ${cat} ELSE NULL END`)},
      UNIQUE (club_id, legacy_id), UNIQUE (active_key),
      FOREIGN KEY (club_id) REFERENCES clubs(id), FOREIGN KEY (table_id) REFERENCES club_tables(id))`,
    `CREATE TABLE IF NOT EXISTS session_items (
      id VARCHAR(64) PRIMARY KEY, session_id VARCHAR(64) NOT NULL,
      item_id VARCHAR(64) NULL, name VARCHAR(80) NOT NULL,
      price INT NOT NULL, qty INT NOT NULL, UNIQUE (session_id, name, price),
      FOREIGN KEY (session_id) REFERENCES game_sessions(id))`,
    `CREATE TABLE IF NOT EXISTS bills (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NOT NULL,
      legacy_id VARCHAR(64) NOT NULL, table_id VARCHAR(64) NULL,
      table_name VARCHAR(80) NULL, player_name VARCHAR(80) NOT NULL DEFAULT 'Player',
      started_at BIGINT NULL, minutes INT NOT NULL DEFAULT 0,
      effective_ms BIGINT NOT NULL DEFAULT 0, paused_total_ms BIGINT NOT NULL DEFAULT 0,
      table_amount INT NOT NULL DEFAULT 0, rate_per_hour INT NOT NULL DEFAULT 300,
      canteen_total INT NOT NULL DEFAULT 0, discount INT NOT NULL DEFAULT 0,
      total INT NOT NULL DEFAULT 0, ended_at BIGINT NOT NULL,
      status VARCHAR(16) NOT NULL DEFAULT 'pending', paid INT NOT NULL DEFAULT 0,
      member_id VARCHAR(64) NULL, member_name VARCHAR(120) NULL,
      pay_method VARCHAR(16) NULL, settled_at BIGINT NULL, edited_at BIGINT NULL,
      pending_key ${gen(`CASE WHEN status = 'pending' AND table_id IS NOT NULL THEN ${cat} ELSE NULL END`)},
      UNIQUE (club_id, legacy_id), UNIQUE (pending_key),
      FOREIGN KEY (club_id) REFERENCES clubs(id), FOREIGN KEY (table_id) REFERENCES club_tables(id),
      FOREIGN KEY (member_id) REFERENCES members(id))`,
    `CREATE TABLE IF NOT EXISTS bill_items (
      id VARCHAR(64) PRIMARY KEY, bill_id VARCHAR(64) NOT NULL,
      item_id VARCHAR(64) NULL, name VARCHAR(80) NOT NULL,
      price INT NOT NULL, qty INT NOT NULL,
      FOREIGN KEY (bill_id) REFERENCES bills(id))`,
    `CREATE TABLE IF NOT EXISTS audit_log (
      id VARCHAR(64) PRIMARY KEY, club_id VARCHAR(64) NULL, user_id VARCHAR(64) NULL,
      action VARCHAR(64) NOT NULL, entity VARCHAR(32) NULL, entity_id VARCHAR(64) NULL,
      before_json TEXT NULL, after_json TEXT NULL, ip_hash VARCHAR(64) NULL,
      created_at BIGINT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS rate_limits (
      key_hash VARCHAR(64) PRIMARY KEY, window_start BIGINT NOT NULL,
      count INT NOT NULL DEFAULT 0)`,
  ];
}

const INDEXES = [
  'CREATE INDEX idx_users_club ON users(club_id)',
  'CREATE INDEX idx_sessions_club ON game_sessions(club_id, ended_at)',
  'CREATE INDEX idx_bills_club ON bills(club_id, ended_at)',
  'CREATE INDEX idx_bill_items_bill ON bill_items(bill_id)',
  'CREATE INDEX idx_session_items_session ON session_items(session_id)',
  'CREATE INDEX idx_members_club ON members(club_id)',
  'CREATE INDEX idx_items_club ON canteen_items(club_id)',
  'CREATE INDEX idx_tables_club ON club_tables(club_id, sort_order)',
  'CREATE INDEX idx_audit_club ON audit_log(club_id, created_at)',
  'CREATE INDEX idx_auth_expires ON auth_sessions(expires_at)',
];

async function createSchema(q, kind) {
  for (const sql of ddl(kind)) {
    try { await q(sql); }
    catch (e) {
      // TiDB deployments without FK support: retry without FK clauses.
      if (/foreign key/i.test(e.message || '')) {
        const stripped = sql.replace(/,\s*FOREIGN KEY \([^)]+\) REFERENCES [a-z_]+\([a-z_]+\)/gi, '');
        await q(stripped);
      } else throw e;
    }
  }
  for (const sql of INDEXES) { try { await q(sql); } catch { /* exists */ } }
}

// ---------- legacy JSON -> relational migration (idempotent) ----------
async function migrateLegacy(q, kind) {
  const done = await q('SELECT version FROM schema_migrations WHERE version=2');
  if (done.length) return;
  let legacy = null;
  try {
    const rows = await q('SELECT data FROM snooker_state WHERE id=1');
    if (rows[0]?.data) legacy = JSON.parse(rows[0].data);
  } catch { /* no legacy table (fresh install) */ }
  if (legacy) {
    // Backup copy before touching anything; original snooker_state is also kept.
    try { await q('CREATE TABLE IF NOT EXISTS snooker_state_backup_20261226 AS SELECT * FROM snooker_state'); } catch {}
  }
  const existing = await q('SELECT COUNT(*) AS c FROM clubs');
  if (legacy && Number(existing[0].c) === 0) {
    const t = now();
    const tableId = new Map(); // clubId:legacyTableId -> uuid
    const memberId = new Map(), itemId = new Map(), sessionId = new Map(), billId = new Map();
    for (const c of legacy.clubs || []) {
      await q(`INSERT INTO clubs (id,slug,shop_name,owner_name,phone,city,address,rate_per_hour,pay_bank,pay_account_title,pay_account_number,pay_note,is_demo,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [c.id, c.slug, c.shopName || 'Club', c.ownerName || '', c.phone || '', String(c.city ?? ''),
         c.address || '', c.ratePerHour || 300, c.payBank || '', c.payAccountTitle || '',
         c.payAccountNumber || '', c.payNote || '', c.email === 'demo@snooker.club' ? 1 : 0,
         c.createdAt || t, t]);
      await q(`INSERT INTO users (id,club_id,email,password_hash,name,role,created_at) VALUES (?,?,?,?,?,'owner',?)`,
        [uuid(), c.id, String(c.email || '').toLowerCase(), c.password || '', c.ownerName || '', c.createdAt || t]);
      let sort = 0;
      for (const tb of c.tables || []) {
        const idv = uuid(); tableId.set(c.id + ':' + tb.id, idv);
        await q(`INSERT INTO club_tables (id,club_id,legacy_id,name,rate_per_hour,sort_order,created_at) VALUES (?,?,?,?,?,?,?)`,
          [idv, c.id, tb.id, tb.name || 'Table', tb.ratePerHour || c.ratePerHour || 300, sort++, t]);
      }
    }
    for (const i of legacy.items || []) {
      const idv = uuid(); itemId.set(i.clubId + ':' + i.id, idv);
      await q(`INSERT INTO canteen_items (id,club_id,legacy_id,name,price,created_at) VALUES (?,?,?,?,?,?)`,
        [idv, i.clubId, i.id, i.name, i.price || 0, t]);
    }
    for (const m of legacy.members || []) {
      const idv = uuid(); memberId.set(m.clubId + ':' + m.id, idv);
      await q(`INSERT INTO members (id,club_id,legacy_id,name,phone,balance,created_at) VALUES (?,?,?,?,?,?,?)`,
        [idv, m.clubId, m.id, m.name, m.phone || '', m.balance || 0, t]);
    }
    for (const b of legacy.bills || []) { const idv = uuid(); billId.set(b.clubId + ':' + b.id, idv); }
    for (const s of legacy.sessions || []) {
      const idv = uuid(); sessionId.set(s.clubId + ':' + s.id, idv);
      await q(`INSERT INTO game_sessions (id,club_id,legacy_id,table_id,player_name,started_at,ended_at,paused_at,paused_total_ms,bill_id)
        VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [idv, s.clubId, s.id, tableId.get(s.clubId + ':' + s.tableId) || null, s.player || 'Player',
         s.startedAt, s.endedAt || null, s.pausedAt || null, s.pausedTotalMs || 0,
         s.billId ? billId.get(s.clubId + ':' + s.billId) || null : null]);
      for (const c of s.canteen || []) {
        await q(`INSERT INTO session_items (id,session_id,item_id,name,price,qty) VALUES (?,?,?,?,?,?)`,
          [uuid(), idv, c.itemId ? itemId.get(s.clubId + ':' + c.itemId) || null : null, c.name, c.price, c.qty]);
      }
    }
    for (const b of legacy.bills || []) {
      const idv = billId.get(b.clubId + ':' + b.id);
      const status = b.status || (b.paid ? 'paid' : 'khata');
      await q(`INSERT INTO bills (id,club_id,legacy_id,table_id,table_name,player_name,started_at,minutes,effective_ms,paused_total_ms,table_amount,rate_per_hour,canteen_total,discount,total,ended_at,status,paid,member_id,member_name,pay_method,settled_at,edited_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [idv, b.clubId, b.id, tableId.get(b.clubId + ':' + b.tableId) || null, b.table || null,
         b.player || 'Player', b.startedAt || null, b.minutes || 0, b.effectiveMs || 0,
         b.pausedTotalMs || 0, b.tableAmount || 0, b.ratePerHour || 300, b.canteenTotal || 0,
         b.discount || 0, b.total || 0, b.endedAt, status, b.paid ? 1 : 0,
         b.memberId ? memberId.get(b.clubId + ':' + b.memberId) || null : null,
         b.memberName || null, b.payMethod || null, b.settledAt || null, b.editedAt || null]);
      for (const c of b.canteen || []) {
        await q(`INSERT INTO bill_items (id,bill_id,item_id,name,price,qty) VALUES (?,?,?,?,?,?)`,
          [uuid(), idv, c.itemId ? itemId.get(b.clubId + ':' + c.itemId) || null : null, c.name, c.price, c.qty]);
      }
      for (const e of b.edits || []) {
        await q(`INSERT INTO audit_log (id,club_id,action,entity,entity_id,before_json,after_json,created_at)
          VALUES (?,?,'bill.edit.legacy','bill',?,?,?,?)`,
          [uuid(), b.clubId, b.id, JSON.stringify(e.before || {}),
           JSON.stringify({ ...(e.after || {}), note: e.note || '' }), e.at || t]);
      }
    }
    await q(`INSERT INTO audit_log (id,action,after_json,created_at) VALUES (?,'migration.legacy_json_v2',?,?)`,
      [uuid(), JSON.stringify({ clubs: (legacy.clubs || []).length, bills: (legacy.bills || []).length,
        sessions: (legacy.sessions || []).length, members: (legacy.members || []).length }), t]);
  }
  await q('INSERT INTO schema_migrations (version, applied_at) VALUES (2, ?)', [now()]);
}

export function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const b = await initBackend();
      await withDb(async (q) => {
        if (b.kind === 'mysql') {
          const lock = await q("SELECT GET_LOCK('snookerdesk_migrate', 30) AS got");
          if (!Number(lock[0]?.got)) throw new Error('migration lock timeout');
          try { await createSchema(q, b.kind); await migrateLegacy(q, b.kind); }
          finally { await q("SELECT RELEASE_LOCK('snookerdesk_migrate')"); }
        } else {
          await createSchema(q, b.kind);
          await migrateLegacy(q, b.kind);
        }
      });
    })().catch(e => { readyPromise = null; throw e; });
  }
  return readyPromise;
}

export async function audit(q, { clubId = null, userId = null, action, entity = null, entityId = null, before = null, after = null, ipHash = null }) {
  await q(`INSERT INTO audit_log (id,club_id,user_id,action,entity,entity_id,before_json,after_json,ip_hash,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`,
    [uuid(), clubId, userId, action, entity, entityId,
     before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, ipHash, now()]);
}

// Fixed-window rate limit stored in DB (works across serverless instances).
// Returns true if allowed.
export async function rateLimit(q, key, limit, windowMs) {
  const keyHash = crypto.createHash('sha256').update(key).digest('hex');
  const t = now();
  const rows = await q('SELECT window_start, count FROM rate_limits WHERE key_hash=?' + forUpdate(), [keyHash]);
  if (!rows.length) {
    await q('INSERT INTO rate_limits (key_hash, window_start, count) VALUES (?,?,1)', [keyHash, t]);
    return true;
  }
  const r = rows[0];
  if (t - Number(r.window_start) >= windowMs) {
    await q('UPDATE rate_limits SET window_start=?, count=1 WHERE key_hash=?', [t, keyHash]);
    return true;
  }
  if (Number(r.count) >= limit) return false;
  await q('UPDATE rate_limits SET count=count+1 WHERE key_hash=?', [keyHash]);
  return true;
}

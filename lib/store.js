import crypto from 'crypto';

const seed = () => ({ clubs: [], sessions: [], bills: [], members: [], items: [] });
let mem = globalThis.__snooker || (globalThis.__snooker = seed());
let pool = null, loaded = false;

function dbConfig() {
  if (process.env.DATABASE_URL) return { uri: process.env.DATABASE_URL };
  if (process.env.TIDB_HOST) return { host: process.env.TIDB_HOST, port: +(process.env.TIDB_PORT || 4000), user: process.env.TIDB_USER, password: process.env.TIDB_PASSWORD, database: process.env.TIDB_DATABASE || 'snooker', ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } };
  return null;
}
export const usingTiDB = () => !!dbConfig();

async function load() {
  const cfg = dbConfig();
  if (!cfg || loaded) return;
  const mysql = (await import('mysql2/promise')).default;
  pool = cfg.uri ? mysql.createPool(cfg.uri + (cfg.uri.includes('?') ? '&' : '?') + 'ssl={"rejectUnauthorized":true}') : mysql.createPool(cfg);
  await pool.query('CREATE TABLE IF NOT EXISTS snooker_state (id INT PRIMARY KEY, data LONGTEXT)');
  const [rows] = await pool.query('SELECT data FROM snooker_state WHERE id=1');
  if (rows[0]) { mem = JSON.parse(rows[0].data); globalThis.__snooker = mem; }
  loaded = true;
}
async function save() {
  if (!pool) return;
  await pool.query('INSERT INTO snooker_state (id,data) VALUES (1,?) ON DUPLICATE KEY UPDATE data=VALUES(data)', [JSON.stringify(mem)]);
}
export async function db() { await load(); return mem; }
export async function persist() { await save(); }
export const id = () => crypto.randomUUID().slice(0, 8);
export const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) => salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
export const verify = (pw, stored) => { const [salt, h] = stored.split(':'); return crypto.timingSafeEqual(Buffer.from(h, 'hex'), crypto.scryptSync(pw, salt, 32)); };
const secret = () => process.env.SESSION_SECRET || 'snooker-demo-secret-change-me';
export const sign = (clubId) => clubId + '.' + crypto.createHmac('sha256', secret()).update(clubId).digest('hex');
export const unsign = (token) => { if (!token) return null; const [clubId, sig] = token.split('.'); return sig === crypto.createHmac('sha256', secret()).update(clubId).digest('hex') ? clubId : null; };

export function clubView(state, club) {
  const now = Date.now();
  const tables = club.tables.map(t => {
    const s = state.sessions.find(x => x.clubId === club.id && x.tableId === t.id && !x.endedAt);
    const tableBills = state.bills.filter(b => b.clubId === club.id && b.tableId === t.id);
    const pendingBill = tableBills.find(b => (b.status || (b.paid ? 'paid' : 'khata')) === 'pending') || null;
    const lastBill = tableBills.slice().sort((a,b)=>b.endedAt-a.endedAt)[0] || null;
    return { ...t, pendingBill, lastBill: (!s && lastBill && now - lastBill.endedAt < 30*60000) ? lastBill : null,
      session: s ? (() => { const eff = Math.max(0, (s.pausedAt || now) - s.startedAt - (s.pausedTotalMs || 0)); return { ...s, paused: !!s.pausedAt, pausedAt: s.pausedAt || null, pausedTotalMs: s.pausedTotalMs || 0, effectiveMs: eff, elapsedMin: Math.floor(eff / 60000), amount: Math.round((eff / 3600000) * (t.ratePerHour || club.ratePerHour)) }; })() : null };
  });
  const bills = state.bills.filter(b => b.clubId === club.id).map(b=>({status:b.paid?'paid':'khata',...b})).slice().reverse();
  const today = new Date().toDateString();
  return {
    club: { id: club.id, slug: club.slug, shopName: club.shopName, ownerName: club.ownerName, phone: club.phone, email: club.email, city: club.city, address: club.address, ratePerHour: club.ratePerHour, payBank: club.payBank || '', payAccountTitle: club.payAccountTitle || '', payAccountNumber: club.payAccountNumber || '', payNote: club.payNote || '' },
    sessions: state.sessions.filter(x => x.clubId === club.id),
    tables, bills,
    members: state.members.filter(m => m.clubId === club.id),
    items: state.items.filter(i => i.clubId === club.id),
    stats: {
      live: tables.filter(t => t.session).length,
      todayRevenue: bills.filter(b => new Date(b.endedAt).toDateString() === today && b.paid).reduce((a, b) => a + b.total, 0),
      khataTotal: state.members.filter(m => m.clubId === club.id).reduce((a, m) => a + m.balance, 0),
    }
  };
}

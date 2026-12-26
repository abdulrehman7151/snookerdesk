// E2E: legacy JSON migration + full flow + tenant isolation + security checks.
// Run: node tests/e2e.mjs   (starts Next on :3210 with a temp sqlite DB)
import { DatabaseSync } from 'node:sqlite';
import crypto from 'crypto';
import { spawn } from 'child_process';
import fs from 'fs';

const DB = '/tmp/snooker-e2e.db';
for (const f of [DB, DB + '-wal', DB + '-shm']) try { fs.unlinkSync(f); } catch {}
const legacyHash = (pw) => { const s = crypto.randomBytes(16).toString('hex');
  return s + ':' + crypto.scryptSync(pw, s, 32).toString('hex'); };
const t0 = Date.now() - 86400000;
const legacy = {
  clubs: [
    { id: 'demo0001', slug: 'demo-snooker-club-7b76', ownerName: 'Demo Owner', phone: '0300-0000000',
      email: 'demo@snooker.club', password: legacyHash('demo1234'), shopName: 'Demo Snooker Club',
      city: 'Pakistan', address: '', ratePerHour: 300, payBank: '', payAccountTitle: '',
      payAccountNumber: '', payNote: '', createdAt: t0,
      tables: [1,2,3,4,5,6,7].map(i => ({ id: 't' + i, name: 'Table ' + i, ratePerHour: 300 })) },
    { id: 'mani0001', slug: 'mani-snoker-9eee', ownerName: 'mani', phone: '03157151700',
      email: 'abdulrehmaan7151@gmail.com', password: legacyHash('mani-pass-123'), shopName: 'mani snoker',
      city: '167', address: 'test address', ratePerHour: 300, payBank: 'Easypaisa',
      payAccountTitle: 'Abdul Rehman', payAccountNumber: '03001234567', payNote: 'screenshot bhejo',
      createdAt: t0, tables: [1,2,3,4].map(i => ({ id: 't' + i, name: 'Table ' + i, ratePerHour: 300 })) },
  ],
  items: [{ id: 'item0001', clubId: 'mani0001', name: 'Chai', price: 80 },
          { id: 'item0002', clubId: 'mani0001', name: 'Cold Drink', price: 120 }],
  members: [{ id: 'memb0001', clubId: 'mani0001', name: 'mani', phone: '03157151700', balance: 150 }],
  sessions: [],
  bills: [
    { id: 'bill0001', clubId: 'mani0001', tableId: 't1', table: 'Table 1', player: 'mani',
      startedAt: t0, minutes: 60, effectiveMs: 3600000, tableAmount: 300, ratePerHour: 300,
      canteen: [], canteenTotal: 0, discount: 0, total: 300, endedAt: t0 + 3600000,
      status: 'paid', paid: true, memberId: null, memberName: null, payMethod: 'cash', settledAt: t0 + 3600000 },
    { id: 'bill0002', clubId: 'mani0001', tableId: 't3', table: 'Table 3', player: 'Usman',
      startedAt: t0, minutes: 30, effectiveMs: 1800000, tableAmount: 150, ratePerHour: 300,
      canteen: [{ itemId: 'item0001', name: 'Chai', price: 80, qty: 1 }], canteenTotal: 80,
      discount: 0, total: 230, endedAt: t0 + 1800000, status: 'khata', paid: false,
      memberId: 'memb0001', memberName: 'mani', payMethod: 'khata', settledAt: t0 + 1800000, edits: [] },
  ],
};
const seed = new DatabaseSync(DB);
seed.exec('CREATE TABLE snooker_state (id INT PRIMARY KEY, data TEXT)');
seed.prepare('INSERT INTO snooker_state VALUES (1, ?)').run(JSON.stringify(legacy));
seed.close();

const srv = spawn('npx', ['next', 'start', '-p', '3210'], {
  cwd: new URL('..', import.meta.url).pathname,
  env: { ...process.env, SQLITE_PATH: DB, ALLOW_SQLITE: '1', SESSION_SECRET: 'test-secret' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = ''; srv.stdout.on('data', d => log += d); srv.stderr.on('data', d => log += d);
const B = 'http://localhost:3210';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : ' ' + extra}`); };
async function waitUp() { for (let i = 0; i < 60; i++) {
  try { const r = await fetch(B + '/api'); if (r.status) return; } catch {}
  await new Promise(r => setTimeout(r, 500)); } throw new Error('server not up\n' + log); }
function client() {
  let cookie = '';
  return {
    async post(body, headers = {}) {
      const r = await fetch(B + '/api', { method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie, ...headers }, body: JSON.stringify(body) });
      const sc = r.headers.get('set-cookie');
      if (sc) cookie = sc.split(';')[0];
      return { status: r.status, j: await r.json().catch(() => ({})), headers: r.headers };
    },
    async get(path = '/api') {
      const r = await fetch(B + path, { headers: { cookie } });
      return { status: r.status, j: await r.json().catch(() => ({})), headers: r.headers };
    },
    cookie: () => cookie,
  };
}

try {
  await waitUp();
  const mani = client(), other = client(), anon = client();

  // migration preserved data + legacy password still works
  let r = await mani.post({ action: 'login', email: 'abdulrehmaan7151@gmail.com', password: 'mani-pass-123' });
  ok('legacy login after migration', r.status === 200, JSON.stringify(r.j));
  ok('4 tables preserved', r.j.tables?.length === 4);
  ok('2 bills preserved', r.j.bills?.length === 2, JSON.stringify(r.j.bills?.length));
  ok('khata balance preserved', r.j.members?.[0]?.balance === 150);
  ok('pay details preserved', r.j.club?.payAccountNumber === '03001234567');
  ok('session cookie httpOnly', /httponly/i.test(r.headers.get('set-cookie') || ''));
  ok('no password in view', !JSON.stringify(r.j).includes('password'));

  // wrong password + validation
  r = await anon.post({ action: 'login', email: 'abdulrehmaan7151@gmail.com', password: 'wrong' });
  ok('wrong password 401', r.status === 401);
  r = await anon.post({ action: 'signup', ownerName: 'X', phone: '03001234567', email: 'bad', password: 'short', shopName: 'S', city: 'C' });
  ok('signup validation', r.status === 400);
  r = await anon.post({ action: 'login', email: 'x@y.com', password: 'z' }, { origin: 'https://evil.example' });
  ok('cross-origin POST blocked', r.status === 403);

  // full flow: start -> canteen -> pause/resume -> endBill -> edit -> khata settle
  r = await mani.post({ action: 'start', tableId: 't1', player: 'Ali' });
  const sess = r.j.tables.find(t => t.id === 't1').session;
  ok('admin start game', !!sess);
  r = await mani.post({ action: 'start', tableId: 't1', player: 'Dup' });
  ok('double start blocked', r.status === 400);
  const chai = r.j?.items?.find(i => i.name === 'Chai') || (await mani.get()).j.items.find(i => i.name === 'Chai');
  r = await mani.post({ action: 'addCanteen', sessionId: sess.id, itemId: chai.id, qty: 2 });
  ok('canteen added', r.j.tables.find(t => t.id === 't1').session.canteen[0]?.qty === 2);
  r = await mani.post({ action: 'pause', sessionId: sess.id });
  ok('pause', r.j.tables.find(t => t.id === 't1').session.paused === true);
  r = await mani.post({ action: 'resume', sessionId: sess.id });
  ok('resume', r.j.tables.find(t => t.id === 't1').session.paused === false);
  r = await mani.post({ action: 'endBill', sessionId: sess.id });
  const bill = r.j.bills.find(b => b.id === r.j.lastBillId);
  ok('pending bill made', bill?.status === 'pending' && bill.canteenTotal === 160, JSON.stringify(bill));
  r = await mani.post({ action: 'editBill', billId: bill.id, minutes: 60, tableAmount: 300, discount: 60, note: 'test', canteen: bill.canteen });
  const edited = r.j.bills.find(b => b.id === bill.id);
  ok('bill edit + audit', edited.total === 400 && edited.edits.length === 1, JSON.stringify(edited));
  r = await mani.post({ action: 'settleBill', billId: bill.id, pay: 'khata', newMemberName: 'Bilal', newMemberPhone: '03009998877' });
  ok('khata settle', r.j.bills.find(b => b.id === bill.id).status === 'khata' &&
    r.j.members.find(m => m.name === 'Bilal')?.balance === 400);
  r = await mani.post({ action: 'settleBill', billId: bill.id, pay: 'cash' });
  ok('double settle blocked', r.status === 400);

  // undo flow
  r = await mani.post({ action: 'start', tableId: 't2', player: 'Undo' });
  const s2 = r.j.tables.find(t => t.id === 't2').session;
  r = await mani.post({ action: 'endBill', sessionId: s2.id });
  r = await mani.post({ action: 'undoBill', billId: r.j.lastBillId });
  ok('undo resumes game', !!r.j.tables.find(t => t.id === 't2').session);

  // public QR view minimization + public start
  r = await anon.get('/api?club=mani-snoker-9eee');
  ok('public view no email/phone/members', r.status === 200 && !r.j.club.email && !r.j.club.phone && !r.j.members && !r.j.bills);
  ok('public view has pay details for bill', r.j.club.payAccountNumber === '03001234567');
  r = await anon.post({ action: 'start', slug: 'mani-snoker-9eee', tableId: 't4', player: 'QR Player' });
  ok('QR public start', r.status === 200 && !!r.j.tables.find(t => t.id === 't4').session);
  ok('public start response minimized', !r.j.members && !r.j.club.email);

  // tenant isolation: new club cannot touch mani data
  r = await other.post({ action: 'signup', ownerName: 'Other', phone: '03001112223',
    email: 'other@example.com', password: 'other-pass-123', shopName: 'Other Club', city: 'Lahore' });
  ok('signup new club', r.status === 200 && r.j.tables.length === 4);
  r = await other.post({ action: 'settleBill', billId: bill.id, pay: 'cash' });
  ok('cross-tenant bill blocked', r.status === 404);
  r = await other.post({ action: 'payKhata', memberId: 'memb0001', amount: 150 });
  ok('cross-tenant member blocked', r.status === 404);
  r = await other.get();
  ok('other club isolated data', r.j.bills.length === 0 && r.j.members.length === 0);

  // demo still works, isolated
  const demo = client();
  r = await demo.post({ action: 'demo' });
  ok('demo login', r.status === 200 && r.j.tables.length === 7);

  // headers
  const h = await fetch(B + '/');
  ok('security headers', h.headers.get('x-frame-options') === 'DENY' &&
    (h.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'") &&
    h.headers.get('x-content-type-options') === 'nosniff');

  // logout invalidates server session
  await mani.post({ action: 'logout' });
  r = await mani.get();
  ok('logout kills session', r.status === 401);

  // rate limit: repeated failed logins get 429
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await anon.post({ action: 'login', email: 'nobody@example.com', password: 'x' })).status;
  ok('login rate limited 429', last === 429, String(last));

  // DB-level checks: backup + relational tables + hashed session/password
  const db = new DatabaseSync(DB, { readOnly: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x => x.name);
  ok('relational tables exist', ['clubs','users','auth_sessions','club_tables','game_sessions','bills','bill_items','members','canteen_items','audit_log','rate_limits'].every(t => tables.includes(t)), tables.join(','));
  ok('legacy backup table exists', tables.includes('snooker_state_backup_20261226') && tables.includes('snooker_state'));
  const counts = Object.fromEntries(['clubs','users','club_tables','bills','members'].map(t =>
    [t, db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c]));
  ok('row counts', counts.clubs === 3 && counts.users === 3 && counts.bills === 3, JSON.stringify(counts));
  const u = db.prepare("SELECT password_hash FROM users WHERE email='abdulrehmaan7151@gmail.com'").get();
  ok('password rehashed to scrypt params', u.password_hash.startsWith('scrypt$16384$'));
  const sessRows = db.prepare('SELECT token_hash FROM auth_sessions').all();
  ok('session tokens hashed at rest', sessRows.every(s => /^[a-f0-9]{64}$/.test(s.token_hash)));
  const audits = db.prepare('SELECT COUNT(*) c FROM audit_log').get().c;
  ok('audit log written', audits >= 5, String(audits));
  db.close();
} finally {
  srv.kill('SIGTERM');
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

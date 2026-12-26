import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ensureReady, withDb, tx, audit, rateLimit, uuid, now, forUpdate, usingTiDB } from '../../lib/db';
import { buildView, clubRow } from '../../lib/view';
import {
  hashPassword, verifyPassword, needsRehash, dummyVerify,
  newSessionToken, tokenHash, ipHash, clientIp, fail, str, email, phone, intIn, idStr,
} from '../../lib/security';

export const dynamic = 'force-dynamic';
const SESSION_DAYS = 30;
const json = (o, s = 200) => NextResponse.json(o, { status: s, headers: { 'Cache-Control': 'no-store' } });

function setSessionCookie(res, token) {
  res.cookies.set('club', token, {
    httpOnly: true, path: '/', maxAge: SESSION_DAYS * 86400,
    sameSite: 'lax', secure: process.env.NODE_ENV === 'production',
  });
}
async function createSession(q, user, req) {
  const token = newSessionToken();
  await q(`INSERT INTO auth_sessions (token_hash,user_id,club_id,expires_at,created_at,ip_hash,user_agent)
    VALUES (?,?,?,?,?,?,?)`,
    [tokenHash(token), user.id, user.club_id, now() + SESSION_DAYS * 86400000, now(),
     ipHash(clientIp(req)), String(req.headers.get('user-agent') || '').slice(0, 255)]);
  return token;
}
async function auth(q) {
  const token = (await cookies()).get('club')?.value;
  if (!token || token.length > 200) return null;
  const rows = await q(`SELECT s.user_id, s.expires_at, u.email, u.role,
      c.id, c.slug, c.shop_name, c.owner_name, c.phone, c.city, c.address,
      c.rate_per_hour, c.pay_bank, c.pay_account_title, c.pay_account_number, c.pay_note, c.is_demo
    FROM auth_sessions s JOIN users u ON u.id=s.user_id JOIN clubs c ON c.id=s.club_id
    WHERE s.token_hash=?`, [tokenHash(token)]);
  const s = rows[0];
  if (!s) return null;
  if (Number(s.expires_at) < now()) {
    await q('DELETE FROM auth_sessions WHERE token_hash=?', [tokenHash(token)]);
    return null;
  }
  return { userId: s.user_id, email: s.email, role: s.role, club: s };
}

async function createClub(q, d, { isDemo = false } = {}) {
  const clubId = uuid(), userId = uuid(), t = now();
  const base = d.shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'club';
  const slug = `${base}-${uuid().slice(0, 4)}`;
  await q(`INSERT INTO clubs (id,slug,shop_name,owner_name,phone,city,address,rate_per_hour,is_demo,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [clubId, slug, d.shopName, d.ownerName, d.phone, d.city, d.address || '', 300, isDemo ? 1 : 0, t, t]);
  await q(`INSERT INTO users (id,club_id,email,password_hash,name,role,created_at) VALUES (?,?,?,?,?,'owner',?)`,
    [userId, clubId, d.email, hashPassword(d.password), d.ownerName, t]);
  for (let i = 1; i <= 4; i++) {
    await q(`INSERT INTO club_tables (id,club_id,legacy_id,name,rate_per_hour,sort_order,created_at)
      VALUES (?,?,?,?,300,?,?)`, [uuid(), clubId, 't' + i, 'Table ' + i, i, t]);
  }
  for (const [name, price] of [['Chai', 80], ['Cold Drink', 120], ['Biscuits', 60], ['Chips', 100]]) {
    const idv = uuid();
    await q(`INSERT INTO canteen_items (id,club_id,legacy_id,name,price,created_at) VALUES (?,?,?,?,?,?)`,
      [idv, clubId, idv, name, price, t]);
  }
  return { club: await clubRow(q, clubId), user: { id: userId, club_id: clubId } };
}

const findTable = async (q, clubId, legacyId) =>
  (await q('SELECT * FROM club_tables WHERE club_id=? AND legacy_id=?', [clubId, legacyId]))[0] || null;
const findSession = async (q, clubId, legacyId, activeOnly = true) =>
  (await q(`SELECT * FROM game_sessions WHERE club_id=? AND legacy_id=?${activeOnly ? ' AND ended_at IS NULL' : ''}${forUpdate()}`,
    [clubId, legacyId]))[0] || null;
const findBill = async (q, clubId, legacyId) =>
  (await q(`SELECT * FROM bills WHERE club_id=? AND legacy_id=?${forUpdate()}`, [clubId, legacyId]))[0] || null;

async function settleBill(q, club, bill, d, ipH, userId) {
  if (bill.status !== 'pending') fail(400, 'Bill pehle hi settle ho chuka hai');
  if (d.pay === 'khata') {
    let member = null;
    if (d.memberId) {
      member = (await q('SELECT * FROM members WHERE club_id=? AND legacy_id=?' + forUpdate(),
        [club.id, idStr(d.memberId, 'Member')]))[0] || null;
      if (!member) fail(404, 'Member not found');
    } else if (typeof d.newMemberName === 'string' && d.newMemberName.trim()) {
      const idv = uuid();
      await q(`INSERT INTO members (id,club_id,legacy_id,name,phone,balance,created_at) VALUES (?,?,?,?,?,0,?)`,
        [idv, club.id, idv, str(d.newMemberName, { field: 'Member name', max: 120, required: true }),
         phone(d.newMemberPhone), now()]);
      member = (await q('SELECT * FROM members WHERE id=?', [idv]))[0];
    }
    if (!member) fail(400, 'Khata ke liye member choose karo ya naya member banao');
    await q('UPDATE members SET balance=balance+? WHERE id=?', [Number(bill.total), member.id]);
    await q(`UPDATE bills SET status='khata', paid=0, pay_method='khata', member_id=?, member_name=?, settled_at=? WHERE id=?`,
      [member.id, member.name, now(), bill.id]);
  } else if (d.pay === 'cash' || d.pay === undefined) {
    await q(`UPDATE bills SET status='paid', paid=1, pay_method='cash', settled_at=? WHERE id=?`, [now(), bill.id]);
  } else fail(400, 'Payment type ghalat hai');
  await audit(q, { clubId: club.id, userId, action: 'bill.settle', entity: 'bill',
    entityId: bill.legacy_id, after: { pay: d.pay || 'cash', total: Number(bill.total) }, ipHash: ipH });
}

export async function GET(req) {
  try {
    await ensureReady();
    const slug = new URL(req.url).searchParams.get('club');
    return await withDb(async (q) => {
      if (slug) {
        if (slug.length > 120 || !/^[a-z0-9-]+$/.test(slug)) return json({ error: 'Club not found' }, 404);
        const club = (await q('SELECT * FROM clubs WHERE slug=?', [slug]))[0];
        if (!club) return json({ error: 'Club not found' }, 404);
        return json(await buildView(q, club, { publicView: true }));
      }
      const a = await auth(q);
      if (!a) return json({ error: 'Not logged in', tidb: usingTiDB() }, 401);
      return json({ ...(await buildView(q, a.club)), tidb: usingTiDB() });
    });
  } catch (e) { return handleErr(e); }
}

function handleErr(e) {
  if (e?.expose) return json({ error: e.message }, e.status || 400);
  if (/duplicate|unique/i.test(e?.message || '')) return json({ error: 'Ye pehle se mojood hai / table busy hai' }, 409);
  console.error('api error:', e?.message);
  return json({ error: 'Server error, dobara try karo' }, 500);
}

export async function POST(req) {
  try {
    // CSRF: same-origin only (browsers always send Origin on POST fetch)
    const origin = req.headers.get('origin'), host = req.headers.get('host');
    if (origin && host && new URL(origin).host !== host) return json({ error: 'Forbidden' }, 403);
    if (!(req.headers.get('content-type') || '').includes('application/json')) {
      return json({ error: 'JSON required' }, 415);
    }
    const raw = await req.text();
    if (raw.length > 65536) return json({ error: 'Request bohat bari hai' }, 413);
    let d; try { d = JSON.parse(raw); } catch { return json({ error: 'Ghalat JSON' }, 400); }
    if (!d || typeof d !== 'object' || typeof d.action !== 'string') return json({ error: 'Action missing' }, 400);

    await ensureReady();
    const ip = clientIp(req), ipH = ipHash(ip);

    // ---- public / auth actions (rate limited) ----
    // Exposed errors (wrong password etc.) must COMMIT: rate-limit counters
    // and failed-login lockout writes happen before the failure is returned.
    const txCommitOnExpose = (fn) => tx(async (q) => {
      try { return await fn(q); }
      catch (e) { if (e?.expose) return json({ error: e.message }, e.status || 400); throw e; }
    });
    if (d.action === 'signup' || d.action === 'login' || d.action === 'demo') {
      return await txCommitOnExpose(async (q) => {
        if (d.action === 'signup') {
          if (!(await rateLimit(q, `signup:${ip}`, 5, 3600000))) fail(429, 'Bohat zyada try, thodi dair baad');
          const v = {
            ownerName: str(d.ownerName, { field: 'Owner name', max: 120, required: true }),
            phone: phone(d.phone, true), email: email(d.email),
            password: str(d.password, { field: 'Password', max: 128, required: true }),
            shopName: str(d.shopName, { field: 'Shop name', max: 120, required: true }),
            city: str(d.city, { field: 'City', max: 80, required: true }),
            address: str(d.address, { field: 'Address', max: 255 }),
          };
          if (v.password.length < 8) fail(400, 'Password kam se kam 8 characters ka rakho');
          const exists = await q('SELECT id FROM users WHERE email=?', [v.email]);
          if (exists.length) fail(400, 'Email already registered. Login instead.');
          const { club, user } = await createClub(q, v);
          await audit(q, { clubId: club.id, userId: user.id, action: 'club.signup', ipHash: ipH });
          const res = json(await buildView(q, club));
          setSessionCookie(res, await createSession(q, user, req));
          return res;
        }
        if (d.action === 'demo') {
          if (!(await rateLimit(q, `demo:${ip}`, 30, 3600000))) fail(429, 'Bohat zyada try, thodi dair baad');
          let user = (await q(`SELECT u.* FROM users u JOIN clubs c ON c.id=u.club_id
            WHERE u.email='demo@snooker.club' AND c.is_demo=1`))[0];
          if (!user) {
            const made = await createClub(q, { ownerName: 'Demo Owner', phone: '0300-0000000',
              email: 'demo@snooker.club', password: uuid(), shopName: 'Demo Snooker Club', city: 'Pakistan' },
              { isDemo: true });
            user = made.user;
          }
          const club = await clubRow(q, user.club_id);
          const res = json(await buildView(q, club));
          setSessionCookie(res, await createSession(q, user, req));
          return res;
        }
        // login
        const em = email(d.email);
        const pw = typeof d.password === 'string' ? d.password.slice(0, 128) : '';
        if (!(await rateLimit(q, `login:${ip}:${em}`, 10, 900000))) fail(429, 'Bohat zyada galat try, 15 minute baad try karo');
        const user = (await q('SELECT * FROM users WHERE email=?' + forUpdate(), [em]))[0];
        if (!user) { dummyVerify(pw); fail(401, 'Wrong email or password'); }
        if (user.locked_until && Number(user.locked_until) > now()) fail(429, 'Account thodi dair ke liye lock hai, baad mein try karo');
        if (!verifyPassword(pw, user.password_hash)) {
          const fails = Number(user.failed_logins || 0) + 1;
          await q('UPDATE users SET failed_logins=?, locked_until=? WHERE id=?',
            [fails, fails >= 8 ? now() + 900000 : null, user.id]);
          fail(401, 'Wrong email or password');
        }
        await q('UPDATE users SET failed_logins=0, locked_until=NULL, last_login_at=? WHERE id=?', [now(), user.id]);
        if (needsRehash(user.password_hash)) {
          await q('UPDATE users SET password_hash=? WHERE id=?', [hashPassword(pw), user.id]);
        }
        await audit(q, { clubId: user.club_id, userId: user.id, action: 'auth.login', ipHash: ipH });
        const club = await clubRow(q, user.club_id);
        const res = json(await buildView(q, club));
        setSessionCookie(res, await createSession(q, user, req));
        return res;
      });
    }

    // ---- player starts game via QR (public, rate limited) ----
    if (d.action === 'start' && d.slug) {
      return await txCommitOnExpose(async (q) => {
        const slug = str(d.slug, { field: 'Club', max: 120, required: true });
        if (!(await rateLimit(q, `start:${ip}:${slug}`, 30, 3600000))) fail(429, 'Bohat zyada try, thodi dair baad');
        const club = (await q('SELECT * FROM clubs WHERE slug=?', [slug]))[0];
        if (!club) fail(404, 'Club not found');
        await startGame(q, club, d, ipH, null);
        return json(await buildView(q, club, { publicView: true }));
      });
    }

    // ---- authenticated actions: tenant = session club, never client input ----
    return await tx(async (q) => {
      const a = await auth(q);
      if (!a) return json({ error: 'Not logged in' }, 401);
      const { club, userId } = a;
      const view = async (extra = {}) => json({ ...(await buildView(q, club)), ...extra });
      const log = (action, entity, entityId, after) =>
        audit(q, { clubId: club.id, userId, action, entity, entityId, after, ipHash: ipH });

      switch (d.action) {
        case 'logout': {
          const token = (await cookies()).get('club')?.value;
          if (token) await q('DELETE FROM auth_sessions WHERE token_hash=?', [tokenHash(token)]);
          const r = json({ ok: true }); r.cookies.delete('club'); return r;
        }
        case 'start': await startGame(q, club, d, ipH, userId); return view();
        case 'addCanteen': {
          const s = await findSession(q, club.id, idStr(d.sessionId, 'Session'));
          const item = (await q('SELECT * FROM canteen_items WHERE club_id=? AND legacy_id=?',
            [club.id, idStr(d.itemId, 'Item')]))[0];
          if (!s || !item) fail(404, 'Not found');
          const qty = intIn(d.qty, { field: 'Qty', min: 1, max: 20, def: 1 });
          const line = (await q('SELECT * FROM session_items WHERE session_id=? AND name=? AND price=?',
            [s.id, item.name, Number(item.price)]))[0];
          if (line) await q('UPDATE session_items SET qty=qty+? WHERE id=?', [qty, line.id]);
          else await q('INSERT INTO session_items (id,session_id,item_id,name,price,qty) VALUES (?,?,?,?,?,?)',
            [uuid(), s.id, item.id, item.name, Number(item.price), qty]);
          return view();
        }
        case 'pause': case 'resume': {
          const s = await findSession(q, club.id, idStr(d.sessionId, 'Session'));
          if (!s) fail(404, 'Session not found');
          if (d.action === 'pause' && !s.paused_at) {
            await q('UPDATE game_sessions SET paused_at=? WHERE id=?', [now(), s.id]);
          } else if (d.action === 'resume' && s.paused_at) {
            await q('UPDATE game_sessions SET paused_total_ms=paused_total_ms+?, paused_at=NULL WHERE id=?',
              [now() - Number(s.paused_at), s.id]);
          }
          return view();
        }
        case 'endBill': case 'end': {
          const s = await findSession(q, club.id, idStr(d.sessionId, 'Session'));
          if (!s) fail(404, 'Session not found');
          const bill = await makeBill(q, club, s);
          if (d.action === 'end' && d.pay) await settleBill(q, club, bill, d, ipH, userId);
          await log('bill.create', 'bill', bill.legacy_id, { total: Number(bill.total) });
          return view({ lastBillId: bill.legacy_id });
        }
        case 'undoBill': {
          const bill = await findBill(q, club.id, idStr(d.billId, 'Bill'));
          if (!bill) fail(404, 'Bill not found');
          if (bill.status !== 'pending') fail(400, 'Settled bill undo nahi ho sakta');
          const s = (await q('SELECT * FROM game_sessions WHERE club_id=? AND bill_id=?' + forUpdate(),
            [club.id, bill.id]))[0];
          if (!s) fail(404, 'Session not found');
          const eff = Number(bill.effective_ms) ||
            Math.max(0, Number(bill.ended_at) - Number(s.started_at) - Number(s.paused_total_ms || 0));
          await q('DELETE FROM bill_items WHERE bill_id=?', [bill.id]);
          await q('DELETE FROM bills WHERE id=?', [bill.id]);
          await q(`UPDATE game_sessions SET started_at=?, ended_at=NULL, paused_at=NULL,
            paused_total_ms=0, bill_id=NULL WHERE id=?`, [now() - eff, s.id]);
          await log('bill.undo', 'bill', bill.legacy_id, { total: Number(bill.total) });
          return view();
        }
        case 'editBill': {
          const bill = await findBill(q, club.id, idStr(d.billId, 'Bill'));
          if (!bill) fail(404, 'Bill not found');
          const minutes = intIn(d.minutes, { field: 'Minutes', max: 100000, required: true });
          const tableAmount = intIn(d.tableAmount, { field: 'Table amount', max: 10000000, required: true });
          const discount = intIn(d.discount, { field: 'Discount', max: 10000000, def: Number(bill.discount || 0) });
          if (!Array.isArray(d.canteen) || d.canteen.length > 50) fail(400, 'Canteen items missing');
          const lines = [];
          for (const c of d.canteen) {
            const name = str(c?.name, { field: 'Item name', max: 60, required: true });
            const qty = intIn(c?.qty, { field: 'Qty', max: 99, required: true });
            const price = intIn(c?.price, { field: 'Price', max: 1000000, required: true });
            if (qty > 0) lines.push({ name, qty, price });
          }
          const canteenTotal = lines.reduce((x, c) => x + c.price * c.qty, 0);
          if (discount > tableAmount + canteenTotal) fail(400, 'Discount total se zyada nahi ho sakta');
          const total = tableAmount + canteenTotal - discount;
          const before = { minutes: Number(bill.minutes), tableAmount: Number(bill.table_amount),
            canteenTotal: Number(bill.canteen_total), discount: Number(bill.discount), total: Number(bill.total) };
          if (bill.status === 'khata' && bill.member_id) {
            await q('UPDATE members SET balance=CASE WHEN balance+? < 0 THEN 0 ELSE balance+? END WHERE id=? AND club_id=?',
              [total - Number(bill.total), total - Number(bill.total), bill.member_id, club.id]);
          }
          await q(`UPDATE bills SET minutes=?, table_amount=?, canteen_total=?, discount=?, total=?, edited_at=? WHERE id=?`,
            [minutes, tableAmount, canteenTotal, discount, total, now(), bill.id]);
          await q('DELETE FROM bill_items WHERE bill_id=?', [bill.id]);
          for (const c of lines) {
            await q('INSERT INTO bill_items (id,bill_id,item_id,name,price,qty) VALUES (?,?,NULL,?,?,?)',
              [uuid(), bill.id, c.name, c.price, c.qty]);
          }
          await audit(q, { clubId: club.id, userId, action: 'bill.edit', entity: 'bill',
            entityId: bill.legacy_id, before,
            after: { minutes, tableAmount, canteenTotal, discount, total,
              note: str(d.note, { field: 'Note', max: 200 }) }, ipHash: ipH });
          return view({ lastBillId: bill.legacy_id });
        }
        case 'settleBill': {
          const bill = await findBill(q, club.id, idStr(d.billId, 'Bill'));
          if (!bill) fail(404, 'Bill not found');
          await settleBill(q, club, bill, d, ipH, userId);
          return view({ lastBillId: bill.legacy_id });
        }
        case 'addMember': {
          const idv = uuid();
          await q('INSERT INTO members (id,club_id,legacy_id,name,phone,balance,created_at) VALUES (?,?,?,?,?,0,?)',
            [idv, club.id, idv, str(d.name, { field: 'Name', max: 120, required: true }), phone(d.phone), now()]);
          await log('member.add', 'member', idv, {});
          return view();
        }
        case 'payKhata': {
          const amount = intIn(d.amount, { field: 'Amount', min: 1, required: true });
          const m = (await q('SELECT * FROM members WHERE club_id=? AND legacy_id=?' + forUpdate(),
            [club.id, idStr(d.memberId, 'Member')]))[0];
          if (!m) fail(404, 'Member not found');
          await q('UPDATE members SET balance=CASE WHEN balance-? < 0 THEN 0 ELSE balance-? END WHERE id=?', [amount, amount, m.id]);
          await log('member.pay_khata', 'member', m.legacy_id, { amount });
          return view();
        }
        case 'deleteMember': {
          const m = (await q('SELECT * FROM members WHERE club_id=? AND legacy_id=?',
            [club.id, idStr(d.memberId, 'Member')]))[0];
          if (!m) fail(404, 'Member not found');
          if (Number(m.balance) > 0) fail(400, 'Pehle khata clear karo, phir member delete hoga');
          await q('UPDATE bills SET member_id=NULL WHERE member_id=?', [m.id]);
          await q('DELETE FROM members WHERE id=?', [m.id]);
          await log('member.delete', 'member', m.legacy_id, {});
          return view();
        }
        case 'addItem': {
          const idv = uuid();
          await q('INSERT INTO canteen_items (id,club_id,legacy_id,name,price,created_at) VALUES (?,?,?,?,?,?)',
            [idv, club.id, idv, str(d.name, { field: 'Name', max: 80, required: true }),
             intIn(d.price, { field: 'Price', max: 1000000, required: true }), now()]);
          return view();
        }
        case 'editItem': {
          const item = (await q('SELECT * FROM canteen_items WHERE club_id=? AND legacy_id=?',
            [club.id, idStr(d.itemId, 'Item')]))[0];
          if (!item) fail(404, 'Item not found');
          await q('UPDATE canteen_items SET name=?, price=? WHERE id=?',
            [d.name !== undefined ? str(d.name, { field: 'Name', max: 80, required: true }) : item.name,
             d.price !== undefined ? intIn(d.price, { field: 'Price', max: 1000000, required: true }) : Number(item.price),
             item.id]);
          return view();
        }
        case 'deleteItem': {
          await q('DELETE FROM canteen_items WHERE club_id=? AND legacy_id=?',
            [club.id, idStr(d.itemId, 'Item')]);
          return view();
        }
        case 'addTable': {
          const count = (await q('SELECT COUNT(*) AS c FROM club_tables WHERE club_id=?', [club.id]))[0];
          if (Number(count.c) >= 100) fail(400, 'Table limit ho gayi hai');
          const idv = uuid();
          await q(`INSERT INTO club_tables (id,club_id,legacy_id,name,rate_per_hour,sort_order,created_at)
            VALUES (?,?,?,?,?,?,?)`,
            [idv, club.id, idv, str(d.name, { field: 'Table name', max: 80 }) || `Table ${Number(count.c) + 1}`,
             intIn(d.ratePerHour, { field: 'Rate', min: 1, max: 100000, def: Number(club.rate_per_hour) }),
             Number(count.c) + 1, now()]);
          await log('table.add', 'table', idv, {});
          return view();
        }
        case 'editTable': {
          const t = await findTable(q, club.id, idStr(d.tableId, 'Table'));
          if (!t) fail(404, 'Table not found');
          await q('UPDATE club_tables SET name=?, rate_per_hour=? WHERE id=?',
            [d.name !== undefined ? str(d.name, { field: 'Table name', max: 80, required: true }) : t.name,
             d.ratePerHour !== undefined ? intIn(d.ratePerHour, { field: 'Rate', min: 1, max: 100000, required: true }) : Number(t.rate_per_hour),
             t.id]);
          return view();
        }
        case 'deleteTable': {
          const t = await findTable(q, club.id, idStr(d.tableId, 'Table'));
          if (!t) fail(404, 'Table not found');
          const live = await q('SELECT id FROM game_sessions WHERE table_id=? AND ended_at IS NULL', [t.id]);
          if (live.length) fail(400, 'Table live hai, pehle game end karo');
          const pending = await q("SELECT id FROM bills WHERE table_id=? AND status='pending'", [t.id]);
          if (pending.length) fail(400, 'Pehle pending bill settle karo');
          await q('UPDATE game_sessions SET table_id=NULL WHERE table_id=?', [t.id]);
          await q('UPDATE bills SET table_id=NULL WHERE table_id=?', [t.id]);
          await q('DELETE FROM club_tables WHERE id=?', [t.id]);
          await log('table.delete', 'table', t.legacy_id, { name: t.name });
          return view();
        }
        case 'updateSettings': {
          const fields = {
            owner_name: d.ownerName !== undefined ? str(d.ownerName, { field: 'Owner name', max: 120, required: true }) : club.owner_name,
            phone: d.phone !== undefined ? phone(d.phone, true) : club.phone,
            shop_name: d.shopName !== undefined ? str(d.shopName, { field: 'Shop name', max: 120, required: true }) : club.shop_name,
            city: d.city !== undefined ? str(d.city, { field: 'City', max: 80, required: true }) : club.city,
            address: d.address !== undefined ? str(d.address, { field: 'Address', max: 255 }) : club.address,
            pay_bank: d.payBank !== undefined ? str(d.payBank, { field: 'Bank', max: 80 }) : club.pay_bank,
            pay_account_title: d.payAccountTitle !== undefined ? str(d.payAccountTitle, { field: 'Account title', max: 120 }) : club.pay_account_title,
            pay_account_number: d.payAccountNumber !== undefined ? str(d.payAccountNumber, { field: 'Account number', max: 64 }) : club.pay_account_number,
            pay_note: d.payNote !== undefined ? str(d.payNote, { field: 'Note', max: 255 }) : club.pay_note,
            rate_per_hour: d.ratePerHour !== undefined
              ? intIn(d.ratePerHour, { field: 'Rate', min: 1, max: 100000, required: true }) : Number(club.rate_per_hour),
          };
          await q(`UPDATE clubs SET owner_name=?, phone=?, shop_name=?, city=?, address=?, pay_bank=?,
            pay_account_title=?, pay_account_number=?, pay_note=?, rate_per_hour=?, updated_at=? WHERE id=?`,
            [...Object.values(fields), now(), club.id]);
          await log('club.settings', 'club', club.id, {});
          Object.assign(club, fields);
          return view();
        }
        default: return json({ error: 'Unknown action' }, 400);
      }
    });
  } catch (e) { return handleErr(e); }
}

async function startGame(q, club, d, ipH, userId) {
  const table = await findTable(q, club.id, idStr(d.tableId, 'Table'));
  if (!table) fail(404, 'Table not found');
  const live = await q('SELECT id FROM game_sessions WHERE club_id=? AND table_id=? AND ended_at IS NULL',
    [club.id, table.id]);
  if (live.length) fail(400, 'Table already running');
  const pending = await q("SELECT id FROM bills WHERE club_id=? AND table_id=? AND status='pending'",
    [club.id, table.id]);
  if (pending.length) fail(400, 'Pehle pichla bill settle karo (cash ya khata)');
  const idv = uuid();
  await q(`INSERT INTO game_sessions (id,club_id,legacy_id,table_id,player_name,started_at,paused_total_ms)
    VALUES (?,?,?,?,?,?,0)`,
    [idv, club.id, idv, table.id,
     str(d.player, { field: 'Player name', max: 80 }) || 'Player', now()]);
  await audit(q, { clubId: club.id, userId, action: 'game.start', entity: 'session',
    entityId: idv, after: { table: table.legacy_id }, ipHash: ipH });
}

async function makeBill(q, club, s) {
  const endedAt = now();
  const effectiveMs = Math.max(0, (s.paused_at ? Number(s.paused_at) : endedAt)
    - Number(s.started_at) - Number(s.paused_total_ms || 0));
  const minutes = Math.max(1, Math.round(effectiveMs / 60000));
  const table = s.table_id
    ? (await q('SELECT * FROM club_tables WHERE id=?', [s.table_id]))[0] : null;
  const rate = Number(table?.rate_per_hour || club.rate_per_hour);
  const tableAmount = Math.round((minutes / 60) * rate);
  const lines = await q('SELECT * FROM session_items WHERE session_id=?', [s.id]);
  const canteenTotal = lines.reduce((a, c) => a + Number(c.price) * Number(c.qty), 0);
  const billId = uuid();
  await q(`INSERT INTO bills (id,club_id,legacy_id,table_id,table_name,player_name,started_at,minutes,
      effective_ms,paused_total_ms,table_amount,rate_per_hour,canteen_total,discount,total,ended_at,status,paid)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,'pending',0)`,
    [billId, club.id, billId, s.table_id, table?.name || null, s.player_name, Number(s.started_at),
     minutes, effectiveMs, Number(s.paused_total_ms || 0), tableAmount, rate, canteenTotal,
     tableAmount + canteenTotal, endedAt]);
  for (const c of lines) {
    await q('INSERT INTO bill_items (id,bill_id,item_id,name,price,qty) VALUES (?,?,?,?,?,?)',
      [uuid(), billId, c.item_id, c.name, Number(c.price), Number(c.qty)]);
  }
  await q('UPDATE game_sessions SET ended_at=?, bill_id=? WHERE id=?', [endedAt, billId, s.id]);
  return (await q('SELECT * FROM bills WHERE id=?', [billId]))[0];
}

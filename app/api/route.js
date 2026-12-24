import { db, persist, id, hash, verify, sign, unsign, clubView, usingTiDB } from '../../lib/store';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const json = (o, s = 200) => NextResponse.json(o, { status: s });
async function authClub(state) {
  const token = (await cookies()).get('club')?.value;
  const clubId = unsign(token);
  return state.clubs.find(c => c.id === clubId) || null;
}
function makeClub(state, d) {
  const club = {
    id: id(), slug: d.shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + id().slice(0, 4),
    ownerName: d.ownerName, phone: d.phone, email: d.email.toLowerCase(), password: hash(d.password),
    shopName: d.shopName, city: d.city, address: d.address || '', ratePerHour: 300, payBank:'', payAccountTitle:'', payAccountNumber:'', payNote:'',
    tables: Array.from({ length: 4 }, (_, i) => ({ id: 't' + (i + 1), name: 'Table ' + (i + 1), ratePerHour: 300 })),
    createdAt: Date.now(),
  };
  state.clubs.push(club);
  [['Chai', 80], ['Cold Drink', 120], ['Biscuits', 60], ['Chips', 100]].forEach(([name, price]) => state.items.push({ id: id(), clubId: club.id, name, price }));
  return club;
}

export async function GET(req) {
  const state = await db();
  const url = new URL(req.url);
  const slug = url.searchParams.get('club');
  if (slug) { // public QR table page
    const club = state.clubs.find(c => c.slug === slug);
    if (!club) return json({ error: 'Club not found' }, 404);
    const view = clubView(state, club);
    return json({ club: view.club, tables: view.tables, items: view.items });
  }
  const club = await authClub(state);
  if (!club) return json({ error: 'Not logged in', tidb: usingTiDB() }, 401);
  return json({ ...clubView(state, club), tidb: usingTiDB() });
}

export async function POST(req) {
  const state = await db();
  const d = await req.json();
  const done = async (o) => { await persist(); return o; };

  if (d.action === 'signup') {
    if (!d.ownerName || !d.phone || !d.email || !d.password || !d.shopName || !d.city) return json({ error: 'Fill all required fields' }, 400);
    if (state.clubs.some(c => c.email === d.email.toLowerCase())) return json({ error: 'Email already registered. Login instead.' }, 400);
    const club = makeClub(state, d);
    const res = json(clubView(state, club));
    res.cookies.set('club', sign(club.id), { httpOnly: true, path: '/', maxAge: 2592000 });
    return done(res);
  }
  if (d.action === 'login') {
    const club = state.clubs.find(c => c.email === (d.email || '').toLowerCase());
    if (!club || !verify(d.password || '', club.password)) return json({ error: 'Wrong email or password' }, 401);
    const res = json(clubView(state, club));
    res.cookies.set('club', sign(club.id), { httpOnly: true, path: '/', maxAge: 2592000 });
    return res;
  }
  if (d.action === 'demo') {
    let club = state.clubs.find(c => c.email === 'demo@snooker.club');
    if (!club) club = makeClub(state, { ownerName: 'Demo Owner', phone: '0300-0000000', email: 'demo@snooker.club', password: 'demo1234', shopName: 'Demo Snooker Club', city: 'Pakistan',  });
    const res = json(clubView(state, club));
    res.cookies.set('club', sign(club.id), { httpOnly: true, path: '/', maxAge: 2592000 });
    return done(res);
  }
  // public: player starts game by scanning QR
  if (d.action === 'start') {
    const club = d.slug ? state.clubs.find(c => c.slug === d.slug) : await authClub(state);
    if (!club) return json({ error: 'Club not found' }, 404);
    if (state.sessions.some(s => s.clubId === club.id && s.tableId === d.tableId && !s.endedAt)) return json({ error: 'Table already running' }, 400);
    if (state.bills.some(b => b.clubId === club.id && b.tableId === d.tableId && b.status === 'pending')) return json({ error: 'Pehle pichla bill settle karo (cash ya khata)' }, 400);
    state.sessions.push({ id: id(), clubId: club.id, tableId: d.tableId, player: d.player || 'Player', startedAt: Date.now(), endedAt: null, pausedAt: null, pausedTotalMs: 0, canteen: [] });
    await persist();
    return json(clubView(state, club));
  }
  const club = await authClub(state);
  if (!club) return json({ error: 'Not logged in' }, 401);

  if (d.action === 'logout') { const r = json({ ok: true }); r.cookies.delete('club'); return r; }
  if (d.action === 'addCanteen') {
    const s = state.sessions.find(x => x.id === d.sessionId && x.clubId === club.id && !x.endedAt);
    const item = state.items.find(i => i.id === d.itemId && i.clubId === club.id);
    if (!s || !item) return json({ error: 'Not found' }, 404);
    const qty = Math.min(20, Math.max(1, parseInt(d.qty) || 1));
    const line = s.canteen.find(c => c.itemId === item.id);
    if (line) line.qty += qty; else s.canteen.push({ itemId: item.id, name: item.name, price: item.price, qty });
  }
  if (d.action === 'pause' || d.action === 'resume') {
    const s = state.sessions.find(x => x.id === d.sessionId && x.clubId === club.id && !x.endedAt);
    if (!s) return json({ error: 'Session not found' }, 404);
    if (d.action === 'pause') { if (!s.pausedAt) s.pausedAt = Date.now(); }
    else if (s.pausedAt) { s.pausedTotalMs = (s.pausedTotalMs || 0) + (Date.now() - s.pausedAt); s.pausedAt = null; }
    await persist(); return json(clubView(state, club));
  }
  if (d.action === 'undoBill') { // accidental End: delete pending bill, game runs again, bill-gap excluded
    const bill = state.bills.find(b => b.id === d.billId && b.clubId === club.id);
    if (!bill) return json({ error: 'Bill not found' }, 404);
    if (bill.status !== 'pending') return json({ error: 'Settled bill undo nahi ho sakta' }, 400);
    const s = state.sessions.find(x => x.billId === bill.id && x.clubId === club.id);
    if (!s) return json({ error: 'Session not found' }, 404);
    const eff = bill.effectiveMs ?? Math.max(0, bill.endedAt - s.startedAt - (s.pausedTotalMs || 0));
    s.startedAt = Date.now() - eff; s.endedAt = null; s.pausedAt = null; s.pausedTotalMs = 0; delete s.billId;
    state.bills = state.bills.filter(b => b.id !== bill.id);
    await persist(); return json(clubView(state, club));
  }
  const makeBill = (s) => {
    s.endedAt = Date.now();
    const effectiveMs = Math.max(0, (s.pausedAt || s.endedAt) - s.startedAt - (s.pausedTotalMs || 0));
    const mins = Math.max(1, Math.round(effectiveMs / 60000));
    const tbl = club.tables.find(t => t.id === s.tableId);
    const tableAmount = Math.round((mins / 60) * (tbl?.ratePerHour || club.ratePerHour));
    const canteenTotal = s.canteen.reduce((a, c) => a + c.price * c.qty, 0);
    const bill = { id: id(), clubId: club.id, tableId: s.tableId, table: tbl?.name, player: s.player, startedAt: s.startedAt, minutes: mins, effectiveMs, pausedTotalMs: s.pausedTotalMs || 0, tableAmount, ratePerHour: tbl?.ratePerHour || club.ratePerHour, canteen: s.canteen, canteenTotal, discount: 0, edits: [], total: tableAmount + canteenTotal, endedAt: s.endedAt, status: 'pending', paid: false, memberId: null, memberName: null, payMethod: null, settledAt: null };
    s.billId = bill.id;
    state.bills.push(bill);
    return bill;
  };
  const settle = (bill, d) => {
    if (bill.status !== 'pending') return 'Bill pehle hi settle ho chuka hai';
    if (d.pay === 'khata') {
      let m = d.memberId ? state.members.find(m => m.id === d.memberId && m.clubId === club.id) : null;
      if (!m && d.newMemberName?.trim()) { m = { id: id(), clubId: club.id, name: d.newMemberName.trim(), phone: d.newMemberPhone || '', balance: 0 }; state.members.push(m); }
      if (!m) return 'Khata ke liye member choose karo ya naya member banao';
      m.balance += bill.total; bill.memberId = m.id; bill.memberName = m.name; bill.status = 'khata'; bill.paid = false; bill.payMethod = 'khata';
    } else { bill.status = 'paid'; bill.paid = true; bill.payMethod = 'cash'; }
    bill.settledAt = Date.now();
    return null;
  };
  if (d.action === 'endBill' || d.action === 'end') { // admin stops clock -> pending bill, player page shows same bill live
    const s = state.sessions.find(x => x.id === d.sessionId && x.clubId === club.id && !x.endedAt);
    if (!s) return json({ error: 'Session not found' }, 404);
    const bill = makeBill(s);
    if (d.action === 'end' && d.pay) { const e = settle(bill, d); if (e) return json({ error: e }, 400); }
    await persist();
    return json({ ...clubView(state, club), lastBillId: bill.id });
  }

  if (d.action === 'editBill') { // admin edits pending OR settled bill; player sees pending update live via polling
    const bill = state.bills.find(b => b.id === d.billId && b.clubId === club.id);
    if (!bill) return json({ error: 'Bill not found' }, 404);
    const num = (v, max) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : null; };
    const minutes = num(d.minutes, 100000), tableAmount = num(d.tableAmount, 10000000), discount = num(d.discount ?? bill.discount ?? 0, 10000000);
    if (minutes === null || tableAmount === null || discount === null) return json({ error: 'Minutes, table amount aur discount sahi number likho' }, 400);
    if (!Array.isArray(d.canteen)) return json({ error: 'Canteen items missing' }, 400);
    const canteen = [];
    for (const c of d.canteen.slice(0, 50)) {
      const qty = num(c.qty, 99), price = num(c.price, 1000000);
      const name = String(c.name || '').trim().slice(0, 60);
      if (!name || qty === null || price === null) return json({ error: 'Canteen item ka naam, price aur qty sahi likho' }, 400);
      if (qty > 0) canteen.push({ itemId: c.itemId || null, name, price, qty });
    }
    const canteenTotal = canteen.reduce((a, c) => a + c.price * c.qty, 0);
    if (discount > tableAmount + canteenTotal) return json({ error: 'Discount total se zyada nahi ho sakta' }, 400);
    const before = { minutes: bill.minutes, tableAmount: bill.tableAmount, canteenTotal: bill.canteenTotal || 0, discount: bill.discount || 0, total: bill.total };
    const total = tableAmount + canteenTotal - discount;
    // settled khata bill: member balance follows the edited total
    if (bill.status === 'khata' && bill.memberId) {
      const m = state.members.find(m => m.id === bill.memberId && m.clubId === club.id);
      if (m) m.balance = Math.max(0, m.balance + (total - bill.total));
    }
    bill.minutes = minutes; bill.tableAmount = tableAmount; bill.canteen = canteen;
    bill.canteenTotal = canteenTotal; bill.discount = discount; bill.total = total;
    bill.editedAt = Date.now();
    bill.edits = [...(bill.edits || []), { at: Date.now(), note: String(d.note || '').trim().slice(0, 200), before, after: { minutes, tableAmount, canteenTotal, discount, total } }];
    await persist();
    return json({ ...clubView(state, club), lastBillId: bill.id });
  }
  if (d.action === 'settleBill') { // Cash received / Khate mein daal do -> table free
    const bill = state.bills.find(b => b.id === d.billId && b.clubId === club.id);
    if (!bill) return json({ error: 'Bill not found' }, 404);
    const e = settle(bill, d); if (e) return json({ error: e }, 400);
    await persist();
    return json({ ...clubView(state, club), lastBillId: bill.id });
  }
  if (d.action === 'addMember') state.members.push({ id: id(), clubId: club.id, name: d.name, phone: d.phone || '', balance: 0 });
  if (d.action === 'payKhata') { const m = state.members.find(m => m.id === d.memberId && m.clubId === club.id); if (m) m.balance = Math.max(0, m.balance - (+d.amount || 0)); }
  if (d.action === 'addItem') state.items.push({ id: id(), clubId: club.id, name: d.name, price: +d.price || 0 });
  if (d.action === 'updateSettings') { ['ownerName','phone','shopName','city','address','payBank','payAccountTitle','payAccountNumber','payNote'].forEach(k=>{ if(d[k]!==undefined) club[k]=d[k]; }); if(d.ratePerHour) club.ratePerHour=+d.ratePerHour; }
  if (d.action === 'addTable') club.tables.push({ id: 't' + id().slice(0, 4), name: d.name || ('Table ' + (club.tables.length + 1)), ratePerHour: +d.ratePerHour || club.ratePerHour });
  if (d.action === 'editTable') { const t=club.tables.find(t=>t.id===d.tableId); if(t){ if(d.name) t.name=d.name; if(d.ratePerHour) t.ratePerHour=+d.ratePerHour; } }
  if (d.action === 'deleteTable') { if(state.sessions.some(s=>s.clubId===club.id&&s.tableId===d.tableId&&!s.endedAt)) return json({error:'Table live hai, pehle game end karo'},400); club.tables=club.tables.filter(t=>t.id!==d.tableId); }
  if (d.action === 'editItem') { const i=state.items.find(i=>i.id===d.itemId&&i.clubId===club.id); if(i){ if(d.name)i.name=d.name; if(d.price!==undefined)i.price=+d.price; } }
  if (d.action === 'deleteItem') state.items=state.items.filter(i=>!(i.id===d.itemId&&i.clubId===club.id));
  if (d.action === 'deleteMember') state.members=state.members.filter(m=>!(m.id===d.memberId&&m.clubId===club.id));
  await persist();
  return json(clubView(state, club));
}

// Builds the API view shape the existing UI consumes, from relational rows.
// publicView=true strips owner-private data (email/phone/address/members/all bills).
const n = (v) => (v === null || v === undefined ? null : Number(v));

export async function clubRow(q, clubId) {
  const rows = await q('SELECT * FROM clubs WHERE id=?', [clubId]);
  return rows[0] || null;
}

function billView(b, items, tableLegacy) {
  return {
    id: b.legacy_id, clubId: b.club_id, tableId: tableLegacy || null, table: b.table_name,
    player: b.player_name, startedAt: n(b.started_at), minutes: n(b.minutes),
    effectiveMs: n(b.effective_ms), pausedTotalMs: n(b.paused_total_ms),
    tableAmount: n(b.table_amount), ratePerHour: n(b.rate_per_hour),
    canteen: items.map(c => ({ itemId: c.item_legacy || null, name: c.name, price: n(c.price), qty: n(c.qty) })),
    canteenTotal: n(b.canteen_total), discount: n(b.discount), total: n(b.total),
    endedAt: n(b.ended_at), status: b.status, paid: !!n(b.paid),
    memberId: b.member_legacy || null, memberName: b.member_name,
    payMethod: b.pay_method, settledAt: n(b.settled_at), editedAt: n(b.edited_at), edits: [],
  };
}

export async function buildView(q, club, { publicView = false } = {}) {
  const nowMs = Date.now();
  // Parallel batches: TiDB round-trips dominate latency on serverless.
  const [tables, active, bills, items, extra] = await Promise.all([
    q('SELECT * FROM club_tables WHERE club_id=? ORDER BY sort_order, created_at', [club.id]),
    q('SELECT * FROM game_sessions WHERE club_id=? AND ended_at IS NULL', [club.id]),
    q(`SELECT b.*, m.legacy_id AS member_legacy FROM bills b
      LEFT JOIN members m ON m.id=b.member_id WHERE b.club_id=? ORDER BY b.ended_at DESC LIMIT 500`, [club.id]),
    q('SELECT * FROM canteen_items WHERE club_id=? ORDER BY created_at', [club.id]),
    publicView ? Promise.resolve(null) : Promise.all([
      q('SELECT email FROM users WHERE club_id=? ORDER BY created_at LIMIT 1', [club.id]),
      q('SELECT * FROM members WHERE club_id=? ORDER BY created_at', [club.id]),
      q('SELECT legacy_id, table_id, player_name, started_at, ended_at FROM game_sessions WHERE club_id=? ORDER BY started_at DESC LIMIT 1000', [club.id]),
      q(`SELECT entity_id, before_json, after_json, created_at FROM audit_log
        WHERE club_id=? AND action IN ('bill.edit','bill.edit.legacy') ORDER BY created_at DESC LIMIT 200`, [club.id]),
    ]),
  ]);
  const tableLegacyById = new Map(tables.map(t => [t.id, t.legacy_id]));
  const [sessionItems, billItems] = await Promise.all([
    active.length ? q(`SELECT si.*, ci.legacy_id AS item_legacy FROM session_items si
        LEFT JOIN canteen_items ci ON ci.id=si.item_id
        WHERE si.session_id IN (${active.map(() => '?').join(',')})`, active.map(s => s.id)) : [],
    bills.length ? q(`SELECT bi.*, ci.legacy_id AS item_legacy FROM bill_items bi
        LEFT JOIN canteen_items ci ON ci.id=bi.item_id
        WHERE bi.bill_id IN (${bills.map(() => '?').join(',')})`, bills.map(b => b.id)) : [],
  ]);
  const itemsByBill = new Map(), itemsBySession = new Map();
  for (const c of billItems) { if (!itemsByBill.has(c.bill_id)) itemsByBill.set(c.bill_id, []); itemsByBill.get(c.bill_id).push(c); }
  for (const c of sessionItems) { if (!itemsBySession.has(c.session_id)) itemsBySession.set(c.session_id, []); itemsBySession.get(c.session_id).push(c); }
  const billViews = bills.map(b => billView(b, itemsByBill.get(b.id) || [], tableLegacyById.get(b.table_id)));

  const tableViews = tables.map(t => {
    const s = active.find(x => x.table_id === t.id);
    const pending = billViews.find(b => b.tableId === t.legacy_id && b.status === 'pending') || null;
    const last = billViews.find(b => b.tableId === t.legacy_id) || null;
    let session = null;
    if (s) {
      const eff = Math.max(0, (n(s.paused_at) || nowMs) - n(s.started_at) - n(s.paused_total_ms));
      session = {
        id: s.legacy_id, clubId: club.id, tableId: t.legacy_id, player: s.player_name,
        startedAt: n(s.started_at), endedAt: null, pausedAt: n(s.paused_at),
        paused: !!s.paused_at, pausedTotalMs: n(s.paused_total_ms), effectiveMs: eff,
        elapsedMin: Math.floor(eff / 60000),
        amount: Math.round((eff / 3600000) * (n(t.rate_per_hour) || n(club.rate_per_hour))),
        canteen: (itemsBySession.get(s.id) || []).map(c => ({ itemId: c.item_legacy || null, name: c.name, price: n(c.price), qty: n(c.qty) })),
      };
      if (publicView) delete session.player;
    }
    return {
      id: t.legacy_id, name: t.name, ratePerHour: n(t.rate_per_hour),
      pendingBill: pending, session,
      lastBill: (!s && last && nowMs - last.endedAt < 30 * 60000) ? last : null,
    };
  });

  const clubPublic = {
    id: club.id, slug: club.slug, shopName: club.shop_name, city: club.city,
    ratePerHour: n(club.rate_per_hour), payBank: club.pay_bank || '',
    payAccountTitle: club.pay_account_title || '', payAccountNumber: club.pay_account_number || '',
    payNote: club.pay_note || '',
  };
  if (publicView) {
    return { club: clubPublic, tables: tableViews,
      items: items.map(i => ({ id: i.legacy_id, name: i.name, price: n(i.price) })) };
  }
  const [ownerRows, members, allSessions, edits] = extra;
  const owner = ownerRows[0];
  const today = new Date().toDateString();
  for (const e of edits) {
    const bv = billViews.find(b => b.id === e.entity_id);
    if (bv) {
      let before = {}, after = {};
      try { before = JSON.parse(e.before_json || '{}'); after = JSON.parse(e.after_json || '{}'); } catch {}
      bv.edits.push({ at: n(e.created_at), note: after.note || '', before, after });
    }
  }
  return {
    club: { ...clubPublic, ownerName: club.owner_name, phone: club.phone,
      email: owner?.email || '', address: club.address },
    tables: tableViews, bills: billViews,
    members: members.map(m => ({ id: m.legacy_id, clubId: club.id, name: m.name, phone: m.phone, balance: n(m.balance) })),
    items: items.map(i => ({ id: i.legacy_id, clubId: club.id, name: i.name, price: n(i.price) })),
    sessions: allSessions.map(s => ({ id: s.legacy_id, clubId: club.id,
      tableId: tableLegacyById.get(s.table_id) || null, player: s.player_name,
      startedAt: n(s.started_at), endedAt: n(s.ended_at) })),
    stats: {
      live: tableViews.filter(t => t.session).length,
      todayRevenue: billViews.filter(b => new Date(b.endedAt).toDateString() === today && b.paid)
        .reduce((a, b) => a + b.total, 0),
      khataTotal: members.reduce((a, m) => a + n(m.balance), 0),
    },
  };
}

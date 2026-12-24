'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export function useClub(poll = 5000) {
  const [d, setD] = useState(null);
  const load = async () => { const r = await fetch('/api'); if (!r.ok) { location.href = '/login'; return; } setD(await r.json()); };
  useEffect(() => { load(); if (poll) { const t = setInterval(load, poll); return () => clearInterval(t); } }, []);
  const act = async (body) => { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (r.ok) setD(j); else alert(j.error || 'Error'); return r.ok ? j : false; };
  return { d, act, load };
}
export const fmt = m => `${Math.floor(m / 60)}h ${m % 60}m`;
export const rs = n => 'Rs ' + Number(n || 0).toLocaleString();

const NAV = [['/', '🏠 Overview'], ['/tables', '🎱 Tables'], ['/bills', '🧾 Bills'], ['/canteen', '🍵 Canteen'], ['/members', '📒 Members / Khata'], ['/analytics', '📊 Analytics'], ['/settings', '⚙️ Settings']];
export function Shell({ d, title, children }) {
  const path = usePathname();
  if (!d) return <div className="wrap">Loading…</div>;
  return <div className="layout">
    <aside className="side">
      <div style={{ padding: '4px 14px 16px' }}><div style={{ fontSize: 20, fontWeight: 900 }}>🎱 SnookerDesk</div>
        <div className="muted" style={{ fontSize: 13 }}>{d.club.shopName} · {d.club.city}</div></div>
      {NAV.map(([href, label]) => <a key={href} href={href} className={path === href || (href !== '/' && path.startsWith(href)) ? 'on' : ''}>{label}</a>)}
      <div style={{ flex: 1 }} />
      <a href="#" onClick={async e => { e.preventDefault(); await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }); location.href = '/login'; }}>↩ Logout</a>
    </aside>
    <main className="main"><h1 style={{ margin: '0 0 20px', fontSize: 28 }}>{title}</h1>{children}</main>
  </div>;
}
export function Stat({ label, value, sub }) {
  return <div className="card"><div className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{label}</div><div className="big">{value}</div>{sub && <div className="muted" style={{ fontSize: 13 }}>{sub}</div>}</div>;
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, []);
  return now;
}
export const clock = (session, now) => {
  const eff = typeof session === 'number' ? now - session : (session.pausedAt || now) - session.startedAt - (session.pausedTotalMs || 0);
  const sec = Math.max(0, Math.floor(eff / 1000));
  return `${Math.floor(sec / 3600)}h ${String(Math.floor(sec / 60) % 60).padStart(2, '0')}m ${String(sec % 60).padStart(2, '0')}s`;
};

export function PayDetails({ club }) {
  if (!club?.payAccountNumber) return <p className="muted" style={{ fontSize: 13 }}>💳 Payment account Settings mein add karo — player ko bill par yahin dikhega.</p>;
  return <div style={{ background: '#f0f7f1', border: '1px solid #cfe3d3', borderRadius: 12, padding: 14, textAlign: 'left' }}>
    <b>💳 Transfer kar dein</b>
    {club.payBank && <div style={{ marginTop: 6 }}>{club.payBank}</div>}
    {club.payAccountTitle && <div>Account title: <b>{club.payAccountTitle}</b></div>}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <span style={{ fontSize: 18, fontWeight: 800, wordBreak: 'break-all' }}>{club.payAccountNumber}</span>
      <button type="button" className="ghost small" onClick={() => navigator.clipboard?.writeText(club.payAccountNumber)}>Copy</button>
    </div>
    {club.payNote && <div className="muted" style={{ fontSize: 13 }}>{club.payNote}</div>}
  </div>;
}

export function BillBreakdown({ bill }) {
  return <table><tbody>
    <tr><td>🎱 {bill.table} · {bill.minutes} min</td><td style={{ textAlign: 'right' }}>{rs(bill.tableAmount)}</td></tr>
    {(bill.canteen || []).map((c, i) => <tr key={i}><td>🍵 {c.name} ×{c.qty}</td><td style={{ textAlign: 'right' }}>{rs(c.price * c.qty)}</td></tr>)}
    <tr><td><b>Total bill</b></td><td style={{ textAlign: 'right' }}><b style={{ fontSize: 20 }}>{rs(bill.total)}</b></td></tr>
  </tbody></table>;
}

// Admin settlement box: shown wherever a pending bill exists.
export function BillBox({ d, act, bill }) {
  const [memberId, setMemberId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [showKhata, setShowKhata] = useState(false);
  if (!bill) return null;
  return <div style={{ border: '2px solid #16a34a', borderRadius: 14, padding: 14, marginTop: 12, background: '#fbfffc' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>🧾 Bill ban gaya</b><span className="badge live">Payment pending</span></div>
    <p className="muted" style={{ margin: '6px 0' }}>{bill.player} ko bhi yehi bill uske phone par live dikh raha hai.</p>
    <BillBreakdown bill={bill} />
    <div style={{ margin: '10px 0' }}><PayDetails club={d.club} /></div>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <button style={{ flex: 1 }} onClick={() => act({ action: 'settleBill', billId: bill.id, pay: 'cash' })}>✅ Cash received</button>
      <button className="ghost" style={{ flex: 1 }} onClick={() => setShowKhata(!showKhata)}>📒 Khate mein daal do</button>
    </div>
    <button className="ghost" style={{ width: '100%', marginTop: 8 }} onClick={() => confirm('Bill galti se ban gaya? Game dobara running ho jayega, bill delete ho jayega.') && act({ action: 'undoBill', billId: bill.id })}>↩ Undo bill — Resume game</button>
    {showKhata && <div style={{ marginTop: 12 }}>
      <label>Member choose karo</label>
      <select value={memberId} onChange={e => setMemberId(e.target.value)}>
        <option value="">— ya naya member neeche banao —</option>
        {d.members.map(m => <option key={m.id} value={m.id}>{m.name} (khata {rs(m.balance)})</option>)}
      </select>
      {!memberId && <>
        <label>Naya member naam</label><input value={newName} onChange={e => setNewName(e.target.value)} placeholder={bill.player || 'Naam'} />
        <label>Phone (optional)</label><input value={newPhone} onChange={e => setNewPhone(e.target.value)} placeholder="03xx-xxxxxxx" />
      </>}
      <button style={{ width: '100%' }} onClick={() => (memberId || newName.trim())
        ? act({ action: 'settleBill', billId: bill.id, pay: 'khata', memberId: memberId || undefined, newMemberName: newName, newMemberPhone: newPhone })
        : alert('Member choose karo ya naya naam likho')}>📒 Khate mein daal do · {rs(bill.total)}</button>
    </div>}
  </div>;
}

export function CanteenQuickAdd({ d, act, session }) {
  const [qty, setQty] = useState(1);
  if (!d?.items?.length) return <p className="muted" style={{ fontSize: 13 }}>Canteen items <a href="/canteen">Canteen page</a> se add karo.</p>;
  return <div style={{ marginTop: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <b style={{ fontSize: 14 }}>🍵 Add canteen</b>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><span className="muted" style={{ fontSize: 13 }}>Qty</span>
        <button type="button" className="ghost small" onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b>{qty}</b>
        <button type="button" className="ghost small" onClick={() => setQty(Math.min(20, qty + 1))}>+</button></span>
    </div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
      {d.items.map(i => <button key={i.id} type="button" className="ghost small" onClick={() => act({ action: 'addCanteen', sessionId: session.id, itemId: i.id, qty })}>+ {i.name} {rs(i.price)}{qty > 1 ? ` ×${qty}` : ''}</button>)}
    </div>
    {session.canteen?.length > 0 && <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>Is bill mein: {session.canteen.map(c => `${c.name} ×${c.qty}`).join(', ')} = <b>{rs(session.canteen.reduce((a, c) => a + c.price * c.qty, 0))}</b></p>}
  </div>;
}

export function RunningControls({ d, act, t, big }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const s = t.session; if (!s) return null;
  const canteenTotal = (s.canteen || []).reduce((a, c) => a + c.price * c.qty, 0);
  return <>
    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
      {s.paused
        ? <button className="ghost" style={{ flex: 1 }} onClick={() => act({ action: 'resume', sessionId: s.id })}>▶ Resume</button>
        : <button className="ghost" style={{ flex: 1 }} onClick={() => act({ action: 'pause', sessionId: s.id })}>⏸ Pause</button>}
      <button style={{ flex: 2, ...(big ? { fontSize: 16, padding: 14 } : {}) }} onClick={() => setConfirmEnd(true)}>⏹ End / Make Bill</button>
    </div>
    {confirmEnd && <div className="modalOverlay" onClick={() => setConfirmEnd(false)}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>🧾 {t.name} ka bill bana dein?</h3>
        <p className="muted">{s.player} · ab tak table {rs(s.amount)}{canteenTotal ? ` + canteen ${rs(canteenTotal)}` : ''} = <b>{rs(s.amount + canteenTotal)}</b>{s.paused ? ' · ⏸ Paused hai' : ''}</p>
        <p className="muted" style={{ fontSize: 13 }}>Galti se press ho gaya? Cancel karo, ya Pause kar do. Bill ban bhi gaya to Undo / Resume game ka option milega.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="ghost" style={{ flex: 1 }} onClick={() => setConfirmEnd(false)}>Cancel</button>
          {!s.paused && <button className="ghost" style={{ flex: 1 }} onClick={async () => { await act({ action: 'pause', sessionId: s.id }); setConfirmEnd(false); }}>⏸ Pause instead</button>}
          <button style={{ flex: 2 }} onClick={async () => { setConfirmEnd(false); await act({ action: 'endBill', sessionId: s.id }); }}>Yes, End / Make Bill</button>
        </div>
      </div>
    </div>}
  </>;
}
export const statusBadge = t => t.session ? (t.session.paused ? '⏸ PAUSED' : '● LIVE') : t.pendingBill ? '🧾 Bill pending' : 'Free';

'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import QRCode from 'qrcode';

export function useClub(poll = 5000) {
  const [d, setD] = useState(null);
  const load = async () => { const r = await fetch('/api'); if (!r.ok) { location.href = '/login'; return; } setD(await r.json()); };
  useEffect(() => { load(); if (poll) { const t = setInterval(load, poll); return () => clearInterval(t); } }, []);
  const act = async (body) => { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (r.ok) setD(j); else alert(j.error || 'Error'); return r.ok ? j : false; };
  return { d, act, load };
}
export const fmt = m => `${Math.floor(m / 60)}h ${m % 60}m`;
export const rs = n => 'Rs ' + Number(n || 0).toLocaleString();

const NAV = [['/', '🏠', 'Home'], ['/live', '🎱', 'Live'], ['/tables', '🛠', 'Tables'], ['/bills', '🧾', 'Bills'], ['/canteen', '🍵', 'Canteen'], ['/members', '📒', 'Khata'], ['/analytics', '📊', 'Reports'], ['/settings', '⚙️', 'Settings']];
const FULL = { '/': '🏠 Overview', '/live': '🎱 Live Tables', '/tables': '🛠 Tables Setup', '/bills': '🧾 Bills', '/canteen': '🍵 Canteen', '/members': '📒 Members / Khata', '/analytics': '📊 Analytics', '/settings': '⚙️ Settings' };
export function Shell({ d, title, children }) {
  const path = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  // Close drawer on route change, Escape, and lock body scroll while open (mobile).
  useEffect(() => { setMenuOpen(false); }, [path]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = e => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [menuOpen]);
  if (!d) return <div className="wrap">Loading…</div>;
  const logout = async e => { e.preventDefault(); await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'logout' }) }); location.href = '/login'; };
  return <div className="layout">
    {menuOpen && <div className="drawerOverlay" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
    <aside id="sideNav" className={'side' + (menuOpen ? ' open' : '')} aria-label="Main navigation" aria-hidden={undefined}>
      <div style={{ padding: '4px 14px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ fontSize: 20, fontWeight: 900 }}>🎱 SnookerDesk</div>
          <button type="button" className="ghost small drawerClose" aria-label="Close menu" onClick={() => setMenuOpen(false)}>✕</button>
        </div>
        <div className="muted" style={{ fontSize: 13 }}>{d.club.shopName} · {d.club.city}</div></div>
      {NAV.map(([href]) => <a key={href} href={href} onClick={() => setMenuOpen(false)} className={path === href || (href !== '/' && path.startsWith(href)) ? 'on' : ''}>{FULL[href]}</a>)}
      <div style={{ flex: 1 }} />
      <a href="#" onClick={logout}>↩ Logout</a>
    </aside>
    <main className="main">
      <div className="mobileTop">
        <button type="button" className="ghost hamburger" aria-label="Open menu" aria-expanded={menuOpen} aria-controls="sideNav" onClick={() => setMenuOpen(true)}>☰</button>
        <b>🎱 SnookerDesk</b><span className="muted">{d.club.shopName}</span></div>
      <h1 className="pageTitle">{title}</h1>{children}</main>
  </div>;
}
export function Stat({ label, value, sub }) {
  return <div className="card statCard"><div className="muted" style={{ fontSize: 13, fontWeight: 600 }}>{label}</div><div className="big">{value}</div>{sub && <div className="muted" style={{ fontSize: 13 }}>{sub}</div>}</div>;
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
  return <table className="billTable"><tbody>
    <tr><td>🎱 {bill.table} · {bill.minutes} min</td><td style={{ textAlign: 'right' }}>{rs(bill.tableAmount)}</td></tr>
    {(bill.canteen || []).map((c, i) => <tr key={i}><td>🍵 {c.name} ×{c.qty}</td><td style={{ textAlign: 'right' }}>{rs(c.price * c.qty)}</td></tr>)}
    {bill.discount > 0 && <tr><td>🏷️ Discount</td><td style={{ textAlign: 'right', color: '#15803d' }}>−{rs(bill.discount)}</td></tr>}
    <tr><td><b>Total bill</b>{bill.editedAt ? <span className="badge grey" style={{ marginLeft: 8 }}>✏️ Edited</span> : null}</td><td style={{ textAlign: 'right' }}><b style={{ fontSize: 20 }}>{rs(bill.total)}</b></td></tr>
  </tbody></table>;
}

// Admin bill editor: pending bill (player sees update live) + settled bill (audit note, khata balance adjusts).
export function BillEdit({ d, act, bill, onDone }) {
  const rate = bill.ratePerHour || d.club.ratePerHour || 300;
  const [minutes, setMinutes] = useState(bill.minutes);
  const [tableAmount, setTableAmount] = useState(bill.tableAmount);
  const [lines, setLines] = useState((bill.canteen || []).map(c => ({ ...c })));
  const [discount, setDiscount] = useState(bill.discount || 0);
  const [note, setNote] = useState('');
  const [addId, setAddId] = useState('');
  const canteenTotal = lines.reduce((a, c) => a + (+c.price || 0) * (+c.qty || 0), 0);
  const total = Math.max(0, (+tableAmount || 0) + canteenTotal - (+discount || 0));
  const setLine = (i, patch) => setLines(lines.map((c, j) => j === i ? { ...c, ...patch } : c));
  const save = async () => {
    if ((+discount || 0) > (+tableAmount || 0) + canteenTotal) return alert('Discount total se zyada nahi ho sakta');
    const ok = await act({ action: 'editBill', billId: bill.id, minutes: +minutes || 0, tableAmount: +tableAmount || 0, discount: +discount || 0, note, canteen: lines.filter(c => (+c.qty || 0) > 0) });
    if (ok && onDone) onDone();
  };
  return <div style={{ border: '1px dashed #16a34a', borderRadius: 12, padding: 14, marginTop: 12, background: '#fff' }}>
    <b>✏️ Bill edit karo</b>
    <span className="muted" style={{ fontSize: 13 }}> — {bill.status === 'pending' ? 'player ko updated bill live dikhega.' : bill.status === 'khata' ? 'khata balance bhi naye total ke hisaab se adjust ho jayega.' : 'paid bill ka record update ho jayega.'}</span>
    <div className="twoCol" style={{ marginTop: 10 }}>
      <div><label>Table time (minutes)</label>
        <input type="number" min="0" value={minutes} onChange={e => { setMinutes(e.target.value); setTableAmount(Math.round(((+e.target.value || 0) / 60) * rate)); }} /></div>
      <div><label>Table amount (Rs) · rate {rs(rate)}/hr</label>
        <input type="number" min="0" value={tableAmount} onChange={e => setTableAmount(e.target.value)} /></div>
    </div>
    <label>🍵 Canteen items</label>
    {lines.map((c, i) => <div key={i} className="billEditLine">
      <span style={{ flex: 2, fontSize: 14 }}>{c.name}</span>
      <input type="number" min="0" value={c.price} title="Price" style={{ flex: 1, margin: 0 }} onChange={e => setLine(i, { price: +e.target.value || 0 })} />
      <button type="button" className="ghost small" onClick={() => setLine(i, { qty: Math.max(0, (+c.qty || 0) - 1) })}>−</button>
      <b style={{ minWidth: 22, textAlign: 'center' }}>{c.qty}</b>
      <button type="button" className="ghost small" onClick={() => setLine(i, { qty: Math.min(99, (+c.qty || 0) + 1) })}>+</button>
      <span style={{ minWidth: 74, textAlign: 'right', fontSize: 14 }}>{rs((+c.price || 0) * (+c.qty || 0))}</span>
      <button type="button" className="danger small" title="Remove" onClick={() => setLines(lines.filter((_, j) => j !== i))}>✕</button>
    </div>)}
    {!lines.length && <p className="muted" style={{ fontSize: 13, margin: '4px 0 8px' }}>Koi canteen item nahi.</p>}
    <div style={{ display: 'flex', gap: 6 }}>
      <select value={addId} onChange={e => setAddId(e.target.value)} style={{ margin: 0 }}>
        <option value="">+ Canteen item add karo…</option>
        {d.items.map(i => <option key={i.id} value={i.id}>{i.name} · {rs(i.price)}</option>)}
      </select>
      <button type="button" className="ghost" onClick={() => { const it = d.items.find(i => i.id === addId); if (!it) return; const ex = lines.findIndex(c => c.itemId === it.id); if (ex >= 0) setLine(ex, { qty: (+lines[ex].qty || 0) + 1 }); else setLines([...lines, { itemId: it.id, name: it.name, price: it.price, qty: 1 }]); setAddId(''); }}>Add</button>
    </div>
    <div className="twoCol" style={{ marginTop: 10 }}>
      <div><label>🏷️ Discount (Rs)</label><input type="number" min="0" value={discount} onChange={e => setDiscount(e.target.value)} /></div>
      <div><label>Audit note (kyun edit kiya?)</label><input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. 10 min free diye / galat item lag gaya" /></div>
    </div>
    <p style={{ margin: '4px 0 10px' }}>Table {rs(+tableAmount || 0)} + Canteen {rs(canteenTotal)}{(+discount || 0) > 0 ? ` − Discount ${rs(+discount)}` : ''} = <b style={{ fontSize: 18 }}>{rs(total)}</b>
      {total !== bill.total && <span className="muted"> (pehle {rs(bill.total)})</span>}</p>
    <div style={{ display: 'flex', gap: 8 }}>
      <button style={{ flex: 2 }} onClick={save}>💾 Save edited bill · {rs(total)}</button>
      {onDone && <button className="ghost" style={{ flex: 1 }} onClick={onDone}>Cancel</button>}
    </div>
    {bill.edits?.length > 0 && <div className="muted" style={{ fontSize: 12, marginTop: 10 }}>
      {bill.edits.slice().reverse().map((e, i) => <div key={i}>✏️ {new Date(e.at).toLocaleString()} · {rs(e.before.total)} → {rs(e.after.total)}{e.note ? ` · “${e.note}”` : ''}</div>)}
    </div>}
  </div>;
}

// Admin settlement box: shown wherever a pending bill exists.
export function BillBox({ d, act, bill }) {
  const [memberId, setMemberId] = useState('');
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [showKhata, setShowKhata] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  if (!bill) return null;
  return <div style={{ border: '2px solid #16a34a', borderRadius: 14, padding: 14, marginTop: 12, background: '#fbfffc' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>🧾 Bill ban gaya</b><span className="badge live">Payment pending</span></div>
    <p className="muted" style={{ margin: '6px 0' }}>{bill.player} ko bhi yehi bill uske phone par live dikh raha hai.</p>
    <BillBreakdown bill={bill} />
    <div style={{ margin: '10px 0' }}><PayDetails club={d.club} /></div>
    <div className="billActions">
      <button style={{ flex: 1 }} onClick={() => act({ action: 'settleBill', billId: bill.id, pay: 'cash' })}>✅ Cash received</button>
      <button className="ghost" style={{ flex: 1 }} onClick={() => setShowKhata(!showKhata)}>📒 Khate mein daal do</button>
    </div>
    <div className="billActions" style={{ marginTop: 8 }}>
      <button className="ghost" style={{ flex: 1 }} onClick={() => setShowEdit(!showEdit)}>✏️ Edit bill</button>
      <button className="ghost" style={{ flex: 1 }} onClick={() => confirm('Bill galti se ban gaya? Game dobara running ho jayega, bill delete ho jayega.') && act({ action: 'undoBill', billId: bill.id })}>↩ Undo — Resume game</button>
    </div>
    {showEdit && <BillEdit d={d} act={act} bill={bill} onDone={() => setShowEdit(false)} />}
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

// Compact canteen add: one button on the live card, items live inside a modal.
export function CanteenAddButton({ d, act, session }) {
  const [open, setOpen] = useState(false);
  const [qtys, setQtys] = useState({});
  const [busy, setBusy] = useState('');
  if (!d?.items?.length) return <a href="/canteen"><button type="button" className="ghost">🍵 Canteen setup</button></a>;
  const add = async (item) => {
    setBusy(item.id);
    await act({ action: 'addCanteen', sessionId: session.id, itemId: item.id, qty: qtys[item.id] || 1 });
    setBusy('');
  };
  return <>
    <button type="button" className="ghost" onClick={() => setOpen(true)}>🍵 + Canteen</button>
    {open && <div className="modalOverlay" onClick={() => setOpen(false)}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>🍵 Canteen add karo</h3>
          <button type="button" className="ghost small" onClick={() => setOpen(false)}>✕ Close</button>
        </div>
        {session.canteen?.length > 0 && <p className="muted" style={{ fontSize: 13 }}>Abhi bill mein: {session.canteen.map(c => `${c.name} ×${c.qty}`).join(', ')} = <b>{rs(session.canteen.reduce((a, c) => a + c.price * c.qty, 0))}</b></p>}
        <div style={{ marginTop: 12 }}>
          {d.items.map(i => { const q = qtys[i.id] || 1; return <div key={i.id} className="canteenRow">
            <span style={{ flex: 1 }}><b>{i.name}</b><br /><span className="muted" style={{ fontSize: 13 }}>{rs(i.price)}</span></span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" className="ghost small" onClick={() => setQtys({ ...qtys, [i.id]: Math.max(1, q - 1) })}>−</button>
              <b style={{ minWidth: 20, textAlign: 'center' }}>{q}</b>
              <button type="button" className="ghost small" onClick={() => setQtys({ ...qtys, [i.id]: Math.min(20, q + 1) })}>+</button>
            </span>
            <button type="button" disabled={busy === i.id} onClick={() => add(i)}>{busy === i.id ? '…' : `Add ${rs(i.price * q)}`}</button>
          </div>; })}
        </div>
        <button type="button" style={{ width: '100%', marginTop: 14 }} onClick={() => setOpen(false)}>Done</button>
      </div>
    </div>}
  </>;
}

export function RunningControls({ d, act, t, big, extra }) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const s = t.session; if (!s) return null;
  const canteenTotal = (s.canteen || []).reduce((a, c) => a + c.price * c.qty, 0);
  return <>
    <div className="liveActions">
      {extra}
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


// Clean live-operations card: timer, player, running total, Pause, End, compact canteen.
// No QR / rate / setup controls here — those live under /tables (Tables Setup).
export function LiveTableCard({ d, act, t, now }) {
  const s = t.session;
  const canteenTotal = s ? (s.canteen || []).reduce((a, c) => a + c.price * c.qty, 0) : 0;
  return <div className="card liveCard">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <b style={{ fontSize: 17 }}>{t.name}</b>
      <span className={'badge' + (s ? (s.paused ? ' paused' : ' live') : t.pendingBill ? ' paused' : ' grey')}>{statusBadge(t)}</span>
    </div>
    {s ? <>
      <div className="liveTimer">{clock(s, now)}</div>
      <div className="muted" style={{ fontSize: 14 }}>{s.player} · Table {rs(s.amount)}{canteenTotal ? ` + Canteen ${rs(canteenTotal)}` : ''}</div>
      <div style={{ fontSize: 20, fontWeight: 900, marginTop: 2 }}>Total {rs(s.amount + canteenTotal)}</div>
      {s.canteen?.length > 0 && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>🍵 {s.canteen.map(c => `${c.name} ×${c.qty}`).join(' · ')}</div>}
      <RunningControls d={d} act={act} t={t} extra={<CanteenAddButton d={d} act={act} session={s} />} />
    </> : t.pendingBill ? <BillBox d={d} act={act} bill={t.pendingBill} />
      : <>
        <p className="muted" style={{ margin: '14px 0' }}>Table free hai — player QR scan kare, ya yahan se start karo.</p>
        <button style={{ width: '100%' }} onClick={() => act({ action: 'start', tableId: t.id, player: 'Player' })}>▶ Start game</button>
      </>}
  </div>;
}

// Per-table QR: download print-ready PNG poster + print sheet (club + table name on both).
export function QrActions({ d, t, small }) {
  const [busy, setBusy] = useState('');
  const url = () => `${location.origin}/t/${d.club.slug}/${t.id}`;
  const fileBase = () => `${d.club.shopName}-${t.name}-QR`.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
  async function posterPng() {
    const qrUrl = await QRCode.toDataURL(url(), { width: 900, margin: 2, color: { dark: '#111827', light: '#ffffff' } });
    const img = new Image(); await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = qrUrl; });
    const c = document.createElement('canvas'); c.width = 1200; c.height = 1520;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 1200, 1520);
    x.fillStyle = '#16a34a'; x.fillRect(0, 0, 1200, 300);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    x.font = '800 64px Arial'; x.fillText('🎱 ' + d.club.shopName, 600, 130, 1080);
    x.font = '700 44px Arial'; x.fillText(t.name, 600, 215, 1080);
    x.strokeStyle = '#16a34a'; x.lineWidth = 6; x.strokeRect(140, 360, 920, 920);
    x.drawImage(img, 160, 380, 880, 880);
    x.fillStyle = '#14261a'; x.font = '800 52px Arial';
    x.fillText('Scan karo · Start game', 600, 1370, 1080);
    x.fillStyle = '#66796b'; x.font = '400 32px Arial';
    x.fillText('Timer auto chalega — bill yahin phone par aayega', 600, 1430, 1080);
    x.font = '400 26px Arial'; x.fillText(url(), 600, 1480, 1080);
    return c.toDataURL('image/png');
  }
  async function download() {
    setBusy('png');
    try {
      const a = document.createElement('a');
      a.href = await posterPng(); a.download = fileBase() + '.png'; a.click();
    } catch { alert('QR download nahi ho saka, dobara try karo'); }
    setBusy('');
  }
  async function print() {
    setBusy('print');
    try {
      const png = await posterPng();
      const w = window.open('', '_blank');
      if (!w) { alert('Popup block ho gaya — browser mein popups allow karo, ya PNG download karke print karo'); setBusy(''); return; }
      w.document.write(`<!doctype html><html><head><title>${d.club.shopName} — ${t.name} QR</title>
        <style>@page{size:A4;margin:12mm}body{font-family:Arial,sans-serif;text-align:center;margin:0}
        img{width:170mm;max-width:100%}p{color:#66796b}</style></head><body>
        <img src="${png}" alt="${t.name} QR" />
        <p>${d.club.shopName} · ${t.name} · ${url()}</p>
        <script>window.onload=()=>{window.print();}<\/script></body></html>`);
      w.document.close();
    } catch { alert('Print sheet nahi ban saka, PNG download karke print karo'); }
    setBusy('');
  }
  return <div className="qrActions">
    <button type="button" className={'ghost' + (small ? ' small' : '')} style={{ flex: 1 }} disabled={!!busy} onClick={download}>{busy === 'png' ? '⏳ Ban raha hai…' : '⬇ Download QR PNG'}</button>
    <button type="button" className={'ghost' + (small ? ' small' : '')} style={{ flex: 1 }} disabled={!!busy} onClick={print}>{busy === 'print' ? '⏳ Ban raha hai…' : '🖨 Print QR'}</button>
  </div>;
}

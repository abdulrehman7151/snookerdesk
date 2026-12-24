'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [qrs, setQrs] = useState({});
  const [member, setMember] = useState({ name: '', phone: '' });
  const [item, setItem] = useState({ name: '', price: '' });
  const load = async () => { const r = await fetch('/api'); if (!r.ok) return location.href = '/'; setD(await r.json()); };
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!d) return; d.tables.forEach(async t => { const url = `${location.origin}/t/${d.club.slug}/${t.id}`; const img = await QRCode.toDataURL(url, { width: 220 }); setQrs(q => ({ ...q, [t.id]: img })); }); }, [d?.club.slug]);
  const act = async (body) => { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (r.ok) setD(await r.json()); else alert((await r.json()).error); };
  if (!d) return <div className="wrap">Loading…</div>;
  const fmt = m => `${Math.floor(m / 60)}h ${m % 60}m`;
  return <div className="wrap">
    <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
      <div><h2 style={{ margin: 0 }}>🎱 {d.club.shopName}</h2><span className="muted">{d.club.ownerName} · {d.club.city} · Rs {d.club.ratePerHour}/hour</span></div>
      <div style={{ display: 'flex', gap: 8 }}><button className="ghost" onClick={() => act({ action: 'addTable' })}>+ Table</button>
        <button className="ghost" onClick={async () => { await act({ action: 'logout' }); location.href = '/'; }}>Logout</button></div>
    </nav>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', margin: '20px 0' }}>
      {[['Live tables', d.stats.live + ' / ' + d.tables.length], ['Today revenue', 'Rs ' + d.stats.todayRevenue], ['Khata pending', 'Rs ' + d.stats.khataTotal]].map(([k, v]) =>
        <div className="card" key={k}><div className="muted">{k}</div><div className="big">{v}</div></div>)}
    </div>

    <h2>Tables — live timers</h2>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(260px,1fr))' }}>
      {d.tables.map(t => <div className="card" key={t.id}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{t.name}</b>
          <span className={'badge' + (t.session ? ' live' : '')}>{t.session ? '● LIVE' : 'Free'}</span></div>
        {t.session ? <>
          <p className="muted">{t.session.player}</p>
          <div className="big">{fmt(t.session.elapsedMin)}</div>
          <p>Table: <b>Rs {t.session.amount}</b>{t.session.canteen.length > 0 && <> · Canteen: <b>Rs {t.session.canteen.reduce((a, c) => a + c.price * c.qty, 0)}</b><br /><span className="muted">{t.session.canteen.map(c => `${c.name} ×${c.qty}`).join(', ')}</span></>}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {d.items.map(i => <button key={i.id} className="ghost" onClick={() => act({ action: 'addCanteen', sessionId: t.session.id, itemId: i.id })}>+ {i.name} {i.price}</button>)}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button style={{ flex: 1 }} onClick={() => act({ action: 'end', sessionId: t.session.id, pay: 'cash' })}>End · Cash bill</button>
            <button className="ghost" style={{ flex: 1 }} onClick={() => { const m = d.members[0]; if (!m) return alert('Pehle khata member add karo'); act({ action: 'end', sessionId: t.session.id, pay: 'khata', memberId: m.id }); }}>End · Khata</button>
          </div>
        </> : <>
          <p className="muted">Player QR scan karke start karega, ya yahan se start karo:</p>
          <button onClick={() => act({ action: 'start', tableId: t.id, player: 'Player' })}>▶ Start game</button>
          {qrs[t.id] && <div style={{ textAlign: 'center', marginTop: 14 }}><img src={qrs[t.id]} alt="QR" style={{ borderRadius: 12, background: '#fff', padding: 6 }} width="160" />
            <div className="muted" style={{ fontSize: 12 }}>{t.name} QR — print karke table par lagao</div></div>}
        </>}
      </div>)}
    </div>

    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', marginTop: 30 }}>
      <div className="card"><h3>📒 Khata members</h3>
        <table><tbody>{d.members.map(m => <tr key={m.id}><td>{m.name}<br /><span className="muted">{m.phone}</span></td><td><b>Rs {m.balance}</b></td>
          <td>{m.balance > 0 && <button className="ghost" onClick={() => act({ action: 'payKhata', memberId: m.id, amount: m.balance })}>Paid</button>}</td></tr>)}</tbody></table>
        <input placeholder="Member name" value={member.name} onChange={e => setMember({ ...member, name: e.target.value })} />
        <input placeholder="Phone" value={member.phone} onChange={e => setMember({ ...member, phone: e.target.value })} />
        <button onClick={() => { act({ action: 'addMember', ...member }); setMember({ name: '', phone: '' }); }}>Add member</button>
      </div>
      <div className="card"><h3>🍵 Canteen items</h3>
        <table><tbody>{d.items.map(i => <tr key={i.id}><td>{i.name}</td><td>Rs {i.price}</td></tr>)}</tbody></table>
        <input placeholder="Item name" value={item.name} onChange={e => setItem({ ...item, name: e.target.value })} />
        <input placeholder="Price Rs" type="number" value={item.price} onChange={e => setItem({ ...item, price: e.target.value })} />
        <button onClick={() => { act({ action: 'addItem', ...item }); setItem({ name: '', price: '' }); }}>Add item</button>
      </div>
      <div className="card"><h3>🧾 Recent bills</h3>
        <table><tbody>{d.bills.map(b => <tr key={b.id}><td>{b.table} · {b.player}<br /><span className="muted">{b.minutes} min{b.canteenTotal ? ` · canteen Rs ${b.canteenTotal}` : ''}</span></td>
          <td><b>Rs {b.total}</b><br /><span className="badge">{b.paid ? 'Paid' : 'Khata'}</span></td></tr>)}</tbody></table>
        {!d.bills.length && <p className="muted">Abhi koi bill nahi.</p>}
      </div>
    </div>
  </div>;
}

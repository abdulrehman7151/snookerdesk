'use client';
import { useEffect, useState, use } from 'react';
import { BillBreakdown, PayDetails, clock, useNow, rs } from '../../../shell';

export default function TablePage({ params }) {
  const { slug, table } = use(params);
  const [d, setD] = useState(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [dismissed, setDismissed] = useState('');
  const now = useNow();
  const load = async () => { try { const r = await fetch('/api?club=' + slug); setD(await r.json()); } catch {} };
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, []);
  if (!d) return <div className="wrap">Loading…</div>;
  if (d.error) return <div className="wrap"><h2>{d.error}</h2></div>;
  const t = d.tables.find(x => x.id === table);
  if (!t) return <div className="wrap"><h2>Table not found</h2></div>;
  const bill = t.pendingBill || (t.lastBill && t.lastBill.id !== dismissed ? t.lastBill : null);
  async function start() {
    const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start', slug, tableId: table, player: name || 'Player' }) });
    const j = await r.json();
    if (!r.ok) return setMsg(j.error);
    setMsg('✅ Game start! Timer chal raha hai. Owner ko live dikh raha hai.');
    load();
  }
  return <div className="wrap" style={{ maxWidth: 520 }}>
    <div className="card" style={{ textAlign: 'center', marginTop: 40 }}>
      <div style={{ fontSize: 54 }}>🎱</div>
      <h1 style={{ margin: '6px 0' }}>{d.club.shopName}</h1>
      <p className="muted">{t.name} · Rs {t.ratePerHour || d.club.ratePerHour}/hour</p>
      {t.session ? <>
        <span className={'badge ' + (t.session.paused ? 'paused' : 'live')}>{t.session.paused ? '⏸ GAME PAUSED' : '● GAME LIVE'}</span>
        <div className="big" style={{ margin: '14px 0' }}>{clock(t.session, now)}</div>
        <p>Ab tak table bill: <b>{rs(t.session.amount)}</b>
          {t.session.canteen.length > 0 && <><br />Canteen: <b>{rs(t.session.canteen.reduce((a, c) => a + c.price * c.qty, 0))}</b>
          <br /><span className="muted">{t.session.canteen.map(c => `${c.name} ×${c.qty}`).join(', ')}</span></>}</p>
        {t.session.paused && <p><b>⏸ Timer paused hai</b> — paused time ka bill nahi banta.</p>}<p className="muted">Game khatam ho to owner ko batao — woh clock band karega aur bill yahin live aa jayega.</p>
      </> : bill ? <>
        <span className="badge" style={bill.status === 'pending' ? { background: '#fee2e2', color: '#b91c1c' } : {}}>
          {bill.status === 'pending' ? '🧾 BILL — payment pending' : bill.status === 'khata' ? '📒 Khate mein daal diya gaya' : '✅ Bill paid — shukriya!'}
        </span>
        <div style={{ textAlign: 'left', marginTop: 14 }}><BillBreakdown bill={bill} /></div>
        {bill.status === 'pending' && <>
          <div style={{ margin: '14px 0' }}><PayDetails club={d.club} /></div>
          <p className="muted">Cash owner ko dein, ya upar wale account par transfer karke owner ko bata dein. Owner confirm karega to yahan Paid aa jayega.</p>
        </>}
        {bill.status === 'khata' && <p className="muted">{bill.memberName ? `${bill.memberName} ke ` : ''}khata mein {rs(bill.total)} add ho gaya hai.</p>}
        {bill.status !== 'pending' && <button style={{ width: '100%', marginTop: 10 }} onClick={() => setDismissed(bill.id)}>▶ Naya game start karo</button>}
      </> : <>
        <input placeholder="Apna naam (optional)" value={name} onChange={e => setName(e.target.value)} />
        <button style={{ width: '100%', fontSize: 18, padding: 16 }} onClick={start}>▶ Start game</button>
      </>}
      {msg && <p>{msg}</p>}
    </div>
  </div>;
}

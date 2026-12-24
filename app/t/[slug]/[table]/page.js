'use client';
import { useEffect, useState, use } from 'react';
export default function TablePage({ params }) {
  const { slug, table } = use(params);
  const [d, setD] = useState(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const load = async () => { const r = await fetch('/api?club=' + slug); setD(await r.json()); };
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  if (!d) return <div className="wrap">Loading…</div>;
  if (d.error) return <div className="wrap"><h2>{d.error}</h2></div>;
  const t = d.tables.find(x => x.id === table);
  if (!t) return <div className="wrap"><h2>Table not found</h2></div>;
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
        <span className="badge live">● GAME LIVE</span>
        <div className="big" style={{ margin: '14px 0' }}>{Math.floor(t.session.elapsedMin / 60)}h {t.session.elapsedMin % 60}m</div>
        <p>Ab tak bill: <b>Rs {t.session.amount}</b></p>
        <p className="muted">Game khatam ho to owner ko batao — bill auto ban jayega.</p>
      </> : <>
        <input placeholder="Apna naam (optional)" value={name} onChange={e => setName(e.target.value)} />
        <button style={{ width: '100%', fontSize: 18, padding: 16 }} onClick={start}>▶ Start game</button>
      </>}
      {msg && <p>{msg}</p>}
    </div>
  </div>;
}

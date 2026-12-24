'use client';
import { useEffect, useState } from 'react';
import { Shell, Stat, fmt, rs, BillBox, clock, useNow, CanteenQuickAdd, RunningControls, statusBadge, QrActions } from './shell';

export default function Home() {
  const [d, setD] = useState(undefined);
  const now = useNow();
  const load = async () => { const r = await fetch('/api'); setD(r.ok ? await r.json() : null); };
  const act = async (body) => { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (r.ok) setD(j); else alert(j.error || 'Error'); return r.ok; };
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  if (d === undefined) return <div className="wrap">Loading…</div>;
  if (!d) return <div className="wrap">
    <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <h2>🎱 SnookerDesk</h2>
      <div style={{ display: 'flex', gap: 8 }}><a href="/login"><button className="ghost">Login</button></a><a href="/signup"><button>Create account</button></a></div>
    </nav>
    <div style={{ maxWidth: 720, margin: '60px auto', textAlign: 'center' }}>
      <span className="badge">No register. No time bhoolna.</span>
      <h1 style={{ fontSize: 52, lineHeight: 1.05 }}>Har table ka timer, bill aur khata — <span style={{ color: '#16a34a' }}>sab phone par.</span></h1>
      <p className="muted" style={{ fontSize: 18 }}>Player table ka QR scan karke game start karta hai. Timer auto chalta hai, owner ko har table live dikhta hai, game end par bill auto — canteen bhi usi bill mein, udhaar member ke khata mein.</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 24 }}>
        <a href="/signup"><button style={{ padding: '14px 26px', fontSize: 16 }}>Create my club account</button></a>
        <button className="ghost" style={{ padding: '14px 26px', fontSize: 16 }} onClick={async () => { await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'demo' }) }); location.href = '/'; }}>Try live demo</button>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', marginTop: 44, textAlign: 'left' }}>
        {[['📷 QR per table', 'Scan, Start game — timer auto'], ['⏱️ Live timers', 'Sab tables ek screen par'], ['🧾 Auto bill', 'Table time + canteen ek bill'], ['📊 Analytics', 'Revenue, peak hours, khata']].map(([t, s]) =>
          <div className="card" key={t}><b>{t}</b><p className="muted" style={{ margin: '6px 0 0' }}>{s}</p></div>)}
      </div>
    </div>
  </div>;
  const week = d.bills.filter(b => Date.now() - b.endedAt < 7 * 864e5 && b.paid).reduce((a, b) => a + b.total, 0);
  return <Shell d={d} title={`Assalam-o-Alaikum, ${d.club.ownerName.split(' ')[0]} 👋`}>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))' }}>
      <Stat label="Live tables" value={`${d.stats.live} / ${d.tables.length}`} sub="abhi chal rahe hain" />
      <Stat label="Today revenue" value={rs(d.stats.todayRevenue)} sub="paid bills" />
      <Stat label="Last 7 days" value={rs(week)} />
      <Stat label="Khata pending" value={rs(d.stats.khataTotal)} sub={`${d.members.length} members`} />
    </div>
    <h2 style={{ marginTop: 30 }}>Tables — live</h2>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))' }}>
      {d.tables.map(t => <div key={t.id} className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{t.name}</b><span className={'badge' + (t.session ? (t.session.paused ? ' paused' : ' live') : '')}>{statusBadge(t)}</span></div>
        {t.session ? <><div className="big" style={{ marginTop: 10 }}>{clock(t.session, now)}</div><div className="muted">{t.session.player} · {rs(t.session.amount)}{t.session.canteen.length ? ` + canteen ${rs(t.session.canteen.reduce((a,c)=>a+c.price*c.qty,0))}` : ''}</div>
          <CanteenQuickAdd d={d} act={act} session={t.session} /><RunningControls d={d} act={act} t={t} /></>
          : t.pendingBill ? <BillBox d={d} act={act} bill={t.pendingBill} />
          : <><p className="muted">Rs {t.ratePerHour || d.club.ratePerHour}/hour · QR ready</p>
            <button className="ghost" style={{ width: '100%' }} onClick={() => act({ action: 'start', tableId: t.id, player: 'Player' })}>▶ Start game</button></>}
        <QrActions d={d} t={t} small />
        <a href={`/tables/${t.id}`} style={{ display: 'inline-block', marginTop: 10, fontSize: 13 }}>Table page / QR →</a>
      </div>)}
    </div>
    <h2 style={{ marginTop: 30 }}>Recent bills</h2>
    <div className="card"><table><tbody>
      {d.bills.slice(0, 5).map(b => <tr key={b.id}><td>{b.table} · {b.player}</td><td className="muted">{b.minutes} min</td><td><b>{rs(b.total)}</b></td><td><span className="badge">{b.status === 'pending' ? 'Pending' : b.status === 'khata' ? 'Khata' : 'Paid'}</span></td></tr>)}
      {!d.bills.length && <tr><td className="muted">Abhi koi bill nahi — pehla game start karo.</td></tr>}
    </tbody></table></div>
  </Shell>;
}

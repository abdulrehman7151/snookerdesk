'use client';
import { useEffect, useState } from 'react';
import { Shell, Stat, rs, useNow, LiveTableCard } from './shell';

export default function Home() {
  const [d, setD] = useState(undefined);
  const now = useNow();
  const load = async () => { const r = await fetch('/api'); setD(r.ok ? await r.json() : null); };
  const act = async (body) => { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (r.ok) setD(j); else alert(j.error || 'Error'); return r.ok; };
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  if (d === undefined) return <div className="wrap">Loading…</div>;
  if (!d) return <div className="wrap">
    <nav className="landingNav">
      <h2>🎱 SnookerDesk</h2>
      <div className="landingNavActions"><a href="/login"><button className="ghost">Login</button></a><a href="/signup"><button>Create account</button></a></div>
    </nav>
    <div className="hero">
      <span className="badge">No register. No time bhoolna.</span>
      <h1 className="heroTitle">Har table ka timer, bill aur khata — <span style={{ color: '#16a34a' }}>sab phone par.</span></h1>
      <p className="muted heroSub">Player table ka QR scan karke game start karta hai. Timer auto chalta hai, owner ko har table live dikhta hai, game end par bill auto — canteen bhi usi bill mein, udhaar member ke khata mein.</p>
      <div className="heroCtas">
        <a href="/signup"><button>Create my club account</button></a>
        <button className="ghost" onClick={async () => { await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'demo' }) }); location.href = '/'; }}>Try live demo</button>
      </div>
      <div className="grid featureGrid">
        {[['📷 QR per table', 'Scan, Start game — timer auto'], ['⏱️ Live timers', 'Sab tables ek screen par'], ['🧾 Auto bill', 'Table time + canteen ek bill'], ['📊 Analytics', 'Revenue, peak hours, khata']].map(([t, s]) =>
          <div className="card" key={t}><b>{t}</b><p className="muted" style={{ margin: '6px 0 0' }}>{s}</p></div>)}
      </div>
    </div>
  </div>;
  const week = d.bills.filter(b => Date.now() - b.endedAt < 7 * 864e5 && b.paid).reduce((a, b) => a + b.total, 0);
  return <Shell d={d} title={`Assalam-o-Alaikum, ${d.club.ownerName.split(' ')[0]} 👋`}>
    <div className="grid statGrid">
      <Stat label="Live tables" value={`${d.stats.live} / ${d.tables.length}`} sub="abhi chal rahe hain" />
      <Stat label="Today revenue" value={rs(d.stats.todayRevenue)} sub="paid bills" />
      <Stat label="Last 7 days" value={rs(week)} />
      <Stat label="Khata pending" value={rs(d.stats.khataTotal)} sub={`${d.members.length} members`} />
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 30 }}>
      <h2 style={{ margin: 0 }}>🎱 Live tables</h2><a href="/live">Open Live Tables →</a>
    </div>
    <div className="liveGrid" style={{ marginTop: 14 }}>
      {d.tables.map(t => <LiveTableCard key={t.id} d={d} act={act} t={t} now={now} />)}
    </div>
    {!d.tables.length && <div className="card"><p className="muted">Abhi koi table nahi. <a href="/tables">Tables Setup</a> mein pehli table add karo.</p></div>}
    <h2 style={{ marginTop: 30 }}>Recent bills</h2>
    <div className="card tableCard"><table className="dataTable recentTable"><tbody>
      {d.bills.slice(0, 5).map(b => <tr key={b.id}><td>{b.table} · {b.player}</td><td className="muted">{b.minutes} min</td><td><b>{rs(b.total)}</b></td><td><span className="badge">{b.status === 'pending' ? 'Pending' : b.status === 'khata' ? 'Khata' : 'Paid'}</span></td></tr>)}
      {!d.bills.length && <tr><td className="muted">Abhi koi bill nahi — pehla game start karo.</td></tr>}
    </tbody></table></div>
  </Shell>;
}

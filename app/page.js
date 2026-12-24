'use client';
import { useEffect, useState } from 'react';
import { Shell, Stat, fmt, rs } from './shell';

export default function Home() {
  const [d, setD] = useState(undefined);
  useEffect(() => { fetch('/api').then(async r => setD(r.ok ? await r.json() : null)); }, []);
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
      {d.tables.map(t => <a key={t.id} href={`/tables/${t.id}`} className="card" style={{ color: 'inherit' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{t.name}</b><span className={'badge' + (t.session ? ' live' : '')}>{t.session ? '● LIVE' : 'Free'}</span></div>
        {t.session ? <><div className="big" style={{ marginTop: 10 }}>{fmt(t.session.elapsedMin)}</div><div className="muted">{t.session.player} · {rs(t.session.amount)}</div></>
          : <p className="muted">Rs {t.ratePerHour || d.club.ratePerHour}/hour · QR ready</p>}
      </a>)}
    </div>
    <h2 style={{ marginTop: 30 }}>Recent bills</h2>
    <div className="card"><table><tbody>
      {d.bills.slice(0, 5).map(b => <tr key={b.id}><td>{b.table} · {b.player}</td><td className="muted">{b.minutes} min</td><td><b>{rs(b.total)}</b></td><td><span className="badge">{b.paid ? 'Paid' : 'Khata'}</span></td></tr>)}
      {!d.bills.length && <tr><td className="muted">Abhi koi bill nahi — pehla game start karo.</td></tr>}
    </tbody></table></div>
  </Shell>;
}

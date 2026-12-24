'use client';
import { Shell, useClub, rs, Stat } from '../shell';
export default function Analytics() {
  const { d } = useClub(0);
  if (!d) return <Shell d={d} title="📊 Analytics" />;
  const now = Date.now(), paid = d.bills.filter(b => b.paid);
  const sum = (from) => paid.filter(b => b.endedAt >= from).reduce((a, b) => a + b.total, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => { const dt = new Date(today.getTime() - (6 - i) * 864e5); return { label: dt.toLocaleDateString('en', { weekday: 'short' }), total: paid.filter(b => new Date(b.endedAt).toDateString() === dt.toDateString()).reduce((a, b) => a + b.total, 0) }; });
  const maxDay = Math.max(1, ...days.map(x => x.total));
  const hours = Array(24).fill(0); d.sessions.forEach(s => hours[new Date(s.startedAt).getHours()]++);
  const maxHour = Math.max(1, ...hours);
  const peak = hours.indexOf(Math.max(...hours));
  const tableStats = d.tables.map(t => { const bs = d.bills.filter(b => b.table === t.name); return { name: t.name, games: bs.length, mins: bs.reduce((a, b) => a + b.minutes, 0), revenue: bs.filter(b => b.paid).reduce((a, b) => a + b.total, 0) }; });
  const maxMins = Math.max(1, ...tableStats.map(t => t.mins));
  const items = {}; d.bills.forEach(b => (b.canteen || []).forEach(c => { items[c.name] = items[c.name] || { qty: 0, total: 0 }; items[c.name].qty += c.qty; items[c.name].total += c.price * c.qty; }));
  const topItems = Object.entries(items).sort((a, b) => b[1].qty - a[1].qty).slice(0, 5);
  const maxQty = Math.max(1, ...topItems.map(([, v]) => v.qty));
  return <Shell d={d} title="📊 Analytics">
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(190px,100%),1fr))' }}>
      <Stat label="Revenue today" value={rs(sum(today.getTime()))} />
      <Stat label="Revenue 7 days" value={rs(sum(now - 7 * 864e5))} />
      <Stat label="Revenue 30 days" value={rs(sum(now - 30 * 864e5))} />
      <Stat label="Khata pending" value={rs(d.stats.khataTotal)} />
      <Stat label="Total games" value={d.bills.length} />
      <Stat label="Peak hour" value={d.sessions.length ? `${peak}:00` : '—'} sub="sab se zyada games start" />
    </div>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(320px,100%),1fr))', marginTop: 16 }}>
      <div className="card"><h3 style={{ marginTop: 0 }}>Revenue — last 7 days</h3>
        <div className="bar">{days.map(x => <div key={x.label} style={{ height: `${Math.max(3, x.total / maxDay * 100)}%` }} title={`${x.label}: ${rs(x.total)}`} />)}</div>
        <div style={{ display: 'flex', gap: 6 }}>{days.map(x => <div key={x.label} style={{ flex: 1, textAlign: 'center' }} className="muted"><small>{x.label}<br />{x.total || ''}</small></div>)}</div></div>
      <div className="card"><h3 style={{ marginTop: 0 }}>Peak hours (games started)</h3>
        <div className="bar" style={{ height: 110 }}>{hours.map((h, i) => <div key={i} style={{ height: `${Math.max(2, h / maxHour * 100)}%`, background: i === peak && h ? '#15803d' : '#bbf7d0' }} title={`${i}:00 — ${h} games`} />)}</div>
        <div className="muted"><small>12am · 6am · 12pm · 6pm · 11pm</small></div></div>
      <div className="card"><h3 style={{ marginTop: 0 }}>Table utilization</h3>
        {tableStats.map(t => <div key={t.name} style={{ marginBottom: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{t.name}</b><span className="muted">{t.games} games · {t.mins} min · {rs(t.revenue)}</span></div>
          <div className="hbar"><div style={{ width: `${t.mins / maxMins * 100}%` }} /></div></div>)}
        {!d.bills.length && <p className="muted">Games khelo, data yahan aayega.</p>}</div>
      <div className="card"><h3 style={{ marginTop: 0 }}>Top canteen items</h3>
        {topItems.map(([name, v]) => <div key={name} style={{ marginBottom: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{name}</b><span className="muted">×{v.qty} · {rs(v.total)}</span></div>
          <div className="hbar"><div style={{ width: `${v.qty / maxQty * 100}%` }} /></div></div>)}
        {!topItems.length && <p className="muted">Abhi canteen sales nahi.</p>}</div>
    </div>
  </Shell>;
}

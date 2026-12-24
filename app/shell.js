'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export function useClub(poll = 15000) {
  const [d, setD] = useState(null);
  const load = async () => { const r = await fetch('/api'); if (!r.ok) { location.href = '/login'; return; } setD(await r.json()); };
  useEffect(() => { load(); if (poll) { const t = setInterval(load, poll); return () => clearInterval(t); } }, []);
  const act = async (body) => { const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = await r.json(); if (r.ok) setD(j); else alert(j.error || 'Error'); return r.ok; };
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

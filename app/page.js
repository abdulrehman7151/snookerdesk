'use client';
import { useState } from 'react';
export default function Home() {
  const [mode, setMode] = useState('signup');
  const [f, setF] = useState({ ownerName: '', phone: '', email: '', password: '', shopName: '', city: '', address: '', tableCount: 6, ratePerHour: 300 });
  const [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  async function submit(action) {
    setErr('');
    const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...f }) });
    const d = await r.json();
    if (!r.ok) return setErr(d.error || 'Something went wrong');
    location.href = '/dashboard';
  }
  return <div className="wrap">
    <nav style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <h2>🎱 SnookerDesk</h2><button className="ghost" onClick={() => submit('demo')}>Try live demo</button>
    </nav>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', marginTop: 30 }}>
      <div>
        <span className="badge">No register. No time bhoolna.</span>
        <h1 style={{ fontSize: 48, lineHeight: 1.05 }}>Har table ka timer,<br />bill aur khata —<br /><span style={{ color: '#3ddc84' }}>sab phone par.</span></h1>
        <p className="muted" style={{ fontSize: 18 }}>Player table ka QR scan karke game start karta hai. Timer auto chalta hai. Owner ko har table live dikhta hai. Game end par bill auto — canteen bhi usi bill mein. Udhaar member ke khata mein.</p>
        {['📷 Har table par QR — scan, Start game', '⏱️ Live timers, sab tables ek screen par', '🧾 Auto bill: table time + canteen', '📒 Khata / udhaar member account'].map(x => <p key={x} style={{ fontSize: 17 }}>{x}</p>)}
      </div>
      <div className="card">
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button className={mode === 'signup' ? '' : 'ghost'} onClick={() => setMode('signup')}>Create account</button>
          <button className={mode === 'login' ? '' : 'ghost'} onClick={() => setMode('login')}>Login</button>
        </div>
        {mode === 'signup' && <>
          <h3>Owner details</h3>
          <label>Owner name *</label><input value={f.ownerName} onChange={set('ownerName')} placeholder="e.g. Ahmed Khan" />
          <label>WhatsApp / phone *</label><input value={f.phone} onChange={set('phone')} placeholder="03xx-xxxxxxx" />
          <h3>Snooker shop details</h3>
          <label>Club / shop name *</label><input value={f.shopName} onChange={set('shopName')} placeholder="e.g. Star Snooker Club" />
          <label>City *</label><input value={f.city} onChange={set('city')} placeholder="e.g. Lahore" />
          <label>Address</label><input value={f.address} onChange={set('address')} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div><label>Tables</label><input type="number" value={f.tableCount} onChange={set('tableCount')} /></div>
            <div><label>Rate / hour (Rs)</label><input type="number" value={f.ratePerHour} onChange={set('ratePerHour')} /></div>
          </div>
        </>}
        <label>Email *</label><input value={f.email} onChange={set('email')} type="email" />
        <label>Password *</label><input value={f.password} onChange={set('password')} type="password" />
        {err && <p style={{ color: '#fca5a5' }}>{err}</p>}
        <button style={{ width: '100%' }} onClick={() => submit(mode)}>{mode === 'signup' ? 'Create my club account' : 'Login'}</button>
      </div>
    </div>
  </div>;
}

'use client';
import { useState } from 'react';
export default function Signup() {
  const [f, setF] = useState({ ownerName: '', phone: '', email: '', password: '', shopName: '', city: '', address: '' });
  const [err, setErr] = useState('');
  const set = k => e => setF({ ...f, [k]: e.target.value });
  async function submit() {
    const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'signup', ...f }) });
    const d = await r.json(); if (!r.ok) return setErr(d.error); location.href = '/settings';
  }
  return <div className="wrap" style={{ maxWidth: 560 }}>
    <h2>🎱 SnookerDesk</h2>
    <div className="card">
      <h1 style={{ marginTop: 0, fontSize: 26 }}>Create account</h1>
      <p className="muted">Sirf owner aur shop ki basic details. Tables, rates aur canteen andar app mein set karoge.</p>
      <h3>Owner details</h3>
      <label>Owner name *</label><input value={f.ownerName} onChange={set('ownerName')} placeholder="e.g. Ahmed Khan" />
      <label>WhatsApp / phone *</label><input value={f.phone} onChange={set('phone')} placeholder="03xx-xxxxxxx" />
      <label>Email *</label><input value={f.email} onChange={set('email')} type="email" />
      <label>Password *</label><input value={f.password} onChange={set('password')} type="password" />
      <h3>Snooker shop details</h3>
      <label>Club / shop name *</label><input value={f.shopName} onChange={set('shopName')} placeholder="e.g. Star Snooker Club" />
      <label>City *</label><input value={f.city} onChange={set('city')} placeholder="e.g. Lahore" />
      <label>Address</label><input value={f.address} onChange={set('address')} />
      {err && <p style={{ color: '#b91c1c' }}>{err}</p>}
      <button style={{ width: '100%', padding: 14 }} onClick={submit}>Create my club account</button>
      <p className="muted" style={{ textAlign: 'center' }}>Already account hai? <a href="/login">Login</a></p>
    </div>
  </div>;
}

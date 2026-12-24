'use client';
import { useState } from 'react';
export default function Login() {
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  async function submit(action) {
    const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...f }) });
    const d = await r.json(); if (!r.ok) return setErr(d.error); location.href = '/';
  }
  return <div className="wrap" style={{ maxWidth: 460 }}>
    <h2>🎱 SnookerDesk</h2>
    <div className="card">
      <h1 style={{ marginTop: 0, fontSize: 26 }}>Login</h1>
      <label>Email</label><input value={f.email} onChange={e => setF({ ...f, email: e.target.value })} type="email" />
      <label>Password</label><input value={f.password} onChange={e => setF({ ...f, password: e.target.value })} type="password" />
      {err && <p style={{ color: '#b91c1c' }}>{err}</p>}
      <button style={{ width: '100%', padding: 14 }} onClick={() => submit('login')}>Login</button>
      <button className="ghost" style={{ width: '100%', padding: 14, marginTop: 10 }} onClick={() => submit('demo')}>Try live demo</button>
      <p className="muted" style={{ textAlign: 'center' }}>New club? <a href="/signup">Create account</a></p>
    </div>
  </div>;
}

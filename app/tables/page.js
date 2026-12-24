'use client';
import { useState } from 'react';
import { Shell, useClub, statusBadge, QrActions } from '../shell';

// Management only: add / edit / delete tables, rates, QR download & print.
// Live game controls (timer, pause, bill, canteen) live on /live.
function SetupCard({ d, act, t }) {
  const [edit, setEdit] = useState(null);
  const busy = !!(t.session || t.pendingBill);
  const name = edit?.name ?? t.name;
  const rate = edit?.ratePerHour ?? t.ratePerHour ?? d.club.ratePerHour;
  return <div className="card">
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <b style={{ fontSize: 17 }}>{t.name}</b>
      <span className={'badge' + (t.session ? (t.session.paused ? ' paused' : ' live') : t.pendingBill ? ' paused' : ' grey')}>{statusBadge(t)}</span>
    </div>
    {busy && <p className="muted" style={{ fontSize: 13 }}>Game chal raha hai — timer, bill aur canteen <a href="/live">Live Tables</a> par hai.</p>}
    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10, marginTop: 10 }}>
      <div><label>Table name</label>
        <input value={name} style={{ marginBottom: 0 }} onChange={e => setEdit({ name: e.target.value, ratePerHour: rate })} /></div>
      <div><label>Rate / hour (Rs)</label>
        <input type="number" value={rate} style={{ marginBottom: 0 }} onChange={e => setEdit({ name, ratePerHour: e.target.value })} /></div>
    </div>
    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
      <button className="ghost" style={{ flex: 1 }} disabled={!edit}
        onClick={async () => { if (await act({ action: 'editTable', tableId: t.id, name, ratePerHour: rate })) setEdit(null); }}>
        {edit ? '💾 Save changes' : 'Saved ✓'}</button>
      <a href={`/tables/${t.id}`} style={{ flex: 1 }}><button className="ghost" style={{ width: '100%' }}>QR page</button></a>
      {!busy && <button className="danger" onClick={() => confirm(t.name + ' delete kar dein?') && act({ action: 'deleteTable', tableId: t.id })}>Delete</button>}
    </div>
    <QrActions d={d} t={t} small />
  </div>;
}

export default function Tables() {
  const { d, act } = useClub(0);
  const [f, setF] = useState({ name: '', ratePerHour: '' });
  return <Shell d={d} title="🛠 Tables Setup">
    <p className="muted" style={{ marginTop: -8 }}>Yahan tables, rates aur QR set hote hain. Game chalana, bill banana → <a href="/live">🎱 Live Tables</a></p>
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Add table</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: 10, alignItems: 'end' }}>
        <div><label>Table name</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder={`Table ${(d?.tables.length || 0) + 1}`} style={{ marginBottom: 0 }} /></div>
        <div><label>Rate / hour (Rs)</label><input type="number" value={f.ratePerHour} onChange={e => setF({ ...f, ratePerHour: e.target.value })} placeholder="300" style={{ marginBottom: 0 }} /></div>
        <button onClick={async () => { if (await act({ action: 'addTable', ...f })) setF({ name: '', ratePerHour: '' }); }}>+ Add table</button>
      </div>
    </div>
    <div className="setupGrid">
      {d?.tables.map(t => <SetupCard key={t.id} d={d} act={act} t={t} />)}
    </div>
    {d && !d.tables.length && <p className="muted">Abhi koi table nahi — upar se pehli table add karo.</p>}
  </Shell>;
}

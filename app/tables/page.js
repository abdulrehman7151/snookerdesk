'use client';
import { useState } from 'react';
import { Shell, useClub, fmt, rs, BillBox, clock, useNow, CanteenQuickAdd, RunningControls, statusBadge, QrActions } from '../shell';
export default function Tables() {
  const { d, act } = useClub();
  const [f, setF] = useState({ name: '', ratePerHour: '' });
  const now = useNow();
  return <Shell d={d} title="🎱 Tables">
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Add table</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: 10, alignItems: 'end' }}>
        <div><label>Table name</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder={`Table ${(d?.tables.length || 0) + 1}`} style={{ marginBottom: 0 }} /></div>
        <div><label>Rate / hour (Rs)</label><input type="number" value={f.ratePerHour} onChange={e => setF({ ...f, ratePerHour: e.target.value })} placeholder="300" style={{ marginBottom: 0 }} /></div>
        <button onClick={async () => { if (await act({ action: 'addTable', ...f })) setF({ name: '', ratePerHour: '' }); }}>+ Add</button>
      </div>
    </div>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))' }}>
      {d?.tables.map(t => <div className="card" key={t.id}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{t.name}</b><span className={'badge' + (t.session ? (t.session.paused ? ' paused' : ' live') : '')}>{statusBadge(t)}</span></div>
        <p className="muted">Rs {t.ratePerHour || d.club.ratePerHour}/hour</p>
        {t.session && <><div className="big">{clock(t.session, now)}</div><p>{t.session.player} · <b>{rs(t.session.amount)}</b>{t.session.canteen.length ? ` + canteen ${rs(t.session.canteen.reduce((a,c)=>a+c.price*c.qty,0))}` : ''}</p><CanteenQuickAdd d={d} act={act} session={t.session} /><RunningControls d={d} act={act} t={t} /></>}
        {t.pendingBill && <BillBox d={d} act={act} bill={t.pendingBill} />}
        <QrActions d={d} t={t} small />
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <a href={`/tables/${t.id}`}><button className="ghost small">Open / QR</button></a>
          {!t.session && !t.pendingBill && <button className="small" onClick={() => act({ action: 'start', tableId: t.id, player: 'Player' })}>▶ Start</button>}
          {!t.session && !t.pendingBill && <button className="danger small" onClick={() => confirm(t.name + ' delete?') && act({ action: 'deleteTable', tableId: t.id })}>Delete</button>}
        </div>
      </div>)}
    </div>
  </Shell>;
}

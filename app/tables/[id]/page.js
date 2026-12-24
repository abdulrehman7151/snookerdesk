'use client';
import { use, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Shell, useClub, fmt, rs, BillBox, clock, useNow, CanteenQuickAdd, RunningControls, statusBadge, QrActions } from '../../shell';
export default function TableDetail({ params }) {
  const { id } = use(params);
  const { d, act } = useClub();
  const [qr, setQr] = useState('');
  const [edit, setEdit] = useState(null);
  const now = useNow();
  useEffect(() => { if (d) QRCode.toDataURL(`${location.origin}/t/${d.club.slug}/${id}`, { width: 260 }).then(setQr); }, [d?.club.slug]);
  const t = d?.tables.find(x => x.id === id);
  return <Shell d={d} title={t ? `🎱 ${t.name}` : 'Table'}>
    {d && !t && <p>Table not found. <a href="/tables">Back to tables</a></p>}
    {t && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))' }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Status</b><span className={'badge' + (t.session ? (t.session.paused ? ' paused' : ' live') : '')}>{statusBadge(t)}</span></div>
        {t.session ? <>
          <div className="big" style={{ margin: '14px 0' }}>{clock(t.session, now)}</div>
          <p>{t.session.player} · Table <b>{rs(t.session.amount)}</b>{t.session.canteen.length > 0 && <> · Canteen <b>{rs(t.session.canteen.reduce((a, c) => a + c.price * c.qty, 0))}</b><br /><span className="muted">{t.session.canteen.map(c => `${c.name} ×${c.qty}`).join(', ')}</span></>}</p>
          <CanteenQuickAdd d={d} act={act} session={t.session} />
          <RunningControls d={d} act={act} t={t} big />
          <p className="muted" style={{ fontSize: 13 }}>End par pehle confirmation aayegi. Bill bante hi player ke phone par bhi yehi bill live dikhega — phir Cash received, Khate mein daal do, ya galti ho to Undo / Resume game.</p>
        </> : t.pendingBill ? <BillBox d={d} act={act} bill={t.pendingBill} /> : <>
          <p className="muted">Player QR scan karke start karega, ya yahan se:</p>
          <button onClick={() => act({ action: 'start', tableId: t.id, player: 'Player' })}>▶ Start game</button>
        </>}
        <hr style={{ border: 0, borderTop: '1px solid #edf2ed', margin: '20px 0' }} />
        <h3>Table settings</h3>
        <label>Name</label><input value={edit?.name ?? t.name} onChange={e => setEdit({ name: e.target.value, ratePerHour: edit?.ratePerHour ?? t.ratePerHour ?? d.club.ratePerHour })} />
        <label>Rate / hour (Rs)</label><input type="number" value={edit?.ratePerHour ?? t.ratePerHour ?? d.club.ratePerHour} onChange={e => setEdit({ name: edit?.name ?? t.name, ratePerHour: e.target.value })} />
        <button className="ghost" onClick={() => act({ action: 'editTable', tableId: t.id, ...(edit || {}) })}>Save table</button>
      </div>
      <div className="card" style={{ textAlign: 'center' }}>
        <h3 style={{ marginTop: 0 }}>Table QR</h3>
        {qr && <img src={qr} alt="QR" width="230" style={{ border: '1px solid #e2ebe3', borderRadius: 14, padding: 8 }} />}
        <p className="muted">Print karke {t.name} par lagao.<br />Player scan → Start game → timer auto.</p>
        <p style={{ fontSize: 13, wordBreak: 'break-all' }}>/t/{d.club.slug}/{t.id}</p>
        <QrActions d={d} t={t} />
      </div>
    </div>}
  </Shell>;
}

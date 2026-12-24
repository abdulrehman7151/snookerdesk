'use client';
import { use, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Shell, useClub, fmt, rs, BillBox, clock, useNow } from '../../shell';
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
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><b>Status</b><span className={'badge' + (t.session ? ' live' : '')}>{t.session ? '● LIVE' : t.pendingBill ? '🧾 Bill pending' : 'Free'}</span></div>
        {t.session ? <>
          <div className="big" style={{ margin: '14px 0' }}>{clock(t.session.startedAt, now)}</div>
          <p>{t.session.player} · Table <b>{rs(t.session.amount)}</b>{t.session.canteen.length > 0 && <> · Canteen <b>{rs(t.session.canteen.reduce((a, c) => a + c.price * c.qty, 0))}</b><br /><span className="muted">{t.session.canteen.map(c => `${c.name} ×${c.qty}`).join(', ')}</span></>}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{d.items.map(i => <button key={i.id} className="ghost small" onClick={() => act({ action: 'addCanteen', sessionId: t.session.id, itemId: i.id })}>+ {i.name} {i.price}</button>)}</div>
          <button style={{ width: '100%', marginTop: 14, fontSize: 16, padding: 14 }} onClick={() => act({ action: 'endBill', sessionId: t.session.id })}>⏹ End / Make Bill — clock band karo</button>
          <p className="muted" style={{ fontSize: 13 }}>Bill bante hi player ke phone par bhi yehi bill live dikhega. Phir Cash received ya Khate mein daal do.</p>
          <label style={{ display: 'block', marginTop: 14 }}>Ya khata mein daalo</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <select value={memberId} onChange={e => setMemberId(e.target.value)} style={{ marginBottom: 0 }}><option value="">Member choose karo</option>{d.members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <button className="ghost" onClick={() => memberId ? act({ action: 'end', sessionId: t.session.id, pay: 'khata', memberId }) : alert('Member choose karo, ya Members page se add karo')}>End · Khata</button>
          </div>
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
      </div>
    </div>}
  </Shell>;
}

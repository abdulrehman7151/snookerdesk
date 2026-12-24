'use client';
import { use, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Shell, useClub, statusBadge, QrActions } from '../../shell';

// Table setup detail: QR + name/rate settings. Live controls are on /live.
export default function TableDetail({ params }) {
  const { id } = use(params);
  const { d, act } = useClub(0);
  const [qr, setQr] = useState('');
  const [edit, setEdit] = useState(null);
  useEffect(() => { if (d) QRCode.toDataURL(`${location.origin}/t/${d.club.slug}/${id}`, { width: 260 }).then(setQr); }, [d?.club.slug]);
  const t = d?.tables.find(x => x.id === id);
  return <Shell d={d} title={t ? `🛠 ${t.name} — Setup` : 'Table'}>
    {d && !t && <p>Table not found. <a href="/tables">Back to Tables Setup</a></p>}
    {t && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(300px,100%),1fr))' }}>
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Table QR</h3>
          <span className={'badge' + (t.session ? (t.session.paused ? ' paused' : ' live') : t.pendingBill ? ' paused' : ' grey')}>{statusBadge(t)}</span>
        </div>
        {qr && <img src={qr} alt="QR" width="230" style={{ border: '1px solid #e2ebe3', borderRadius: 14, padding: 8, marginTop: 14 }} />}
        <p className="muted">Print karke {t.name} par lagao.<br />Player scan → Start game → timer auto.</p>
        <p style={{ fontSize: 13, wordBreak: 'break-all' }}>/t/{d.club.slug}/{t.id}</p>
        <QrActions d={d} t={t} />
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Table settings</h3>
        <label>Name</label><input value={edit?.name ?? t.name} onChange={e => setEdit({ name: e.target.value, ratePerHour: edit?.ratePerHour ?? t.ratePerHour ?? d.club.ratePerHour })} />
        <label>Rate / hour (Rs)</label><input type="number" value={edit?.ratePerHour ?? t.ratePerHour ?? d.club.ratePerHour} onChange={e => setEdit({ name: edit?.name ?? t.name, ratePerHour: e.target.value })} />
        <button className="ghost" style={{ width: '100%' }} onClick={async () => { if (await act({ action: 'editTable', tableId: t.id, ...(edit || {}) })) setEdit(null); }}>💾 Save table</button>
        <hr style={{ border: 0, borderTop: '1px solid #edf2ed', margin: '20px 0' }} />
        <p className="muted" style={{ fontSize: 14 }}>Timer, Pause, End / Make Bill aur canteen — ye sab live game ke controls hain:</p>
        <a href="/live"><button style={{ width: '100%' }}>🎱 Open Live Tables</button></a>
        <p style={{ marginTop: 14 }}><a href="/tables">← All tables setup</a></p>
      </div>
    </div>}
  </Shell>;
}

'use client';
import { useEffect, useState } from 'react';
import { Shell, useClub } from '../shell';
export default function Settings() {
  const { d, act } = useClub(0);
  const [f, setF] = useState(null);
  useEffect(() => { if (d && !f) setF({ ownerName: d.club.ownerName, phone: d.club.phone || '', shopName: d.club.shopName, city: d.club.city, address: d.club.address || '', ratePerHour: d.club.ratePerHour, payBank: d.club.payBank || '', payAccountTitle: d.club.payAccountTitle || '', payAccountNumber: d.club.payAccountNumber || '', payNote: d.club.payNote || '' }); }, [d]);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return <Shell d={d} title="⚙️ Settings">
    {f && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(320px,100%),1fr))' }}>
      <div className="card"><h3 style={{ marginTop: 0 }}>Club details</h3>
        <label>Club / shop name</label><input value={f.shopName} onChange={set('shopName')} />
        <label>City</label><input value={f.city} onChange={set('city')} />
        <label>Address</label><input value={f.address} onChange={set('address')} />
        <label>Default rate / hour (Rs)</label><input type="number" value={f.ratePerHour} onChange={set('ratePerHour')} />
        <p className="muted">Har table ka apna rate Tables page se set hota hai.</p>
      </div>
      <div className="card"><h3 style={{ marginTop: 0 }}>Owner details</h3>
        <label>Owner name</label><input value={f.ownerName} onChange={set('ownerName')} />
        <label>WhatsApp / phone</label><input value={f.phone} onChange={set('phone')} />
        <label>Email (login)</label><input value={d.club.email} disabled />
        <button onClick={async () => { if (await act({ action: 'updateSettings', ...f })) alert('Saved ✅'); }}>Save settings</button>
      </div>
      <div className="card"><h3 style={{ marginTop: 0 }}>💳 Payment account (bill par player ko dikhega)</h3>
        <label>Bank / JazzCash / Easypaisa</label><input value={f.payBank} onChange={set('payBank')} placeholder="e.g. JazzCash / Meezan Bank" />
        <label>Account title</label><input value={f.payAccountTitle} onChange={set('payAccountTitle')} placeholder="e.g. Abdul Rehman" />
        <label>Account number / IBAN / mobile number</label><input value={f.payAccountNumber} onChange={set('payAccountNumber')} placeholder="e.g. 03xx-xxxxxxx ya PKxx..." />
        <label>Note (optional)</label><input value={f.payNote} onChange={set('payNote')} placeholder="Transfer karke screenshot owner ko dikha dein" />
        <button onClick={async () => { if (await act({ action: 'updateSettings', ...f })) alert('Saved ✅'); }}>Save payment account</button>
        <hr style={{ border: 0, borderTop: '1px solid #edf2ed', margin: '20px 0' }} />
        <h3>Quick setup</h3>
        <p>1. <a href="/tables">Tables Setup</a> — apni tables aur rates add karo<br />2. Har table ka QR print karke lagao<br />3. <a href="/canteen">Canteen</a> items aur prices set karo<br />4. <a href="/members">Members</a> khata ke liye add karo</p>
      </div>
    </div>}
  </Shell>;
}

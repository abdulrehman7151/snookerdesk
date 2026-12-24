'use client';
import { useEffect, useState } from 'react';
import { Shell, useClub } from '../shell';
export default function Settings() {
  const { d, act } = useClub(0);
  const [f, setF] = useState(null);
  useEffect(() => { if (d && !f) setF({ ownerName: d.club.ownerName, phone: d.club.phone || '', shopName: d.club.shopName, city: d.club.city, address: d.club.address || '', ratePerHour: d.club.ratePerHour }); }, [d]);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  return <Shell d={d} title="⚙️ Settings">
    {f && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))' }}>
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
        <hr style={{ border: 0, borderTop: '1px solid #edf2ed', margin: '20px 0' }} />
        <h3>Quick setup</h3>
        <p>1. <a href="/tables">Tables</a> — apni tables aur rates add karo<br />2. Har table ka QR print karke lagao<br />3. <a href="/canteen">Canteen</a> items aur prices set karo<br />4. <a href="/members">Members</a> khata ke liye add karo</p>
      </div>
    </div>}
  </Shell>;
}

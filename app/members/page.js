'use client';
import { useState } from 'react';
import { Shell, useClub, rs, Stat } from '../shell';
export default function Members() {
  const { d, act } = useClub(0);
  const [f, setF] = useState({ name: '', phone: '' });
  return <Shell d={d} title="📒 Members / Khata">
    {d && <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', marginBottom: 16 }}>
      <Stat label="Khata pending" value={rs(d.stats.khataTotal)} /><Stat label="Members" value={d.members.length} /></div>}
    <div className="card" style={{ marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>Add member</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: 10, alignItems: 'end' }}>
        <div><label>Name</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} style={{ marginBottom: 0 }} /></div>
        <div><label>Phone</label><input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} style={{ marginBottom: 0 }} /></div>
        <button onClick={async () => { if (f.name && await act({ action: 'addMember', ...f })) setF({ name: '', phone: '' }); }}>+ Add</button>
      </div></div>
    <div className="card"><table><thead><tr><th>Member</th><th>Khata balance</th><th></th></tr></thead>
      <tbody>{d?.members.map(m => <tr key={m.id}><td><b>{m.name}</b><br /><span className="muted">{m.phone}</span></td><td><b>{rs(m.balance)}</b></td>
        <td style={{ textAlign: 'right' }}>{m.balance > 0 && <><button className="ghost small" onClick={() => { const a = prompt('Kitna paid? (Rs)', m.balance); if (a) act({ action: 'payKhata', memberId: m.id, amount: a }); }}>Paid</button>{' '}</>}
          <button className="danger small" onClick={() => confirm(m.name + ' delete?') && act({ action: 'deleteMember', memberId: m.id })}>Delete</button></td></tr>)}
        {d && !d.members.length && <tr><td className="muted">Abhi koi member nahi.</td></tr>}</tbody></table></div>
  </Shell>;
}

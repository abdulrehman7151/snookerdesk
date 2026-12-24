'use client';
import { useState } from 'react';
import { Shell, useClub, rs } from '../shell';
export default function Canteen() {
  const { d, act } = useClub(0);
  const [f, setF] = useState({ name: '', price: '' });
  return <Shell d={d} title="🍵 Canteen">
    <div className="card" style={{ marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>Add item</h3>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: 10, alignItems: 'end' }}>
        <div><label>Item name</label><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder="Chai" style={{ marginBottom: 0 }} /></div>
        <div><label>Price (Rs)</label><input type="number" value={f.price} onChange={e => setF({ ...f, price: e.target.value })} placeholder="80" style={{ marginBottom: 0 }} /></div>
        <button onClick={async () => { if (f.name && await act({ action: 'addItem', ...f })) setF({ name: '', price: '' }); }}>+ Add</button>
      </div></div>
    <div className="card"><table><thead><tr><th>Item</th><th>Price</th><th></th></tr></thead>
      <tbody>{d?.items.map(i => <tr key={i.id}><td><b>{i.name}</b></td><td>{rs(i.price)}</td>
        <td style={{ textAlign: 'right' }}><button className="ghost small" onClick={() => { const p = prompt(i.name + ' price (Rs)', i.price); if (p) act({ action: 'editItem', itemId: i.id, price: p }); }}>Edit price</button>{' '}
          <button className="danger small" onClick={() => confirm(i.name + ' delete?') && act({ action: 'deleteItem', itemId: i.id })}>Delete</button></td></tr>)}</tbody></table>
      <p className="muted">Live table par item add hota hai aur usi bill mein aata hai.</p></div>
  </Shell>;
}

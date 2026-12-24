'use client';
import { Fragment, useState } from 'react';
import { Shell, useClub, rs, BillBox, BillEdit } from '../shell';
export default function Bills() {
  const { d, act } = useClub();
  const [editId, setEditId] = useState('');
  return <Shell d={d} title="🧾 Bills">
    <div className="card tableCard"><table className="dataTable billsTable">
      <thead><tr><th>Table / Player</th><th>Time</th><th>Table</th><th>Canteen</th><th>Total</th><th>Status</th><th>Date</th><th></th></tr></thead>
      <tbody>{d?.bills.map(b => <Fragment key={b.id}>
        <tr key={b.id}><td data-label="Table / Player"><b>{b.table}</b> · {b.player}</td><td data-label="Time">{b.minutes} min</td><td data-label="Table">{rs(b.tableAmount)}</td>
          <td data-label="Canteen">{b.canteenTotal ? `${rs(b.canteenTotal)} (${b.canteen.map(c => c.name + ' ×' + c.qty).join(', ')})` : '—'}</td>
          <td data-label="Total"><b>{rs(b.total)}</b>{b.discount > 0 && <div className="muted" style={{ fontSize: 12 }}>🏷️ −{rs(b.discount)} discount</div>}
            {b.editedAt && <div className="muted" style={{ fontSize: 12 }}>✏️ Edited{b.edits?.length ? ` · ${b.edits[b.edits.length - 1].note || ''}` : ''}</div>}</td>
          <td data-label="Status"><span className="badge">{b.status === 'pending' ? '🧾 Pending' : b.status === 'khata' ? `Khata${b.memberName ? ' · ' + b.memberName : ''}` : 'Paid'}</span></td>
          <td data-label="Date" className="muted">{new Date(b.endedAt).toLocaleString()}</td>
          <td className="rowActions"><button type="button" className="ghost small" onClick={() => setEditId(editId === b.id ? '' : b.id)}>✏️ Edit</button></td></tr>
        {editId === b.id && <tr key={b.id + '-edit'} className="editRow"><td colSpan={8}><BillEdit d={d} act={act} bill={b} onDone={() => setEditId('')} /></td></tr>}
      </Fragment>)}
        {d && !d.bills.length && <tr><td className="muted">Abhi koi bill nahi.</td></tr>}</tbody>
    </table></div>
    {d?.bills.filter(b => b.status === 'pending').map(b => <div className="card" key={b.id} style={{ marginTop: 16 }}><b>{b.table} · {b.player}</b><BillBox d={d} act={act} bill={b} /></div>)}
  </Shell>;
}

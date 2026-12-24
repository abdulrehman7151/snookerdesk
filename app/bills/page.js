'use client';
import { Shell, useClub, rs } from '../shell';
export default function Bills() {
  const { d } = useClub(0);
  return <Shell d={d} title="🧾 Bills">
    <div className="card"><table>
      <thead><tr><th>Table / Player</th><th>Time</th><th>Table</th><th>Canteen</th><th>Total</th><th>Status</th><th>Date</th></tr></thead>
      <tbody>{d?.bills.map(b => <tr key={b.id}><td><b>{b.table}</b> · {b.player}</td><td>{b.minutes} min</td><td>{rs(b.tableAmount)}</td>
        <td>{b.canteenTotal ? `${rs(b.canteenTotal)} (${b.canteen.map(c => c.name + ' ×' + c.qty).join(', ')})` : '—'}</td>
        <td><b>{rs(b.total)}</b></td><td><span className="badge">{b.paid ? 'Paid' : 'Khata'}</span></td>
        <td className="muted">{new Date(b.endedAt).toLocaleString()}</td></tr>)}
        {d && !d.bills.length && <tr><td className="muted">Abhi koi bill nahi.</td></tr>}</tbody>
    </table></div>
  </Shell>;
}

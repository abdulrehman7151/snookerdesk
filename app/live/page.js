'use client';
import { Shell, useClub, useNow, LiveTableCard } from '../shell';
export default function Live() {
  const { d, act } = useClub(4000);
  const now = useNow();
  const live = d?.tables.filter(t => t.session).length || 0;
  const pending = d?.tables.filter(t => t.pendingBill).length || 0;
  return <Shell d={d} title="🎱 Live Tables">
    <p className="muted" style={{ marginTop: -8 }}>{live} running · {pending} bill pending · {(d?.tables.length || 0) - live - pending} free
      <span style={{ float: 'right' }}>Tables, rates aur QR → <a href="/tables">Tables Setup</a></span></p>
    {!d?.tables.length && <div className="card"><p className="muted">Abhi koi table nahi. Pehle <a href="/tables">Tables Setup</a> mein table add karo.</p></div>}
    <div className="liveGrid">
      {d?.tables.map(t => <LiveTableCard key={t.id} d={d} act={act} t={t} now={now} />)}
    </div>
  </Shell>;
}

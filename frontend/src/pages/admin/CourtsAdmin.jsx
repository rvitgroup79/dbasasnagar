import { useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { judges, lokAdalat } from '../../data/association';
import { daysFrom } from '../../lib/dates';
import { AppHead, useToast } from '../../components/ui';

export default function CourtsAdmin() {
  const toast = useToast();
  const [tab, setTab] = useState('judges');
  const [rows, setRows] = useState(judges);

  return (
    <>
      <AppHead title="Judges & Lok Adalat" sub="Court-wise list of Presiding Officers and the National Lok Adalat dates shown on the website."
        actions={<button className="btn btn--primary" onClick={() => toast('Saved. The website is updated.')}><Save /> Save changes</button>} />
      <div className="card">
        <div className="tabs" role="tablist" style={{ padding: '0 12px' }}>
          <button role="tab" aria-selected={tab === 'judges'} onClick={() => setTab('judges')}>Hon'ble Judges<span className="count">{rows.length}</span></button>
          <button role="tab" aria-selected={tab === 'lok'} onClick={() => setTab('lok')}>National Lok Adalat<span className="count">{lokAdalat.length}</span></button>
        </div>

        {tab === 'judges' ? (
          <>
            <div className="table-wrap">
              <table className="table table--stack">
                <thead><tr><th>Court</th><th>Presiding Officer</th><th>Court room</th><th>Type</th><th /></tr></thead>
                <tbody>
                  {rows.map((j) => (
                    <tr key={j.id}>
                      <td data-label="Court"><input className="input input--sm" defaultValue={j.court} aria-label="Court" /></td>
                      <td data-label="Officer"><input className="input input--sm" placeholder="Sh./Smt. full name" aria-label="Presiding officer" /></td>
                      <td data-label="Room" style={{ width: 120 }}><input className="input input--sm mono" defaultValue={j.room} aria-label="Court room" /></td>
                      <td data-label="Type" style={{ width: 150 }}>
                        <select className="select select--sm" defaultValue={j.type} aria-label="Type">{['Sessions', 'Civil', 'Criminal', 'Family', 'Tribunal', 'DLSA'].map((t) => <option key={t}>{t}</option>)}</select>
                      </td>
                      <td data-label="" className="right"><button className="btn btn--ghost btn--icon btn--sm" style={{ width: 34 }} aria-label="Remove" onClick={() => setRows((r) => r.filter((x) => x.id !== j.id))}><Trash2 /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pagination"><button className="btn btn--ghost btn--sm" onClick={() => setRows((r) => [...r, { id: `j${Date.now()}`, court: '', room: '', type: 'Civil' }])}><Plus /> Add a court</button><span>Update after every transfer order.</span></div>
          </>
        ) : (
          <div className="card__pad" style={{ display: 'grid', gap: 12, maxWidth: 640 }}>
            {lokAdalat.map((l) => (
              <div key={l.date} style={{ display: 'grid', gridTemplateColumns: '120px 1fr auto', gap: 12, alignItems: 'center' }}>
                <strong>{l.no} Lok Adalat</strong>
                <input className="input" type="date" defaultValue={l.date} aria-label={`${l.no} Lok Adalat date`} />
                {daysFrom(l.date) < 0 ? <span className="badge badge--ink">Held</span> : <span className="badge badge--info">Scheduled</span>}
              </div>
            ))}
            <label className="check" style={{ marginTop: 8 }}><input type="checkbox" defaultChecked /> Show the next Lok Adalat in the homepage news strip</label>
          </div>
        )}
      </div>
    </>
  );
}

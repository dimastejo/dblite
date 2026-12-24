import { useState } from 'react';
import { X, Plus, Trash2, Table2 } from 'lucide-react';

const DEFAULT_TYPES = [
  'BIGINT UNSIGNED',
  'INT',
  'TINYINT(1)',
  'VARCHAR(255)',
  'TEXT',
  'DECIMAL(12,2)',
  'DATETIME',
  'TIMESTAMP',
  'JSON',
];

export default function CreateTableModal({ dbName, onCreate, onClose }) {
  const [tableName, setTableName] = useState('');
  const [engine, setEngine] = useState('InnoDB');
  const [columns, setColumns] = useState([
    { id: 1, name: 'id', type: 'BIGINT UNSIGNED', nullable: false, pk: true, autoInc: true, def: '' },
    { id: 2, name: 'name', type: 'VARCHAR(255)', nullable: false, pk: false, autoInc: false, def: '' },
    { id: 3, name: 'created_at', type: 'TIMESTAMP', nullable: false, pk: false, autoInc: false, def: 'CURRENT_TIMESTAMP' },
  ]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const addCol = () => {
    setColumns((prev) => [
      ...prev,
      {
        id: Date.now(),
        name: `col_${prev.length + 1}`,
        type: 'VARCHAR(255)',
        nullable: true,
        pk: false,
        autoInc: false,
        def: 'NULL',
      },
    ]);
  };

  const updateCol = (id, patch) => {
    setColumns((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const tbl = tableName.trim();
    if (!tbl) {
      setError('Table name is required.');
      return;
    }
    const validCols = columns.filter((c) => c.name.trim());
    if (validCols.length === 0) {
      setError('At least one column is required.');
      return;
    }

    const lines = validCols.map((c) => {
      const parts = [`  \`${c.name.trim()}\` ${c.type}`];
      parts.push(c.nullable ? 'NULL' : 'NOT NULL');
      const d = (c.def ?? '').trim();
      if (d) {
        const u = d.toUpperCase();
        if (u === 'NULL' && c.nullable) parts.push('DEFAULT NULL');
        else if (u === 'CURRENT_TIMESTAMP' || u === 'CURRENT_TIMESTAMP()' || /^-?\d+(\.\d+)?$/.test(d) || u.startsWith("'")) {
          parts.push(`DEFAULT ${d}`);
        } else if (u !== 'NULL') {
          parts.push(`DEFAULT '${d.replace(/'/g, "''")}'`);
        }
      }
      if (c.autoInc) parts.push('AUTO_INCREMENT');
      return parts.join(' ');
    });

    const pks = validCols.filter((c) => c.pk).map((c) => `\`${c.name.trim()}\``);
    if (pks.length > 0) {
      lines.push(`  PRIMARY KEY (${pks.join(', ')})`);
    }

    const sql = `CREATE TABLE \`${dbName}\`.\`${tbl}\` (\n${lines.join(',\n')}\n) ENGINE=${engine} DEFAULT CHARSET=utf8mb4;`;
    setSubmitting(true);
    setError('');
    const err = await onCreate(tbl, sql);
    setSubmitting(false);
    if (err) setError(err);
    else onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-window" style={{ width: 760, height: 480 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-titlebar">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Table2 size={14} style={{ color: 'var(--accent)' }} />
            Create Table in {dbName}
          </span>
          <button className="tb-btn" onClick={onClose} style={{ padding: '0 4px' }}>
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div className="sub-toolbar" style={{ justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Table name:</span>
              <input
                autoFocus
                className="form-input mono"
                style={{ height: 22, width: 200 }}
                value={tableName}
                onChange={(e) => setTableName(e.target.value)}
                placeholder="e.g. customers"
              />
              <span style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginLeft: 8 }}>Engine:</span>
              <select
                className="form-input mono"
                style={{ height: 22 }}
                value={engine}
                onChange={(e) => setEngine(e.target.value)}
              >
                <option value="InnoDB">InnoDB</option>
                <option value="MyISAM">MyISAM</option>
              </select>
            </div>
            <button type="button" className="small-btn" onClick={addCol}>
              <Plus size={12} />
              Add column
            </button>
          </div>

          <datalist id="create-tbl-types">
            {DEFAULT_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>

          <div className="grid-scroll">
            <table className="desktop-grid designer-grid">
              <thead>
                <tr>
                  <th className="row-num-col">#</th>
                  <th>Name</th>
                  <th>Datatype</th>
                  <th style={{ width: 65, textAlign: 'center' }}>NULL</th>
                  <th style={{ width: 55, textAlign: 'center' }}>PK</th>
                  <th style={{ width: 65, textAlign: 'center' }}>AI</th>
                  <th>Default</th>
                  <th style={{ width: 32 }} />
                </tr>
              </thead>
              <tbody>
                {columns.map((c, idx) => (
                  <tr key={c.id}>
                    <td className="row-num-col">{idx + 1}</td>
                    <td className="designer-cell">
                      <input
                        className="designer-input mono"
                        value={c.name}
                        onChange={(e) => updateCol(c.id, { name: e.target.value })}
                      />
                    </td>
                    <td className="designer-cell">
                      <input
                        className="designer-input mono"
                        list="create-tbl-types"
                        value={c.type}
                        style={{ color: 'var(--cyan)' }}
                        onChange={(e) => updateCol(c.id, { type: e.target.value })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={c.nullable}
                        onChange={(e) => updateCol(c.id, { nullable: e.target.checked })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={c.pk}
                        onChange={(e) => updateCol(c.id, { pk: e.target.checked })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={c.autoInc}
                        onChange={(e) => updateCol(c.id, { autoInc: e.target.checked })}
                      />
                    </td>
                    <td className="designer-cell">
                      <input
                        className="designer-input mono"
                        value={c.def}
                        placeholder="None"
                        onChange={(e) => updateCol(c.id, { def: e.target.value })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="tb-btn danger"
                        style={{ height: 20, padding: '0 4px' }}
                        onClick={() => setColumns((prev) => prev.filter((x) => x.id !== c.id))}
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {error && (
            <div style={{ padding: '6px 12px', color: 'var(--red)', fontSize: 11.5, fontFamily: 'var(--font-mono)' }}>
              {error}
            </div>
          )}

          <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="small-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="small-btn accent" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Table'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  KeyRound,
  Copy,
  Check,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { getTableStructure, executeQuery } from '../api/dbClient';
import { highlightSQL } from '../utils/sqlHighlighter';
import { generateAlterTableSQL } from '../utils/alterTableSql';

const COMMON_TYPES = [
  'INT',
  'BIGINT UNSIGNED',
  'TINYINT(1)',
  'VARCHAR(255)',
  'VARCHAR(100)',
  'CHAR(36)',
  'TEXT',
  'LONGTEXT',
  'DECIMAL(12,2)',
  'DOUBLE',
  'BOOLEAN',
  'DATE',
  'DATETIME',
  'TIMESTAMP',
  'JSON',
];

const COMMON_DEFAULTS = [
  'NULL',
  'CURRENT_TIMESTAMP',
  'CURRENT_TIMESTAMP()',
  '0',
  '1',
  "''",
  'UUID()',
];

const COMMON_EXTRAS = [
  'AUTO_INCREMENT',
  'on update CURRENT_TIMESTAMP',
];

function toDraftCols(cols) {
  return (cols || []).map((c, idx) => ({
    ...c,
    _id: `${c.name}-${idx}`,
    origName: c.name,
    isNew: false,
  }));
}

export default function TableStructureView({
  sessionId,
  dbName,
  tableName,
  onOpenData,
  onLogQuery,
  onTableChanged,
}) {
  const [subTab, setSubTab] = useState('columns');
  const [copied, setCopied] = useState(false);
  const [structure, setStructure] = useState(null);
  const [draftColumns, setDraftColumns] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [newIdxName, setNewIdxName] = useState('');
  const [newIdxCols, setNewIdxCols] = useState('');
  const [newIdxType, setNewIdxType] = useState('INDEX');

  const [newFkCol, setNewFkCol] = useState('');
  const [newFkRefTbl, setNewFkRefTbl] = useState('');
  const [newFkRefCol, setNewFkRefCol] = useState('id');
  const [newFkOnUpdate, setNewFkOnUpdate] = useState('CASCADE');
  const [newFkOnDelete, setNewFkOnDelete] = useState('RESTRICT');

  const loadStructure = useCallback(async () => {
    if (!sessionId || !dbName || !tableName) return;
    const res = await getTableStructure(sessionId, dbName, tableName);
    setStructure(res);
    setDraftColumns(toDraftCols(res?.columns));
    setSaveError(null);
  }, [sessionId, dbName, tableName]);

  useEffect(() => {
    let active = true;
    if (!sessionId || !dbName || !tableName) return;
    getTableStructure(sessionId, dbName, tableName).then((res) => {
      if (!active) return;
      setStructure(res);
      setDraftColumns(toDraftCols(res?.columns));
    });
    return () => {
      active = false;
    };
  }, [sessionId, dbName, tableName]);

  const origColumns = useMemo(() => structure?.columns || [], [structure]);

  const alterSql = useMemo(
    () => generateAlterTableSQL(dbName, tableName, origColumns, draftColumns),
    [dbName, tableName, origColumns, draftColumns]
  );

  const hasChanges = alterSql.length > 0;

  if (!tableName) {
    return (
      <div style={{ padding: 20, color: 'var(--text-muted)' }}>
        Select a table from the left tree to inspect its structure.
      </div>
    );
  }

  if (!structure) {
    return (
      <div style={{ padding: 20, color: 'var(--text-muted)' }}>
        Loading structure for {dbName}.{tableName}...
      </div>
    );
  }

  const indexes = structure.indexes || [];
  const foreignKeys = structure.foreignKeys || [];
  const ddl = structure.createSql || '';

  const updateCol = (id, patch) => {
    setSaveError(null);
    setDraftColumns((prev) => prev.map((c) => (c._id === id ? { ...c, ...patch } : c)));
  };

  const handleAddColumn = () => {
    setSaveError(null);
    const nextIdx = draftColumns.length + 1;
    setDraftColumns((prev) => [
      ...prev,
      {
        _id: `new-${Date.now()}-${nextIdx}`,
        origName: '',
        name: `new_col_${nextIdx}`,
        type: 'VARCHAR(255)',
        nullable: true,
        key: '',
        default: 'NULL',
        extra: '',
        comment: '',
        isNew: true,
      },
    ]);
  };

  const handleDropColumn = (id) => {
    setSaveError(null);
    setDraftColumns((prev) => prev.filter((c) => c._id !== id));
  };

  const handleDiscard = () => {
    setDraftColumns(toDraftCols(origColumns));
    setSaveError(null);
  };

  const handleSaveChanges = async () => {
    if (!alterSql) return;
    setSaving(true);
    setSaveError(null);
    onLogQuery?.(alterSql.replace(/\s+/g, ' ').trim(), 'sql');
    try {
      const res = await executeQuery(sessionId, dbName, alterSql);
      if (res?.error) {
        setSaveError(res.error);
        onLogQuery?.(`/* ${res.error} */`, 'error');
      } else {
        onLogQuery?.(`/* Table ${tableName} altered (${res?.durationMs ?? 0} ms) */`, 'comment');
        await loadStructure();
        onTableChanged?.();
      }
    } catch (err) {
      setSaveError(String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddIndex = async (e) => {
    e.preventDefault();
    if (!newIdxCols.trim()) return;
    const colsSql = newIdxCols
      .split(',')
      .map((s) => `\`${s.trim()}\``)
      .join(', ');
    const idxName = newIdxName.trim() || `idx_${tableName}_${Date.now()}`;
    const kind = newIdxType === 'UNIQUE' ? 'UNIQUE INDEX' : 'INDEX';
    const sql = `ALTER TABLE \`${dbName}\`.\`${tableName}\` ADD ${kind} \`${idxName}\` (${colsSql});`;
    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setSaveError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      setNewIdxName('');
      setNewIdxCols('');
      await loadStructure();
    }
  };

  const handleDropIndex = async (idxName) => {
    const sql =
      idxName === 'PRIMARY'
        ? `ALTER TABLE \`${dbName}\`.\`${tableName}\` DROP PRIMARY KEY;`
        : `ALTER TABLE \`${dbName}\`.\`${tableName}\` DROP INDEX \`${idxName}\`;`;
    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setSaveError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      await loadStructure();
    }
  };

  const handleAddFk = async (e) => {
    e.preventDefault();
    const col = newFkCol || draftColumns[0]?.name;
    if (!col || !newFkRefTbl.trim() || !newFkRefCol.trim()) return;
    const fkName = `fk_${tableName}_${col}_${Date.now().toString().slice(-4)}`;
    const sql = `ALTER TABLE \`${dbName}\`.\`${tableName}\` ADD CONSTRAINT \`${fkName}\` FOREIGN KEY (\`${col}\`) REFERENCES \`${newFkRefTbl.trim()}\` (\`${newFkRefCol.trim()}\`) ON UPDATE ${newFkOnUpdate} ON DELETE ${newFkOnDelete};`;
    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setSaveError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      setNewFkRefTbl('');
      await loadStructure();
    }
  };

  const handleDropFk = async (fkName) => {
    const sql = `ALTER TABLE \`${dbName}\`.\`${tableName}\` DROP FOREIGN KEY \`${fkName}\`;`;
    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setSaveError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      await loadStructure();
    }
  };

  const handleCopyDDL = () => {
    navigator.clipboard?.writeText(ddl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="tab-content">
      <div className="sub-toolbar" style={{ justifyContent: 'space-between' }}>
        <div className="sub-tabs">
          <button
            className={`sub-tab ${subTab === 'columns' ? 'active' : ''}`}
            onClick={() => setSubTab('columns')}
          >
            Columns ({draftColumns.length})
          </button>
          <button
            className={`sub-tab ${subTab === 'indexes' ? 'active' : ''}`}
            onClick={() => setSubTab('indexes')}
          >
            Indexes ({indexes.length})
          </button>
          <button
            className={`sub-tab ${subTab === 'fks' ? 'active' : ''}`}
            onClick={() => setSubTab('fks')}
          >
            Foreign keys ({foreignKeys.length})
          </button>
          <button
            className={`sub-tab ${subTab === 'ddl' ? 'active' : ''}`}
            onClick={() => setSubTab('ddl')}
          >
            CREATE code
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {subTab === 'columns' && (
            <>
              <button className="small-btn" onClick={handleAddColumn} title="Add new column">
                <Plus size={12} />
                Add column
              </button>
              {hasChanges && (
                <>
                  <button className="small-btn" onClick={handleDiscard} disabled={saving}>
                    <RotateCcw size={12} />
                    Discard
                  </button>
                  <button
                    className="small-btn accent"
                    onClick={handleSaveChanges}
                    disabled={saving}
                  >
                    <Save size={12} />
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                </>
              )}
            </>
          )}
          <button className="small-btn" onClick={onOpenData}>
            View Data
          </button>
        </div>
      </div>

      {saveError && (
        <div
          style={{
            padding: '6px 10px',
            background: 'var(--bg-panel-alt)',
            borderBottom: '1px solid var(--border-subtle)',
            color: 'var(--red)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 11.5,
            fontFamily: 'var(--font-mono)',
          }}
        >
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          <span>{saveError}</span>
        </div>
      )}

      {subTab === 'columns' && (
        <>
          <datalist id="sql-datatypes-list">
            {COMMON_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <datalist id="sql-defaults-list">
            {COMMON_DEFAULTS.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <datalist id="sql-extras-list">
            {COMMON_EXTRAS.map((ex) => (
              <option key={ex} value={ex} />
            ))}
          </datalist>

          <div className="grid-scroll">
            <table className="desktop-grid designer-grid">
              <thead>
                <tr>
                  <th className="row-num-col">#</th>
                  <th>Name</th>
                  <th>Datatype</th>
                  <th style={{ width: 70, textAlign: 'center' }}>Allow NULL</th>
                  <th style={{ width: 95 }}>Key</th>
                  <th>Default</th>
                  <th style={{ width: 135 }}>Extra</th>
                  <th>Comment</th>
                  <th style={{ width: 34 }} />
                </tr>
              </thead>
              <tbody>
                {draftColumns.map((col, idx) => (
                  <tr key={col._id} className={col.isNew ? 'row-selected' : ''}>
                    <td className="row-num-col">{idx + 1}</td>
                    <td className="designer-cell">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {col.key === 'PRI' && (
                          <KeyRound size={12} style={{ color: 'var(--amber)', flexShrink: 0 }} />
                        )}
                        <input
                          className="designer-input mono"
                          value={col.name}
                          onChange={(e) => updateCol(col._id, { name: e.target.value })}
                        />
                      </div>
                    </td>
                    <td className="designer-cell">
                      <input
                        className="designer-input mono"
                        list="sql-datatypes-list"
                        value={col.type}
                        style={{ color: 'var(--cyan)' }}
                        onChange={(e) => updateCol(col._id, { type: e.target.value })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="checkbox"
                        checked={!!col.nullable}
                        onChange={(e) => updateCol(col._id, { nullable: e.target.checked })}
                      />
                    </td>
                    <td className="designer-cell">
                      <select
                        className="designer-input mono"
                        value={col.key || ''}
                        onChange={(e) => updateCol(col._id, { key: e.target.value })}
                      >
                        <option value="">None</option>
                        <option value="PRI">PRIMARY</option>
                        <option value="UNI">UNIQUE</option>
                        <option value="MUL">INDEX</option>
                      </select>
                    </td>
                    <td className="designer-cell">
                      <input
                        className="designer-input mono"
                        list="sql-defaults-list"
                        value={col.default ?? ''}
                        placeholder="None / NULL / CURRENT_TIMESTAMP"
                        onChange={(e) => updateCol(col._id, { default: e.target.value })}
                      />
                    </td>
                    <td className="designer-cell">
                      <input
                        className="designer-input mono"
                        list="sql-extras-list"
                        value={col.extra ?? ''}
                        placeholder="None / AUTO_INCREMENT / on update..."
                        onChange={(e) => updateCol(col._id, { extra: e.target.value })}
                      />
                    </td>
                    <td className="designer-cell">
                      <input
                        className="designer-input"
                        value={col.comment ?? ''}
                        placeholder="Comment..."
                        onChange={(e) => updateCol(col._id, { comment: e.target.value })}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        className="tb-btn danger"
                        style={{ height: 20, padding: '0 4px' }}
                        title="Drop column"
                        onClick={() => handleDropColumn(col._id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {hasChanges && (
            <div
              style={{
                maxHeight: 110,
                overflow: 'auto',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-input)',
                padding: '6px 10px',
              }}
            >
              <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 3 }}>
                ALTER TABLE PREVIEW
              </div>
              <pre
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11.5,
                  lineHeight: 1.45,
                  userSelect: 'text',
                }}
              >
                {highlightSQL(alterSql)}
              </pre>
            </div>
          )}
        </>
      )}

      {subTab === 'indexes' && (
        <div className="tab-content">
          <form className="sub-toolbar" onSubmit={handleAddIndex}>
            <select
              className="form-input mono"
              style={{ height: 22 }}
              value={newIdxType}
              onChange={(e) => setNewIdxType(e.target.value)}
            >
              <option value="INDEX">INDEX</option>
              <option value="UNIQUE">UNIQUE</option>
            </select>
            <input
              className="form-input mono"
              style={{ height: 22, width: 150 }}
              placeholder="Index name (optional)"
              value={newIdxName}
              onChange={(e) => setNewIdxName(e.target.value)}
            />
            <input
              className="form-input mono"
              style={{ height: 22, flex: 1 }}
              placeholder="Columns (comma separated, e.g. user_id, created_at)"
              value={newIdxCols}
              onChange={(e) => setNewIdxCols(e.target.value)}
            />
            <button type="submit" className="small-btn accent">
              <Plus size={12} />
              Add index
            </button>
          </form>

          <div className="grid-scroll">
            <table className="desktop-grid">
              <thead>
                <tr>
                  <th className="row-num-col">#</th>
                  <th>Key name</th>
                  <th>Type</th>
                  <th>Columns</th>
                  <th>Cardinality</th>
                  <th style={{ width: 34 }} />
                </tr>
              </thead>
              <tbody>
                {indexes.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: 14, color: 'var(--text-muted)', textAlign: 'center' }}>
                      No indexes reported.
                    </td>
                  </tr>
                ) : (
                  indexes.map((idxItem, i) => (
                    <tr key={`${idxItem.name}-${idxItem.columns}-${i}`}>
                      <td className="row-num-col">{i + 1}</td>
                      <td style={{ fontWeight: 500 }}>{idxItem.name}</td>
                      <td className="mono">{idxItem.type}</td>
                      <td className="mono">{idxItem.columns}</td>
                      <td className="val-num">{(idxItem.cardinality || 0).toLocaleString()}</td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="tb-btn danger"
                          style={{ height: 20, padding: '0 4px' }}
                          title="Drop index"
                          onClick={() => handleDropIndex(idxItem.name)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'fks' && (
        <div className="tab-content">
          <form className="sub-toolbar" onSubmit={handleAddFk}>
            <select
              className="form-input mono"
              style={{ height: 22 }}
              value={newFkCol || draftColumns[0]?.name || ''}
              onChange={(e) => setNewFkCol(e.target.value)}
            >
              {draftColumns.map((c) => (
                <option key={c._id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>→</span>
            <input
              className="form-input mono"
              style={{ height: 22, width: 130 }}
              placeholder="Ref table"
              value={newFkRefTbl}
              onChange={(e) => setNewFkRefTbl(e.target.value)}
            />
            <input
              className="form-input mono"
              style={{ height: 22, width: 90 }}
              placeholder="Ref col"
              value={newFkRefCol}
              onChange={(e) => setNewFkRefCol(e.target.value)}
            />
            <select
              className="form-input mono"
              style={{ height: 22 }}
              value={newFkOnUpdate}
              onChange={(e) => setNewFkOnUpdate(e.target.value)}
              title="ON UPDATE"
            >
              <option value="CASCADE">UPD: CASCADE</option>
              <option value="RESTRICT">UPD: RESTRICT</option>
              <option value="SET NULL">UPD: SET NULL</option>
            </select>
            <select
              className="form-input mono"
              style={{ height: 22 }}
              value={newFkOnDelete}
              onChange={(e) => setNewFkOnDelete(e.target.value)}
              title="ON DELETE"
            >
              <option value="RESTRICT">DEL: RESTRICT</option>
              <option value="CASCADE">DEL: CASCADE</option>
              <option value="SET NULL">DEL: SET NULL</option>
            </select>
            <button type="submit" className="small-btn accent">
              <Plus size={12} />
              Add FK
            </button>
          </form>

          <div className="grid-scroll">
            <table className="desktop-grid">
              <thead>
                <tr>
                  <th className="row-num-col">#</th>
                  <th>Constraint</th>
                  <th>Column</th>
                  <th>Reference table</th>
                  <th>Reference column</th>
                  <th>On Update</th>
                  <th>On Delete</th>
                  <th style={{ width: 34 }} />
                </tr>
              </thead>
              <tbody>
                {foreignKeys.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: 14, color: 'var(--text-muted)', textAlign: 'center' }}>
                      No foreign keys defined on {tableName}.
                    </td>
                  </tr>
                ) : (
                  foreignKeys.map((fk, i) => (
                    <tr key={fk.name}>
                      <td className="row-num-col">{i + 1}</td>
                      <td className="mono">{fk.name}</td>
                      <td className="mono">{fk.column}</td>
                      <td className="mono" style={{ color: 'var(--accent)' }}>{fk.refTable}</td>
                      <td className="mono">{fk.refColumn}</td>
                      <td className="mono">{fk.onUpdate}</td>
                      <td className="mono">{fk.onDelete}</td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="tb-btn danger"
                          style={{ height: 20, padding: '0 4px' }}
                          title="Drop foreign key"
                          onClick={() => handleDropFk(fk.name)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'ddl' && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, position: 'relative' }}>
          <div style={{ position: 'absolute', top: 10, right: 14 }}>
            <button className="small-btn" onClick={handleCopyDDL}>
              {copied ? <Check size={12} style={{ color: 'var(--green)' }} /> : <Copy size={12} />}
              {copied ? 'Copied' : 'Copy SQL'}
            </button>
          </div>
          <pre className="ddl-code-view">{highlightSQL(ddl)}</pre>
        </div>
      )}

      <div className="grid-footer">
        <span>Table: {dbName}.{tableName}</span>
        <span>{hasChanges ? 'Unsaved schema changes' : `${draftColumns.length} columns`}</span>
      </div>
    </div>
  );
}

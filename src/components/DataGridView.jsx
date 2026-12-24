import { useState, useEffect, useCallback } from 'react';
import { Filter, ArrowUp, ArrowDown, RefreshCw, X, Plus, Trash2, Copy, Check } from 'lucide-react';
import { renderCellValue } from '../utils/cellRenderer';
import { getTableData, getTableStructure, executeQuery } from '../api/dbClient';

function toSqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function buildPkWhereClause(pkCols, row) {
  if (!pkCols || pkCols.length === 0 || !row) return null;
  const parts = [];
  for (const col of pkCols) {
    const val = row[col];
    if (val === null || val === undefined) return null;
    parts.push(`\`${col}\` = ${toSqlLiteral(val)}`);
  }
  return parts.join(' AND ');
}

export default function DataGridView({ sessionId, dbName, tableName, onLogQuery, onMetric }) {
  const [whereText, setWhereText] = useState('');
  const [appliedWhere, setAppliedWhere] = useState('');
  const [sortCol, setSortCol] = useState(null);
  const [sortDir, setSortDir] = useState('asc');
  const [selectedRowIdx, setSelectedRowIdx] = useState(null);
  const [editingCell, setEditingCell] = useState(null);
  const [editValue, setEditValue] = useState('');

  const [insertingRow, setInsertingRow] = useState(null);
  const [copiedRow, setCopiedRow] = useState(false);

  const [columns, setColumns] = useState([]);
  const [pkColumns, setPkColumns] = useState([]);
  const [rows, setRows] = useState([]);
  const [durationMs, setDurationMs] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchData = useCallback(
    async (whereVal, orderCol, orderDirection) => {
      if (!sessionId || !dbName || !tableName) return;
      setLoading(true);
      setError(null);
      try {
        const res = await getTableData(sessionId, dbName, tableName, {
          whereClause: whereVal,
          orderBy: orderCol,
          orderDir: orderDirection,
          limit: 1000,
        });
        if (res.sql) onLogQuery?.(res.sql, 'sql');
        if (res.error) {
          setError(res.error);
          onLogQuery?.(`/* ${res.error} */`, 'error');
        } else {
          setColumns(res.columns || []);
          setRows(res.rows || []);
          setDurationMs(res.durationMs || 0);
          onMetric?.(`${(res.rows || []).length} rows • ${res.durationMs || 0} ms`);
        }
      } catch (err) {
        setError(String(err));
      } finally {
        setLoading(false);
      }
    },
    [sessionId, dbName, tableName, onLogQuery, onMetric]
  );

  useEffect(() => {
    let active = true;
    if (!sessionId || !dbName || !tableName) return;
    Promise.all([
      getTableData(sessionId, dbName, tableName, { limit: 1000 }),
      getTableStructure(sessionId, dbName, tableName).catch(() => null),
    ]).then(([res, struct]) => {
      if (!active) return;
      const pks = (struct?.columns || [])
        .filter((c) => c.key === 'PRI')
        .map((c) => c.name);
      setPkColumns(pks);
      if (res.sql) onLogQuery?.(res.sql, 'sql');
      if (res.error) {
        setError(res.error);
        onLogQuery?.(`/* ${res.error} */`, 'error');
      } else {
        setColumns(res.columns || []);
        setRows(res.rows || []);
        setDurationMs(res.durationMs || 0);
        onMetric?.(`${(res.rows || []).length} rows • ${res.durationMs || 0} ms`);
      }
    });
    return () => {
      active = false;
    };
  }, [sessionId, dbName, tableName, onLogQuery, onMetric]);

  if (!tableName) {
    return (
      <div style={{ padding: 20, color: 'var(--text-muted)' }}>
        Select a table to browse its data.
      </div>
    );
  }

  const handleSort = (col) => {
    const nextDir = sortCol === col && sortDir === 'asc' ? 'desc' : 'asc';
    setSortCol(col);
    setSortDir(nextDir);
    fetchData(appliedWhere, col, nextDir);
  };

  const applyFilter = (e) => {
    e.preventDefault();
    setAppliedWhere(whereText);
    fetchData(whereText, sortCol, sortDir);
  };

  const hasPrimaryKey = pkColumns.length > 0;

  const commitEdit = async () => {
    if (!editingCell) return;
    const { rowIdx, colName } = editingCell;
    const targetRow = rows[rowIdx];
    const wherePk = buildPkWhereClause(pkColumns, targetRow);
    if (!wherePk) {
      setError('Update blocked: table has no PRIMARY KEY.');
      setEditingCell(null);
      return;
    }
    const sqlVal = editValue === 'NULL' ? 'NULL' : `'${editValue.replace(/'/g, "''")}'`;
    const sql = `UPDATE \`${tableName}\` SET \`${colName}\` = ${sqlVal} WHERE ${wherePk} LIMIT 1;`;

    setRows((prev) =>
      prev.map((r, idx) =>
        idx === rowIdx ? { ...r, [colName]: editValue === 'NULL' ? null : editValue } : r
      )
    );
    setEditingCell(null);

    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      onLogQuery?.(`/* Affected rows: ${res?.affectedRows ?? 1} */`, 'comment');
    }
  };

  const handleStartInsert = () => {
    const blank = {};
    columns.forEach((c) => {
      blank[c] = '';
    });
    setInsertingRow(blank);
  };

  const handleSaveInsert = async () => {
    if (!insertingRow) return;
    const filledCols = columns.filter((c) => insertingRow[c] !== '');
    if (filledCols.length === 0) {
      setInsertingRow(null);
      return;
    }
    const colsSql = filledCols.map((c) => `\`${c}\``).join(', ');
    const valsSql = filledCols
      .map((c) => {
        const v = insertingRow[c];
        if (v.toUpperCase() === 'NULL') return 'NULL';
        return `'${v.replace(/'/g, "''")}'`;
      })
      .join(', ');
    const sql = `INSERT INTO \`${tableName}\` (${colsSql}) VALUES (${valsSql});`;
    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      onLogQuery?.(`/* Inserted ${res?.affectedRows ?? 1} row */`, 'comment');
      setInsertingRow(null);
      fetchData(appliedWhere, sortCol, sortDir);
    }
  };

  const handleDeleteRow = async () => {
    if (selectedRowIdx === null || !rows[selectedRowIdx]) return;
    const targetRow = rows[selectedRowIdx];
    const wherePk = buildPkWhereClause(pkColumns, targetRow);
    if (!wherePk) {
      setError('Delete blocked: table has no PRIMARY KEY.');
      return;
    }
    if (!window.confirm(`Delete row where ${wherePk}?`)) return;
    const sql = `DELETE FROM \`${tableName}\` WHERE ${wherePk} LIMIT 1;`;
    onLogQuery?.(sql, 'sql');
    const res = await executeQuery(sessionId, dbName, sql);
    if (res?.error) {
      setError(res.error);
      onLogQuery?.(`/* ${res.error} */`, 'error');
    } else {
      onLogQuery?.(`/* Deleted ${res?.affectedRows ?? 1} row */`, 'comment');
      setSelectedRowIdx(null);
      fetchData(appliedWhere, sortCol, sortDir);
    }
  };

  const handleCopyRow = () => {
    if (selectedRowIdx === null || !rows[selectedRowIdx]) return;
    navigator.clipboard?.writeText(JSON.stringify(rows[selectedRowIdx], null, 2));
    setCopiedRow(true);
    setTimeout(() => setCopiedRow(false), 1500);
  };

  return (
    <div className="tab-content">
      <form className="sub-toolbar" onSubmit={applyFilter}>
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)' }}>WHERE</span>
        <div className="filter-input-wrap">
          <Filter size={12} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={whereText}
            onChange={(e) => setWhereText(e.target.value)}
            placeholder="e.g. status = 'paid' or id > 10"
          />
          {whereText && (
            <X
              size={12}
              style={{ cursor: 'pointer', color: 'var(--text-muted)' }}
              onClick={() => {
                setWhereText('');
                setAppliedWhere('');
                fetchData('', sortCol, sortDir);
              }}
            />
          )}
        </div>
        <button type="submit" className="small-btn accent" disabled={loading}>
          Apply
        </button>
        <button
          type="button"
          className="small-btn"
          onClick={() => fetchData(appliedWhere, sortCol, sortDir)}
          title="Reload rows"
          disabled={loading}
        >
          <RefreshCw size={12} />
        </button>
        <button type="button" className="small-btn" onClick={handleStartInsert} title="Insert new row">
          <Plus size={12} />
          Row
        </button>
        <button
          type="button"
          className="small-btn"
          onClick={handleDeleteRow}
          disabled={selectedRowIdx === null || !hasPrimaryKey}
          title={hasPrimaryKey ? 'Delete selected row' : 'Requires PRIMARY KEY to delete safely'}
        >
          <Trash2 size={12} />
          Delete
        </button>
        <button
          type="button"
          className="small-btn"
          onClick={handleCopyRow}
          disabled={selectedRowIdx === null}
          title="Copy selected row as JSON"
        >
          {copiedRow ? <Check size={12} style={{ color: 'var(--green)' }} /> : <Copy size={12} />}
          {copiedRow ? 'Copied' : 'Copy'}
        </button>
      </form>

      {insertingRow && (
        <div className="sub-toolbar" style={{ justifyContent: 'space-between', background: 'var(--bg-panel)' }}>
          <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>
            Inserting new row into {tableName} (leave blank for AUTO_INCREMENT / DEFAULT)
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="small-btn" onClick={() => setInsertingRow(null)}>
              Cancel
            </button>
            <button type="button" className="small-btn accent" onClick={handleSaveInsert}>
              Save Row
            </button>
          </div>
        </div>
      )}

      {error ? (
        <div style={{ padding: 14, color: 'var(--red)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          {error}
        </div>
      ) : (
        <div className="grid-scroll">
          <table className="desktop-grid">
            <thead>
              <tr>
                <th className="row-num-col">#</th>
                {columns.map((col) => (
                  <th key={col} onClick={() => handleSort(col)}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span>{col}</span>
                      {sortCol === col &&
                        (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {insertingRow && (
                <tr className="row-selected">
                  <td className="row-num-col">+</td>
                  {columns.map((col) => (
                    <td key={col} className="editing">
                      <input
                        className="cell-edit-input"
                        placeholder="DEFAULT"
                        value={insertingRow[col]}
                        onChange={(e) =>
                          setInsertingRow((prev) => ({ ...prev, [col]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveInsert();
                          if (e.key === 'Escape') setInsertingRow(null);
                        }}
                      />
                    </td>
                  ))}
                </tr>
              )}

              {rows.length === 0 && !insertingRow ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length + 1)} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>
                    {loading ? 'Loading rows...' : 'No rows returned.'}
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className={selectedRowIdx === idx ? 'row-selected' : ''}
                    onClick={() => setSelectedRowIdx(idx)}
                  >
                    <td className="row-num-col">{idx + 1}</td>
                    {columns.map((col) => {
                      const isEditing =
                        editingCell?.rowIdx === idx && editingCell?.colName === col;
                      return (
                        <td
                          key={col}
                          className={isEditing ? 'editing' : 'selectable'}
                          onDoubleClick={() => {
                            if (!hasPrimaryKey) return;
                            setEditingCell({ rowIdx: idx, colName: col });
                            setEditValue(row[col] === null ? 'NULL' : String(row[col] ?? ''));
                          }}
                        >
                          {isEditing ? (
                            <input
                              autoFocus
                              className="cell-edit-input"
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEdit();
                                if (e.key === 'Escape') setEditingCell(null);
                              }}
                            />
                          ) : (
                            renderCellValue(row[col])
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid-footer">
        <span>
          {hasPrimaryKey
            ? `Double-click cell to edit (PK: ${pkColumns.join(', ')}) • Click header to sort`
            : 'Read-only grid (no PRIMARY KEY detected) • Click header to sort'}
        </span>
        <span className="tabular">
          {rows.length} rows • {durationMs} ms (Limit 1000)
        </span>
      </div>
    </div>
  );
}

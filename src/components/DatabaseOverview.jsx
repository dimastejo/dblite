import { Table2, Database, Plus } from 'lucide-react';

export default function DatabaseOverview({
  dbName,
  dbObjects,
  onSelectTable,
  onOpenTableData,
  onOpenCreateTable,
}) {
  if (!dbObjects) {
    return (
      <div style={{ padding: 20, color: 'var(--text-muted)' }}>
        Loading database objects for {dbName}...
      </div>
    );
  }

  const tables = dbObjects.tables || [];
  const totalRows = tables.reduce((acc, t) => acc + (t.rowCount || 0), 0);

  return (
    <div className="tab-content">
      <div className="sub-toolbar" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          <Database size={14} style={{ color: 'var(--amber)' }} />
          <span>Database: {dbName}</span>
          <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
            ({tables.length} tables, {totalRows.toLocaleString()} total rows)
          </span>
        </div>
        {onOpenCreateTable && (
          <button className="small-btn accent" onClick={onOpenCreateTable}>
            <Plus size={12} />
            New Table
          </button>
        )}
      </div>

      <div className="grid-scroll">
        <table className="desktop-grid">
          <thead>
            <tr>
              <th className="row-num-col">#</th>
              <th>Name</th>
              <th>Rows</th>
              <th>Size</th>
              <th>Engine</th>
              <th>Collation</th>
              <th>Comment</th>
            </tr>
          </thead>
          <tbody>
            {tables.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ padding: 14, textAlign: 'center', color: 'var(--text-muted)' }}>
                  No tables found in {dbName}.
                </td>
              </tr>
            ) : (
              tables.map((tMeta, idx) => (
                <tr
                  key={tMeta.name}
                  onClick={() => onSelectTable(dbName, tMeta.name)}
                  onDoubleClick={() => onOpenTableData(dbName, tMeta.name)}
                  style={{ cursor: 'pointer' }}
                >
                  <td className="row-num-col">{idx + 1}</td>
                  <td style={{ fontWeight: 500 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Table2 size={13} style={{ color: 'var(--accent)' }} />
                      {tMeta.name}
                    </span>
                  </td>
                  <td className="val-num">{(tMeta.rowCount || 0).toLocaleString()}</td>
                  <td className="mono">{tMeta.dataSize}</td>
                  <td className="mono">{tMeta.engine}</td>
                  <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                    {tMeta.collation}
                  </td>
                  <td style={{ color: 'var(--text-secondary)' }}>{tMeta.comment}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="grid-footer">
        <span>Double-click any table to open its Data grid.</span>
        <span className="tabular">{tables.length} objects</span>
      </div>
    </div>
  );
}

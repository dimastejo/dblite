import { useState, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Server,
  Database,
  Table2,
  Eye,
  Code2,
  Search,
  Folder,
  X,
} from 'lucide-react';

export default function SidebarTree({
  width,
  openConnections,
  activeSessionId,
  activeDb,
  activeTable,
  onSelectSession,
  onDisconnectSession,
  onSelectDatabase,
  onExpandDatabase,
  onSelectTable,
  onOpenTableData,
  onNewQueryForTable,
  onTruncateTable,
  onDropTable,
  filterInputRef,
}) {
  const [dbFilter, setDbFilter] = useState('');
  const [tableFilter, setTableFilter] = useState('');
  const [expandedServers, setExpandedServers] = useState({});
  const [expandedDbs, setExpandedDbs] = useState({});
  const [expandedGroups, setExpandedGroups] = useState({});
  const [contextMenu, setContextMenu] = useState(null);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const toggleServer = (sid) => {
    setExpandedServers((prev) => ({
      ...prev,
      [sid]: !(prev[sid] ?? true),
    }));
  };

  const toggleDb = (sid, dbName) => {
    const key = `${sid}:${dbName}`;
    const isCurrentlyExpanded = expandedDbs[key] ?? (sid === activeSessionId && dbName === activeDb);
    const next = !isCurrentlyExpanded;
    setExpandedDbs((prev) => ({ ...prev, [key]: next }));
    if (next) {
      setExpandedGroups((prev) => ({ ...prev, [`${key}:tables`]: true }));
      onExpandDatabase?.(sid, dbName);
    }
  };

  const toggleGroup = (key) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleContextMenu = (e, sessionId, dbName, tableName) => {
    e.preventDefault();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      sessionId,
      dbName,
      tableName,
    });
  };

  const normalizedDbFilter = dbFilter.trim().toLowerCase();
  const normalizedTableFilter = tableFilter.trim().toLowerCase();
  const connectionsList = Object.values(openConnections || {});

  return (
    <aside className="sidebar" style={{ width }}>
      <div className="sidebar-filter">
        <div className="sidebar-search-box">
          <Database size={12} style={{ color: 'var(--amber)', flexShrink: 0 }} />
          <input
            type="text"
            value={dbFilter}
            onChange={(e) => setDbFilter(e.target.value)}
            placeholder="Filter databases..."
          />
          {dbFilter && (
            <X
              size={12}
              style={{ cursor: 'pointer', color: 'var(--text-muted)' }}
              onClick={() => setDbFilter('')}
            />
          )}
        </div>
        <div className="sidebar-search-box">
          <Search size={12} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            ref={filterInputRef}
            type="text"
            value={tableFilter}
            onChange={(e) => setTableFilter(e.target.value)}
            placeholder="Filter tables, views... (⌘K)"
          />
          {tableFilter && (
            <X
              size={12}
              style={{ cursor: 'pointer', color: 'var(--text-muted)' }}
              onClick={() => setTableFilter('')}
            />
          )}
        </div>
      </div>

      <div className="sidebar-tree">
        {connectionsList.length === 0 ? (
          <div style={{ padding: '14px 12px', color: 'var(--text-muted)', fontSize: '11.5px' }}>
            No active connections. Click Sessions to connect.
          </div>
        ) : (
          connectionsList.map((conn) => {
            const { session, dbList, dbObjectsMap } = conn;
            const sid = session.id;
            const isServerExpanded = expandedServers[sid] ?? true;
            const visibleDbs = (dbList || []).filter((dbName) =>
              normalizedDbFilter ? dbName.toLowerCase().includes(normalizedDbFilter) : true
            );

            return (
              <div key={sid}>
                <div
                  className="tree-row"
                  style={{
                    paddingLeft: 6,
                    fontWeight: 600,
                    background: sid === activeSessionId && !activeDb ? 'var(--bg-hover)' : undefined,
                  }}
                  onClick={() => {
                    onSelectSession?.(sid);
                    toggleServer(sid);
                  }}
                >
                  <span className="tree-chevron">
                    {isServerExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </span>
                  <Server
                    size={13}
                    style={{
                      color: sid === activeSessionId ? 'var(--green)' : 'var(--text-secondary)',
                      flexShrink: 0,
                    }}
                  />
                  <span className="tree-label">{session.name}</span>
                  <span
                    className="tab-close"
                    title="Disconnect this session"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDisconnectSession?.(sid);
                    }}
                  >
                    <X size={11} />
                  </span>
                </div>

                {isServerExpanded &&
                  visibleDbs.map((dbName) => {
                    const dbKey = `${sid}:${dbName}`;
                    const dbMeta = dbObjectsMap?.[dbName];
                    const isDbExpanded =
                      (expandedDbs[dbKey] ?? (sid === activeSessionId && dbName === activeDb)) ||
                      !!normalizedTableFilter;
                    const isTablesExpanded =
                      (expandedGroups[`${dbKey}:tables`] ??
                        (sid === activeSessionId && dbName === activeDb)) ||
                      !!normalizedTableFilter;
                    const tables = (dbMeta?.tables || []).filter((t) =>
                      normalizedTableFilter
                        ? t.name.toLowerCase().includes(normalizedTableFilter)
                        : true
                    );
                    const viewNames = (dbMeta?.views || []).filter((v) =>
                      normalizedTableFilter
                        ? v.toLowerCase().includes(normalizedTableFilter)
                        : true
                    );
                    const procNames = (dbMeta?.procedures || []).filter((p) =>
                      normalizedTableFilter
                        ? p.toLowerCase().includes(normalizedTableFilter)
                        : true
                    );

                    return (
                      <div key={dbKey}>
                        <div
                          className={`tree-row ${
                            sid === activeSessionId && activeDb === dbName && !activeTable
                              ? 'selected'
                              : ''
                          }`}
                          style={{ paddingLeft: 18 }}
                          onClick={() => {
                            onSelectDatabase(sid, dbName);
                            if (!isDbExpanded) toggleDb(sid, dbName);
                          }}
                        >
                          <span
                            className="tree-chevron"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleDb(sid, dbName);
                            }}
                          >
                            {isDbExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                          </span>
                          <Database size={13} style={{ color: 'var(--amber)', flexShrink: 0 }} />
                          <span className="tree-label">{dbName}</span>
                          {dbMeta && <span className="tree-meta">{dbMeta.tables.length}</span>}
                        </div>

                        {isDbExpanded && (
                          <>
                            <div
                              className="tree-row"
                              style={{ paddingLeft: 32, color: 'var(--text-secondary)' }}
                              onClick={() => toggleGroup(`${dbKey}:tables`)}
                            >
                              <span className="tree-chevron">
                                {isTablesExpanded ? (
                                  <ChevronDown size={12} />
                                ) : (
                                  <ChevronRight size={12} />
                                )}
                              </span>
                              <Folder size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                              <span className="tree-label">Tables</span>
                              <span className="tree-meta">{tables.length}</span>
                            </div>

                            {isTablesExpanded &&
                              tables.map((tMeta) => {
                                const isSelected =
                                  sid === activeSessionId &&
                                  activeDb === dbName &&
                                  activeTable === tMeta.name;
                                return (
                                  <div
                                    key={tMeta.name}
                                    className={`tree-row ${isSelected ? 'selected' : ''}`}
                                    style={{ paddingLeft: 48 }}
                                    onClick={() => onSelectTable(sid, dbName, tMeta.name)}
                                    onDoubleClick={() => onOpenTableData(sid, dbName, tMeta.name)}
                                    onContextMenu={(e) =>
                                      handleContextMenu(e, sid, dbName, tMeta.name)
                                    }
                                  >
                                    <Table2
                                      size={13}
                                      style={{ color: 'var(--accent)', flexShrink: 0 }}
                                    />
                                    <span className="tree-label">{tMeta.name}</span>
                                    <span className="tree-meta">
                                      {tMeta.rowCount >= 1000
                                        ? `${(tMeta.rowCount / 1000).toFixed(1)}k`
                                        : tMeta.rowCount}
                                    </span>
                                  </div>
                                );
                              })}

                            {viewNames.length > 0 && (
                              <>
                                <div
                                  className="tree-row"
                                  style={{ paddingLeft: 32, color: 'var(--text-secondary)' }}
                                  onClick={() => toggleGroup(`${dbKey}:views`)}
                                >
                                  <span className="tree-chevron">
                                    {expandedGroups[`${dbKey}:views`] || normalizedTableFilter ? (
                                      <ChevronDown size={12} />
                                    ) : (
                                      <ChevronRight size={12} />
                                    )}
                                  </span>
                                  <Eye size={13} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
                                  <span className="tree-label">Views</span>
                                  <span className="tree-meta">{viewNames.length}</span>
                                </div>
                                {(expandedGroups[`${dbKey}:views`] || normalizedTableFilter) &&
                                  viewNames.map((vName) => (
                                    <div key={vName} className="tree-row" style={{ paddingLeft: 48 }}>
                                      <Eye size={12} style={{ color: 'var(--cyan)', flexShrink: 0 }} />
                                      <span className="tree-label">{vName}</span>
                                    </div>
                                  ))}
                              </>
                            )}

                            {procNames.length > 0 && (
                              <>
                                <div
                                  className="tree-row"
                                  style={{ paddingLeft: 32, color: 'var(--text-secondary)' }}
                                  onClick={() => toggleGroup(`${dbKey}:procs`)}
                                >
                                  <span className="tree-chevron">
                                    {expandedGroups[`${dbKey}:procs`] || normalizedTableFilter ? (
                                      <ChevronDown size={12} />
                                    ) : (
                                      <ChevronRight size={12} />
                                    )}
                                  </span>
                                  <Code2 size={13} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                                  <span className="tree-label">Procedures</span>
                                  <span className="tree-meta">{procNames.length}</span>
                                </div>
                                {(expandedGroups[`${dbKey}:procs`] || normalizedTableFilter) &&
                                  procNames.map((pName) => (
                                    <div key={pName} className="tree-row" style={{ paddingLeft: 48 }}>
                                      <Code2 size={12} style={{ color: 'var(--purple)', flexShrink: 0 }} />
                                      <span className="tree-label">{pName}</span>
                                    </div>
                                  ))}
                              </>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
              </div>
            );
          })
        )}
      </div>

      {contextMenu && (
        <div
          className="context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="context-item"
            onClick={() => {
              onOpenTableData(contextMenu.sessionId, contextMenu.dbName, contextMenu.tableName);
              setContextMenu(null);
            }}
          >
            <span>Open Data Grid</span>
            <span style={{ opacity: 0.6, fontSize: 11 }}>↵</span>
          </div>
          <div
            className="context-item"
            onClick={() => {
              onSelectTable(contextMenu.sessionId, contextMenu.dbName, contextMenu.tableName);
              setContextMenu(null);
            }}
          >
            <span>Inspect Structure</span>
          </div>
          <div
            className="context-item"
            onClick={() => {
              onNewQueryForTable(contextMenu.sessionId, contextMenu.dbName, contextMenu.tableName);
              setContextMenu(null);
            }}
          >
            <span>SELECT * in New Query</span>
          </div>
          <div className="context-sep" />
          <div
            className="context-item"
            onClick={() => {
              navigator.clipboard?.writeText(contextMenu.tableName);
              setContextMenu(null);
            }}
          >
            <span>Copy Table Name</span>
          </div>
          <div className="context-sep" />
          <div
            className="context-item danger"
            onClick={() => {
              onTruncateTable?.(contextMenu.sessionId, contextMenu.dbName, contextMenu.tableName);
              setContextMenu(null);
            }}
          >
            <span>Truncate Table...</span>
          </div>
          <div
            className="context-item danger"
            onClick={() => {
              onDropTable?.(contextMenu.sessionId, contextMenu.dbName, contextMenu.tableName);
              setContextMenu(null);
            }}
          >
            <span>Drop Table...</span>
          </div>
        </div>
      )}
    </aside>
  );
}

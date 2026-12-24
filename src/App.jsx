import { useState, useRef, useEffect, useCallback } from 'react';
import { Database, Table2, Grid3x3, FileCode2, Server } from 'lucide-react';
import './App.css';
import {
  loadSessions,
  saveSessions,
  connectSession,
  disconnectSession,
  loadDatabaseObjects,
  executeQuery,
  exportDatabaseSql,
} from './api/dbClient';
import Toolbar from './components/Toolbar';
import SidebarTree from './components/SidebarTree';
import DatabaseOverview from './components/DatabaseOverview';
import TableStructureView from './components/TableStructureView';
import DataGridView from './components/DataGridView';
import QueryEditorView from './components/QueryEditorView';
import SqlLogPane from './components/SqlLogPane';
import StatusBar from './components/StatusBar';
import SessionManagerModal from './components/SessionManagerModal';
import CreateDatabaseModal from './components/CreateDatabaseModal';
import CreateTableModal from './components/CreateTableModal';

function nowTime() {
  return new Date().toTimeString().slice(0, 8);
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('dblite.theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [sessions, setSessions] = useState([]);
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [openConnections, setOpenConnections] = useState({}); // { [sessionId]: { session, version, dbList, dbObjectsMap } }
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [showSessionModal, setShowSessionModal] = useState(true);
  const [showCreateDbModal, setShowCreateDbModal] = useState(false);
  const [showCreateTableModal, setShowCreateTableModal] = useState(false);
  const [queryHistory, setQueryHistory] = useState([]);
  const importInputRef = useRef(null);

  const [activeDb, setActiveDb] = useState('');
  const [activeTable, setActiveTable] = useState(null);
  const [mainTab, setMainTab] = useState('database');

  const [sidebarWidth, setSidebarWidth] = useState(258);
  const [logHeight, setLogHeight] = useState(112);
  const [showLog, setShowLog] = useState(true);
  const [lastMetric, setLastMetric] = useState('');

  const [logs, setLogs] = useState([
    { id: 1, time: nowTime(), type: 'comment', text: '/* db-lite ready. Open Sessions to connect. */' },
  ]);

  const [queryTabs, setQueryTabs] = useState([
    {
      id: 'q1',
      title: 'Query 1',
      sql: 'SELECT 1 AS status;\n',
      result: null,
    },
  ]);
  const [activeQueryTabId, setActiveQueryTabId] = useState('q1');

  const filterInputRef = useRef(null);
  const activeConn = activeSessionId ? openConnections[activeSessionId] : null;
  const isConnected = Boolean(activeConn);
  const activeSession =
    activeConn?.session || sessions.find((s) => s.id === activeSessionId) || sessions[0];
  const activeDbObjects = activeConn?.dbObjectsMap?.[activeDb] || null;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('dblite.theme', theme);
    } catch {
      // ignore storage error
    }
  }, [theme]);

  const appendLog = useCallback((text, type = 'sql') => {
    setLogs((prev) => [
      ...prev.slice(-150),
      { id: Date.now() + Math.random(), time: nowTime(), type, text },
    ]);
  }, []);

  const fetchDbObjects = useCallback(
    async (sid, dbName) => {
      if (!sid || !dbName) return;
      try {
        const objs = await loadDatabaseObjects(sid, dbName);
        setOpenConnections((prev) => {
          const existing = prev[sid];
          if (!existing) return prev;
          return {
            ...prev,
            [sid]: {
              ...existing,
              dbObjectsMap: {
                ...existing.dbObjectsMap,
                [dbName]: objs,
              },
            },
          };
        });
      } catch (err) {
        appendLog(`/* Failed to load objects for ${dbName}: ${err} */`, 'error');
      }
    },
    [appendLog]
  );

  const handleConnect = useCallback(
    async (sessionObj) => {
      try {
        appendLog(`/* Connecting to ${sessionObj.name}... */`, 'comment');
        const res = await connectSession(sessionObj);
        const dbs = res.databases || [];
        const firstDb =
          dbs.find(
            (d) => !['information_schema', 'performance_schema', 'mysql', 'sys'].includes(d)
          ) ||
          dbs[0] ||
          '';

        setOpenConnections((prev) => ({
          ...prev,
          [sessionObj.id]: {
            session: sessionObj,
            version: res.version || sessionObj.version || '',
            dbList: dbs,
            dbObjectsMap: {},
          },
        }));

        setActiveSessionId(sessionObj.id);
        setActiveDb(firstDb);
        setActiveTable(null);
        setMainTab('database');

        appendLog(`/* Connected to ${sessionObj.name} (${res.version}) */`, 'comment');
        if (firstDb) {
          await fetchDbObjects(sessionObj.id, firstDb);
        }
      } catch (err) {
        appendLog(`/* Connection failed (${sessionObj.name}): ${err} */`, 'error');
      }
    },
    [appendLog, fetchDbObjects]
  );

  const handleDisconnect = useCallback(
    async (sid) => {
      if (!sid) return;
      await disconnectSession(sid);
      const removedName = openConnections[sid]?.session?.name || sid;
      setOpenConnections((prev) => {
        const next = { ...prev };
        delete next[sid];
        return next;
      });
      if (sid === activeSessionId) {
        const remainingIds = Object.keys(openConnections).filter((id) => id !== sid);
        const nextSid = remainingIds[0] || null;
        setActiveSessionId(nextSid);
        if (nextSid) {
          const nextConn = openConnections[nextSid];
          const nextDb = nextConn?.dbList?.[0] || '';
          setActiveDb(nextDb);
        } else {
          setActiveDb('');
        }
        setActiveTable(null);
      }
      appendLog(`/* Disconnected: ${removedName} */`, 'comment');
    },
    [openConnections, activeSessionId, appendLog]
  );

  useEffect(() => {
    let mounted = true;
    loadSessions().then((loaded) => {
      if (!mounted) return;
      const list = Array.isArray(loaded) ? loaded : [];
      setSessions(list);
      setActiveSessionId(list[0]?.id || null);
      setSessionsLoaded(true);
      setShowSessionModal(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRunQuery = useCallback(
    async (tabId, overrideSql) => {
      if (!activeSessionId) return;
      const targetId = tabId || activeQueryTabId;
      const target = queryTabs.find((t) => t.id === targetId);
      if (!target) return;

      const rawSql = (overrideSql !== undefined ? overrideSql : target.sql).trim();
      if (!rawSql) return;

      const statements = rawSql
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean);

      setQueryHistory((prev) => [rawSql, ...prev.filter((q) => q !== rawSql)].slice(0, 20));

      let lastRes = null;
      for (const stmt of statements) {
        appendLog(`[${activeSession?.name}] ${stmt.replace(/\s+/g, ' ')}`, 'sql');
        try {
          const res = await executeQuery(activeSessionId, activeDb, stmt);
          lastRes = res;
          if (res.error) {
            appendLog(`/* ${res.error} */`, 'error');
            setLastMetric('Error');
            break;
          } else {
            appendLog(
              `/* Affected rows: ${res.affectedRows}  Found rows: ${res.rows.length}  Duration: ${res.durationMs} ms */`,
              'comment'
            );
            setLastMetric(`${res.rows.length} rows • ${res.durationMs} ms`);
          }
        } catch (err) {
          appendLog(`/* ${err} */`, 'error');
          lastRes = { error: String(err), columns: [], rows: [], affectedRows: 0, durationMs: 0 };
          break;
        }
      }

      if (lastRes) {
        setQueryTabs((prev) =>
          prev.map((t) => (t.id === targetId ? { ...t, result: lastRes } : t))
        );
      }
    },
    [activeSessionId, activeSession?.name, activeQueryTabId, queryTabs, activeDb, appendLog]
  );

  const handleExportSql = async () => {
    if (!activeSessionId || !activeDb) return;
    appendLog(`/* Exporting SQL dump for ${activeDb}... */`, 'comment');
    try {
      const dump = await exportDatabaseSql(activeSessionId, activeDb);
      const blob = new Blob([dump], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeDb}.sql`;
      a.click();
      URL.revokeObjectURL(url);
      appendLog(`/* Exported ${activeDb}.sql */`, 'comment');
    } catch (err) {
      appendLog(`/* Export failed: ${err} */`, 'error');
    }
  };

  const handleImportSqlFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeSessionId) return;
    e.target.value = '';
    const text = await file.text();
    const stmts = text
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('--'));
    appendLog(`/* Importing ${file.name} (${stmts.length} statements)... */`, 'comment');
    for (const stmt of stmts) {
      const res = await executeQuery(activeSessionId, activeDb, stmt);
      if (res?.error) {
        appendLog(`/* Import error: ${res.error} */`, 'error');
        break;
      }
    }
    if (activeDb) await fetchDbObjects(activeSessionId, activeDb);
    appendLog(`/* Finished importing ${file.name} */`, 'comment');
  };

  const handleNewQueryTab = useCallback(
    (initialSql) => {
      const nextNum = queryTabs.length + 1;
      const newId = `q-${Date.now()}`;
      setQueryTabs((prev) => [
        ...prev,
        {
          id: newId,
          title: `Query ${nextNum}`,
          sql: initialSql || `SELECT * FROM ${activeTable || 'your_table'} LIMIT 100;\n`,
          result: null,
        },
      ]);
      setActiveQueryTabId(newId);
      setMainTab('query');
    },
    [queryTabs.length, activeTable]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        filterInputRef.current?.focus();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 't') {
        e.preventDefault();
        handleNewQueryTab();
      } else if (e.key === 'F9' && mainTab === 'query') {
        e.preventDefault();
        handleRunQuery(activeQueryTabId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewQueryTab, handleRunQuery, mainTab, activeQueryTabId]);

  const startSidebarResize = (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev) => {
      setSidebarWidth(Math.min(440, Math.max(175, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startLogResize = (e) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = logHeight;
    const onMove = (ev) => {
      setLogHeight(Math.min(320, Math.max(48, startH - (ev.clientY - startY))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div className="app-shell">
      <Toolbar
        activeSession={{ ...activeSession, version: activeConn?.version || activeSession?.version }}
        isConnected={isConnected}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onOpenSessionManager={() => setShowSessionModal(true)}
        onDisconnectToggle={async () => {
          if (isConnected && activeSessionId) {
            await handleDisconnect(activeSessionId);
          } else if (activeSession) {
            await handleConnect(activeSession);
          }
        }}
        onRefresh={() => activeSessionId && activeDb && fetchDbObjects(activeSessionId, activeDb)}
        onNewQuery={() => handleNewQueryTab()}
        onRunQuery={() => handleRunQuery(activeQueryTabId)}
        canRunQuery={isConnected && mainTab === 'query'}
        onExportSql={handleExportSql}
        onImportSql={() => importInputRef.current?.click()}
        onCreateDatabase={() => setShowCreateDbModal(true)}
        onToggleLog={() => setShowLog((s) => !s)}
        showLog={showLog}
      />
      <input
        ref={importInputRef}
        type="file"
        accept=".sql,.txt"
        style={{ display: 'none' }}
        onChange={handleImportSqlFile}
      />

      <div className="workspace-body">
        <div className="main-split">
          <SidebarTree
            width={sidebarWidth}
            openConnections={openConnections}
            activeSessionId={activeSessionId}
            activeDb={activeDb}
            activeTable={activeTable}
            filterInputRef={filterInputRef}
            onSelectSession={(sid) => {
              setActiveSessionId(sid);
              const conn = openConnections[sid];
              if (conn && (!activeDb || !conn.dbList.includes(activeDb))) {
                setActiveDb(conn.dbList[0] || '');
                setActiveTable(null);
              }
            }}
            onDisconnectSession={handleDisconnect}
            onExpandDatabase={(sid, dbName) => {
              if (!openConnections[sid]?.dbObjectsMap?.[dbName]) {
                fetchDbObjects(sid, dbName);
              }
            }}
            onSelectDatabase={(sid, dbName) => {
              setActiveSessionId(sid);
              setActiveDb(dbName);
              setActiveTable(null);
              setMainTab('database');
              if (!openConnections[sid]?.dbObjectsMap?.[dbName]) {
                fetchDbObjects(sid, dbName);
              }
            }}
            onSelectTable={(sid, dbName, tableName) => {
              setActiveSessionId(sid);
              setActiveDb(dbName);
              setActiveTable(tableName);
              if (mainTab === 'database' || mainTab === 'query') {
                setMainTab('table');
              }
            }}
            onOpenTableData={(sid, dbName, tableName) => {
              setActiveSessionId(sid);
              setActiveDb(dbName);
              setActiveTable(tableName);
              setMainTab('data');
            }}
            onNewQueryForTable={(sid, dbName, tableName) => {
              setActiveSessionId(sid);
              setActiveDb(dbName);
              setActiveTable(tableName);
              handleNewQueryTab(`SELECT * FROM ${tableName} LIMIT 100;\n`);
            }}
            onTruncateTable={async (sid, dbName, tableName) => {
              if (!window.confirm(`TRUNCATE TABLE ${dbName}.${tableName}? All rows will be deleted!`)) return;
              const sql = `TRUNCATE TABLE \`${dbName}\`.\`${tableName}\`;`;
              appendLog(sql, 'sql');
              const res = await executeQuery(sid, dbName, sql);
              if (res?.error) appendLog(`/* ${res.error} */`, 'error');
              else await fetchDbObjects(sid, dbName);
            }}
            onDropTable={async (sid, dbName, tableName) => {
              if (!window.confirm(`DROP TABLE ${dbName}.${tableName}? This cannot be undone!`)) return;
              const sql = `DROP TABLE \`${dbName}\`.\`${tableName}\`;`;
              appendLog(sql, 'sql');
              const res = await executeQuery(sid, dbName, sql);
              if (res?.error) {
                appendLog(`/* ${res.error} */`, 'error');
              } else {
                if (activeSessionId === sid && activeTable === tableName) {
                  setActiveTable(null);
                  setMainTab('database');
                }
                await fetchDbObjects(sid, dbName);
              }
            }}
          />

          <div className="col-resizer" onMouseDown={startSidebarResize} />

          <main className="main-pane">
            {!isConnected ? (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  color: 'var(--text-muted)',
                }}
              >
                <Server size={28} />
                <div>Not connected to any database server.</div>
                <button className="small-btn accent" onClick={() => setShowSessionModal(true)}>
                  Open Session Manager
                </button>
              </div>
            ) : (
              <>
                <div className="main-tabs">
                  <button
                    className={`main-tab ${mainTab === 'database' ? 'active' : ''}`}
                    onClick={() => setMainTab('database')}
                  >
                    <Database size={13} style={{ color: 'var(--amber)' }} />
                    <span>Database: {activeDb}</span>
                  </button>

                  {activeTable && (
                    <>
                      <button
                        className={`main-tab ${mainTab === 'table' ? 'active' : ''}`}
                        onClick={() => setMainTab('table')}
                      >
                        <Table2 size={13} style={{ color: 'var(--accent)' }} />
                        <span>Table: {activeTable}</span>
                      </button>
                      <button
                        className={`main-tab ${mainTab === 'data' ? 'active' : ''}`}
                        onClick={() => setMainTab('data')}
                      >
                        <Grid3x3 size={13} style={{ color: 'var(--green)' }} />
                        <span>Data</span>
                      </button>
                    </>
                  )}

                  <button
                    className={`main-tab ${mainTab === 'query' ? 'active' : ''}`}
                    onClick={() => setMainTab('query')}
                  >
                    <FileCode2 size={13} style={{ color: 'var(--purple)' }} />
                    <span>Query</span>
                  </button>
                </div>

                {mainTab === 'database' && (
                  <DatabaseOverview
                    dbName={activeDb}
                    dbObjects={activeDbObjects}
                    onSelectTable={(db, tbl) => {
                      setActiveDb(db);
                      setActiveTable(tbl);
                      setMainTab('table');
                    }}
                    onOpenTableData={(db, tbl) => {
                      setActiveDb(db);
                      setActiveTable(tbl);
                      setMainTab('data');
                    }}
                    onOpenCreateTable={() => setShowCreateTableModal(true)}
                  />
                )}

                {mainTab === 'table' && (
                  <TableStructureView
                    key={`${activeSessionId}.${activeDb}.${activeTable}`}
                    sessionId={activeSessionId}
                    dbName={activeDb}
                    tableName={activeTable}
                    onOpenData={() => setMainTab('data')}
                    onLogQuery={appendLog}
                    onTableChanged={() =>
                      activeSessionId && activeDb && fetchDbObjects(activeSessionId, activeDb)
                    }
                  />
                )}

                {mainTab === 'data' && (
                  <DataGridView
                    key={`${activeSessionId}.${activeDb}.${activeTable}`}
                    sessionId={activeSessionId}
                    dbName={activeDb}
                    tableName={activeTable}
                    onLogQuery={appendLog}
                    onMetric={setLastMetric}
                  />
                )}

                {mainTab === 'query' && (
                  <QueryEditorView
                    queryTabs={queryTabs}
                    activeQueryTabId={activeQueryTabId}
                    onSelectQueryTab={setActiveQueryTabId}
                    onNewQueryTab={() => handleNewQueryTab()}
                    onCloseQueryTab={(id) => {
                      setQueryTabs((prev) => {
                        const filtered = prev.filter((t) => t.id !== id);
                        if (activeQueryTabId === id && filtered.length > 0) {
                          setActiveQueryTabId(filtered[0].id);
                        }
                        return filtered;
                      });
                    }}
                    onUpdateSql={(id, sql) =>
                      setQueryTabs((prev) =>
                        prev.map((t) => (t.id === id ? { ...t, sql } : t))
                      )
                    }
                    onRunQuery={handleRunQuery}
                    queryHistory={queryHistory}
                    tableNames={(activeDbObjects?.tables || []).map((t) => t.name)}
                  />
                )}
              </>
            )}
          </main>
        </div>

        {showLog && (
          <>
            <div className="row-resizer" onMouseDown={startLogResize} />
            <SqlLogPane
              height={logHeight}
              logs={logs}
              collapsed={false}
              onToggleCollapse={() => setShowLog(false)}
              onClear={() => setLogs([])}
            />
          </>
        )}
      </div>

      <StatusBar
        session={{ ...activeSession, version: activeConn?.version || activeSession?.version }}
        isConnected={isConnected}
        activeDb={activeDb}
        activeTable={activeTable}
        lastMetric={lastMetric}
      />

      {showSessionModal && sessionsLoaded && (
        <SessionManagerModal
          sessions={sessions}
          activeSessionId={activeSessionId}
          onSelectSession={(sessionOrId) => {
            const picked =
              typeof sessionOrId === 'string'
                ? sessions.find((s) => s.id === sessionOrId)
                : sessionOrId;
            if (picked) {
              handleConnect(picked);
            }
          }}
          onSaveSession={(updated) => {
            setSessions((prev) => {
              const next = prev.map((s) => (s.id === updated.id ? updated : s));
              saveSessions(next);
              return next;
            });
          }}
          onNewSession={() => {
            const newSess = {
              id: `sess-${Date.now()}`,
              name: `New Session ${sessions.length + 1}`,
              folder: 'Local',
              type: 'MariaDB / MySQL (TCP/IP)',
              host: '127.0.0.1',
              port: 3306,
              user: 'root',
              password: '',
              databases: '',
              version: '',
            };
            setSessions((prev) => {
              const next = [...prev, newSess];
              saveSessions(next);
              return next;
            });
            return newSess;
          }}
          onDeleteSession={(id) => {
            setSessions((prev) => {
              const next = prev.filter((s) => s.id !== id);
              saveSessions(next);
              return next;
            });
          }}
          onClose={() => setShowSessionModal(false)}
        />
      )}

      {showCreateDbModal && activeSessionId && (
        <CreateDatabaseModal
          onCreate={async ({ name, charset, collation }) => {
            const sql = `CREATE DATABASE \`${name}\` CHARACTER SET ${charset} COLLATE ${collation};`;
            appendLog(sql, 'sql');
            const res = await executeQuery(activeSessionId, '', sql);
            if (res?.error) return res.error;
            setOpenConnections((prev) => {
              const conn = prev[activeSessionId];
              if (!conn) return prev;
              const nextDbs = conn.dbList.includes(name) ? conn.dbList : [...conn.dbList, name];
              return { ...prev, [activeSessionId]: { ...conn, dbList: nextDbs } };
            });
            setActiveDb(name);
            setActiveTable(null);
            setMainTab('database');
            await fetchDbObjects(activeSessionId, name);
            return null;
          }}
          onClose={() => setShowCreateDbModal(false)}
        />
      )}

      {showCreateTableModal && activeSessionId && (
        <CreateTableModal
          dbName={activeDb}
          onCreate={async (tblName, sql) => {
            appendLog(sql.replace(/\s+/g, ' '), 'sql');
            const res = await executeQuery(activeSessionId, activeDb, sql);
            if (res?.error) return res.error;
            await fetchDbObjects(activeSessionId, activeDb);
            setActiveTable(tblName);
            setMainTab('table');
            return null;
          }}
          onClose={() => setShowCreateTableModal(false)}
        />
      )}
    </div>
  );
}

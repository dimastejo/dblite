import { invoke } from '@tauri-apps/api/core';
import {
  MOCK_DATABASES,
  generateCreateTableSQL,
  executeMockSQL,
} from '../data/mockDatabase';

const STORAGE_KEY = 'dblite.sessions.v1';

export function isTauriRuntime() {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export async function loadSessions() {
  if (isTauriRuntime()) {
    return invoke('load_sessions');
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return [];
}

export async function saveSessions(sessions) {
  if (isTauriRuntime()) {
    return invoke('save_sessions', { sessions });
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // ignore storage errors
  }
}

export async function testConnection(session) {
  if (isTauriRuntime()) {
    return invoke('test_connection', { session });
  }
  const isSqlite = session.type?.includes('SQLite');
  if (!isSqlite && (!session.host?.trim() || !session.user?.trim() || !session.port)) {
    return {
      ok: false,
      version: '',
      latencyMs: 2,
      message: 'Connection failed: Hostname, port, and user are required.',
    };
  }
  return {
    ok: true,
    version: session.version || 'Mock DB',
    latencyMs: 4,
    message: isSqlite
      ? `SQLite file accessible (${session.databases || 'local.db'}) • 2 ms`
      : `Connected to ${session.host}:${session.port} (${session.user}) • 4 ms`,
  };
}

export async function connectSession(session) {
  if (isTauriRuntime()) {
    return invoke('connect_session', { session });
  }
  return {
    version: session.version || 'MariaDB 11.4.2 (Mock)',
    databases: Object.keys(MOCK_DATABASES),
  };
}

export async function disconnectSession(sessionId) {
  if (isTauriRuntime()) {
    return invoke('disconnect_session', { sessionId });
  }
}

export async function loadDatabaseObjects(sessionId, dbName) {
  if (isTauriRuntime()) {
    return invoke('load_database_objects', { sessionId, dbName });
  }
  const db = MOCK_DATABASES[dbName];
  if (!db) return { tables: [], views: [], procedures: [] };
  return {
    tables: Object.entries(db.tables).map(([name, t]) => ({
      name,
      engine: t.engine,
      rowCount: t.rowCount,
      dataSize: t.dataSize,
      collation: t.collation,
      comment: t.comment,
    })),
    views: db.views || [],
    procedures: db.procedures || [],
  };
}

export async function getTableStructure(sessionId, dbName, tableName) {
  if (isTauriRuntime()) {
    return invoke('get_table_structure', { sessionId, dbName, tableName });
  }
  const tbl = MOCK_DATABASES[dbName]?.tables?.[tableName];
  if (!tbl) {
    return { columns: [], indexes: [], foreignKeys: [], createSql: '' };
  }
  return {
    columns: tbl.columns,
    indexes: tbl.indexes || [],
    foreignKeys: tbl.foreignKeys || [],
    createSql: generateCreateTableSQL(tableName, tbl),
  };
}

export async function getTableData(sessionId, dbName, tableName, { whereClause, orderBy, orderDir, limit = 1000 } = {}) {
  if (isTauriRuntime()) {
    return invoke('get_table_data', {
      sessionId,
      dbName,
      tableName,
      whereClause: whereClause || null,
      orderBy: orderBy || null,
      orderDir: orderDir || null,
      limit,
    });
  }
  const tbl = MOCK_DATABASES[dbName]?.tables?.[tableName];
  if (!tbl) {
    return { columns: [], rows: [], affectedRows: 0, durationMs: 1, sql: '', error: null };
  }
  let rows = [...tbl.rows];
  if (whereClause?.trim()) {
    const q = whereClause.trim().toLowerCase();
    rows = rows.filter((r) =>
      Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
    );
  }
  if (orderBy) {
    rows.sort((a, b) => {
      const av = a[orderBy] ?? '';
      const bv = b[orderBy] ?? '';
      if (av === bv) return 0;
      const cmp = av > bv ? 1 : -1;
      return orderDir === 'desc' ? -cmp : cmp;
    });
  }
  return {
    columns: tbl.columns.map((c) => c.name),
    rows,
    affectedRows: 0,
    durationMs: 3,
    sql: `SELECT * FROM \`${dbName}\`.\`${tableName}\` LIMIT ${limit};`,
    error: null,
  };
}

export async function executeQuery(sessionId, dbName, sql) {
  if (isTauriRuntime()) {
    return invoke('execute_query', { sessionId, dbName, sql });
  }
  return executeMockSQL(sql, dbName);
}

export async function exportDatabaseSql(sessionId, dbName) {
  if (isTauriRuntime()) {
    return invoke('export_database_sql', { sessionId, dbName });
  }
  const db = MOCK_DATABASES[dbName];
  if (!db) return `-- Empty database ${dbName}\n`;
  return Object.entries(db.tables)
    .map(([name, t]) => generateCreateTableSQL(name, t))
    .join('\n\n');
}

import {
  Plug,
  RefreshCw,
  Play,
  Square,
  FilePlus2,
  Database,
  Download,
  Upload,
  Sun,
  Moon,
  Terminal,
  FolderOpen,
} from 'lucide-react';

export default function Toolbar({
  activeSession,
  isConnected,
  theme,
  onToggleTheme,
  onOpenSessionManager,
  onDisconnectToggle,
  onRefresh,
  onNewQuery,
  onRunQuery,
  canRunQuery,
  onExportSql,
  onImportSql,
  onCreateDatabase,
  onToggleLog,
  showLog,
}) {
  return (
    <header className="toolbar">
      <div className="toolbar-group">
        <button
          className="connection-pill"
          onClick={onOpenSessionManager}
          title="Open Session Manager"
        >
          <span className={`status-dot ${isConnected ? '' : 'disconnected'}`} />
          <span>{activeSession ? activeSession.name : 'No Session'}</span>
        </button>

        <button
          className="tb-btn"
          onClick={onOpenSessionManager}
          title="Session Manager"
        >
          <FolderOpen size={14} />
          <span>Sessions</span>
        </button>

        <button
          className={`tb-btn ${isConnected ? '' : 'primary'}`}
          onClick={onDisconnectToggle}
          title={isConnected ? 'Disconnect' : 'Reconnect'}
        >
          <Plug size={14} />
          <span>{isConnected ? 'Disconnect' : 'Connect'}</span>
        </button>
      </div>

      <div className="toolbar-sep" />

      <div className="toolbar-group">
        <button className="tb-btn" onClick={onRefresh} title="Refresh schema (F5)">
          <RefreshCw size={14} />
          <span>Refresh</span>
        </button>
        <button className="tb-btn" onClick={onNewQuery} title="New Query Tab (⌘T)">
          <FilePlus2 size={14} />
          <span>New Query</span>
        </button>
      </div>

      <div className="toolbar-sep" />

      <div className="toolbar-group">
        <button
          className="tb-btn run"
          onClick={onRunQuery}
          disabled={!canRunQuery}
          title="Execute SQL (F9 / ⌘↵)"
        >
          <Play size={14} />
          <span>Run</span>
        </button>
        <button className="tb-btn danger" disabled title="Stop running query">
          <Square size={13} />
        </button>
      </div>

      <div className="toolbar-sep" />

      <div className="toolbar-group">
        <button className="tb-btn" onClick={onExportSql} disabled={!isConnected} title="Export database as SQL">
          <Download size={14} />
          <span>Export SQL</span>
        </button>
        <button className="tb-btn" onClick={onImportSql} disabled={!isConnected} title="Import SQL file">
          <Upload size={14} />
          <span>Import</span>
        </button>
        <button className="tb-btn" onClick={onCreateDatabase} disabled={!isConnected} title="Create Database">
          <Database size={14} />
        </button>
      </div>

      <div className="toolbar-spacer" />

      <div className="toolbar-group">
        <button
          className={`tb-btn ${showLog ? 'primary' : ''}`}
          onClick={onToggleLog}
          title="Toggle SQL Log"
        >
          <Terminal size={14} />
          <span>SQL Log</span>
        </button>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 4,
            padding: 1,
            gap: 1,
          }}
        >
          <button
            className="tb-btn"
            style={{
              height: 22,
              padding: '0 7px',
              background: theme === 'dark' ? 'var(--bg-selected)' : 'transparent',
              color: theme === 'dark' ? 'var(--text-selected)' : 'var(--text-secondary)',
              borderColor: 'transparent',
            }}
            onClick={() => {
              if (theme !== 'dark') onToggleTheme();
            }}
            title="Dark Mode"
          >
            <Moon size={12} />
            <span>Dark</span>
          </button>
          <button
            className="tb-btn"
            style={{
              height: 22,
              padding: '0 7px',
              background: theme === 'light' ? 'var(--bg-selected)' : 'transparent',
              color: theme === 'light' ? 'var(--text-selected)' : 'var(--text-secondary)',
              borderColor: 'transparent',
            }}
            onClick={() => {
              if (theme !== 'light') onToggleTheme();
            }}
            title="Light Mode"
          >
            <Sun size={12} />
            <span>Light</span>
          </button>
        </div>
      </div>
    </header>
  );
}

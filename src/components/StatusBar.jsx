export default function StatusBar({ session, isConnected, activeDb, activeTable, lastMetric }) {
  return (
    <footer className="status-bar">
      <div className="status-bar-group">
        <span className="status-item">
          <span className={`status-dot ${isConnected ? '' : 'disconnected'}`} />
          <span>
            {isConnected
              ? `Connected: ${session?.host}:${session?.port} (${session?.user})`
              : 'Disconnected'}
          </span>
        </span>
        {isConnected && session?.version && (
          <span className="status-item" style={{ color: 'var(--text-muted)' }}>
            | {session.version}
          </span>
        )}
        {isConnected && activeDb && (
          <span className="status-item mono">
            | {activeDb}
            {activeTable ? `.${activeTable}` : ''}
          </span>
        )}
      </div>

      <div className="status-bar-group">
        {lastMetric && <span className="status-item tabular">{lastMetric}</span>}
        <span className="status-item" style={{ color: 'var(--text-muted)' }}>
          ⌘K Filter • ⌘T Query • F9 Run
        </span>
      </div>
    </footer>
  );
}

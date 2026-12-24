import { Trash2, ChevronDown, ChevronUp } from 'lucide-react';

export default function SqlLogPane({ height, logs, collapsed, onToggleCollapse, onClear }) {
  return (
    <section
      className="sql-log-pane"
      style={{ height: collapsed ? 24 : height }}
    >
      <div className="sql-log-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }} onClick={onToggleCollapse}>
          {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          <span>SQL Log ({logs.length})</span>
        </div>
        <button
          className="small-btn"
          style={{ height: 18, padding: '0 6px', fontSize: 10.5 }}
          onClick={onClear}
          title="Clear SQL Log"
        >
          <Trash2 size={11} />
          Clear
        </button>
      </div>

      {!collapsed && (
        <div className="sql-log-list">
          {logs.map((entry) => (
            <div key={entry.id} className="log-entry">
              <span className="log-time">[{entry.time}]</span>
              <span className={entry.type === 'error' ? 'log-error' : entry.type === 'comment' ? 'log-comment' : 'log-sql'}>
                {entry.text}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

import { useState, useRef } from 'react';
import { Play, Plus, X, AlignLeft, History } from 'lucide-react';
import { renderCellValue } from '../utils/cellRenderer';
import { highlightSQL } from '../utils/sqlHighlighter';

const SQL_AUTOCOMPLETE_WORDS = [
  'SELECT', 'FROM', 'WHERE', 'ORDER BY', 'GROUP BY', 'LIMIT',
  'INSERT INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE FROM',
  'LEFT JOIN', 'INNER JOIN', 'SHOW TABLES', 'DESCRIBE',
];

export default function QueryEditorView({
  queryTabs,
  activeQueryTabId,
  onSelectQueryTab,
  onNewQueryTab,
  onCloseQueryTab,
  onUpdateSql,
  onRunQuery,
  queryHistory = [],
  tableNames = [],
}) {
  const [editorHeight, setEditorHeight] = useState(210);
  const [showHistory, setShowHistory] = useState(false);
  const [acItems, setAcItems] = useState([]);
  const [acIndex, setAcIndex] = useState(0);

  const draggingRef = useRef(false);
  const highlightRef = useRef(null);
  const gutterRef = useRef(null);
  const textareaRef = useRef(null);

  const currentTab = queryTabs.find((t) => t.id === activeQueryTabId) || queryTabs[0];
  const lineCount = Math.max(8, (currentTab?.sql || '').split('\n').length);

  const startResize = (e) => {
    e.preventDefault();
    draggingRef.current = true;
    const startY = e.clientY;
    const startH = editorHeight;

    const onMove = (ev) => {
      if (!draggingRef.current) return;
      const next = Math.min(520, Math.max(90, startH + (ev.clientY - startY)));
      setEditorHeight(next);
    };
    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const getSelectedOrAllSql = () => {
    const el = textareaRef.current;
    if (el && el.selectionStart !== el.selectionEnd) {
      return el.value.slice(el.selectionStart, el.selectionEnd);
    }
    return currentTab?.sql || '';
  };

  const computeAutocomplete = (text, cursorPos) => {
    const before = text.slice(0, cursorPos);
    const match = before.match(/([A-Za-z0-9_]+)$/);
    if (!match || match[1].length < 2) {
      setAcItems([]);
      return;
    }
    const prefix = match[1].toLowerCase();
    const candidates = [
      ...tableNames.map((t) => ({ label: t, kind: 'table' })),
      ...SQL_AUTOCOMPLETE_WORDS.map((k) => ({ label: k, kind: 'keyword' })),
    ].filter((c) => c.label.toLowerCase().startsWith(prefix) && c.label.toLowerCase() !== prefix);

    setAcItems(candidates.slice(0, 8));
    setAcIndex(0);
  };

  const applyAutocomplete = (item) => {
    const el = textareaRef.current;
    if (!el || !currentTab) return;
    const pos = el.selectionStart;
    const text = currentTab.sql;
    const before = text.slice(0, pos);
    const after = text.slice(pos);
    const replacedBefore = before.replace(/([A-Za-z0-9_]+)$/, item.label);
    onUpdateSql(currentTab.id, replacedBefore + after);
    setAcItems([]);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(replacedBefore.length, replacedBefore.length);
    });
  };

  const handleKeyDown = (e) => {
    if (acItems.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setAcIndex((i) => (i + 1) % acItems.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setAcIndex((i) => (i - 1 + acItems.length) % acItems.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        applyAutocomplete(acItems[acIndex]);
        return;
      }
      if (e.key === 'Escape') {
        setAcItems([]);
        return;
      }
    }

    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onRunQuery(currentTab.id, getSelectedOrAllSql());
    } else if (e.key === 'F9') {
      e.preventDefault();
      onRunQuery(currentTab.id, getSelectedOrAllSql());
    } else if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault();
      const el = textareaRef.current;
      if (el) computeAutocomplete(el.value, el.selectionStart);
    }
  };

  const handleFormat = () => {
    if (!currentTab) return;
    const formatted = currentTab.sql
      .replace(/\s+(FROM|WHERE|ORDER BY|GROUP BY|LIMIT|LEFT JOIN|INNER JOIN)\s+/gi, '\n$1 ')
      .trim();
    onUpdateSql(currentTab.id, formatted);
  };

  return (
    <div className="query-workspace">
      <div className="query-tabs-strip" style={{ position: 'relative' }}>
        {queryTabs.map((qt) => (
          <div
            key={qt.id}
            className={`query-subtab ${qt.id === currentTab?.id ? 'active' : ''}`}
            onClick={() => onSelectQueryTab(qt.id)}
          >
            <span>{qt.title}</span>
            {queryTabs.length > 1 && (
              <span
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseQueryTab(qt.id);
                }}
              >
                <X size={10} />
              </span>
            )}
          </div>
        ))}
        <button
          className="small-btn"
          style={{ height: 20, padding: '0 6px' }}
          onClick={onNewQueryTab}
          title="New Query Tab"
        >
          <Plus size={12} />
        </button>

        <div style={{ flex: 1 }} />

        <button
          className="small-btn"
          onClick={() => setShowHistory((h) => !h)}
          title="Query History"
        >
          <History size={12} />
          History ({queryHistory.length})
        </button>
        <button className="small-btn" onClick={handleFormat} title="Format SQL">
          <AlignLeft size={12} />
          Format
        </button>
        <button
          className="small-btn accent"
          onClick={() => currentTab && onRunQuery(currentTab.id, getSelectedOrAllSql())}
          title="Execute all or selected SQL (F9 / ⌘↵)"
        >
          <Play size={11} />
          Run (⌘↵)
        </button>

        {showHistory && (
          <div
            className="context-menu"
            style={{
              right: 8,
              top: 26,
              width: 380,
              maxHeight: 240,
              overflowY: 'auto',
            }}
          >
            <div style={{ padding: '4px 8px', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
              Recent Queries
            </div>
            {queryHistory.length === 0 ? (
              <div style={{ padding: '6px 8px', fontSize: 11.5, color: 'var(--text-muted)' }}>
                No queries executed yet.
              </div>
            ) : (
              queryHistory.map((q, idx) => (
                <div
                  key={idx}
                  className="context-item mono"
                  style={{ fontSize: 11, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                  onClick={() => {
                    onUpdateSql(currentTab.id, q);
                    setShowHistory(false);
                  }}
                >
                  {q}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* SQL Editor */}
      <div className="editor-container" style={{ height: editorHeight, position: 'relative' }}>
        <div className="line-gutter" ref={gutterRef}>
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <div className="sql-editor-stack">
          <pre className="sql-highlight-layer" ref={highlightRef} aria-hidden="true">
            {highlightSQL(currentTab?.sql || '')}
          </pre>
          <textarea
            ref={textareaRef}
            className="sql-textarea"
            value={currentTab?.sql || ''}
            onChange={(e) => {
              onUpdateSql(currentTab.id, e.target.value);
              computeAutocomplete(e.target.value, e.target.selectionStart);
            }}
            onScroll={(e) => {
              if (highlightRef.current) {
                highlightRef.current.scrollTop = e.target.scrollTop;
                highlightRef.current.scrollLeft = e.target.scrollLeft;
              }
              if (gutterRef.current) {
                gutterRef.current.scrollTop = e.target.scrollTop;
              }
            }}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            placeholder="Write SQL query here... (Press ⌘↵ or F9 to execute selection or all)"
          />
        </div>

        {acItems.length > 0 && (
          <div
            className="context-menu"
            style={{ left: 54, bottom: 8, minWidth: 220 }}
          >
            {acItems.map((item, idx) => (
              <div
                key={`${item.kind}-${item.label}`}
                className="context-item"
                style={{
                  background: idx === acIndex ? 'var(--bg-selected)' : undefined,
                  color: idx === acIndex ? 'var(--text-selected)' : undefined,
                }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  applyAutocomplete(item);
                }}
              >
                <span className="mono">{item.label}</span>
                <span style={{ fontSize: 10.5, opacity: 0.7 }}>{item.kind}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="row-resizer" onMouseDown={startResize} />

      {/* Result Grid */}
      <div className="tab-content">
        {currentTab?.result?.error ? (
          <div style={{ padding: 14, color: 'var(--red)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            {currentTab.result.error}
          </div>
        ) : currentTab?.result?.columns?.length > 0 ? (
          <>
            <div className="grid-scroll">
              <table className="desktop-grid">
                <thead>
                  <tr>
                    <th className="row-num-col">#</th>
                    {currentTab.result.columns.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {currentTab.result.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="row-num-col">{idx + 1}</td>
                      {currentTab.result.columns.map((col) => (
                        <td key={col} className="selectable">
                          {renderCellValue(row[col])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid-footer">
              <span>Query Result</span>
              <span className="tabular">
                {currentTab.result.rows.length} rows • {currentTab.result.durationMs} ms
              </span>
            </div>
          </>
        ) : currentTab?.result ? (
          <div style={{ padding: 16, color: 'var(--green)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
            OK — {currentTab.result.affectedRows} affected rows ({currentTab.result.durationMs} ms)
          </div>
        ) : (
          <div style={{ padding: 16, color: 'var(--text-muted)', fontSize: 12 }}>
            Press <span className="mono">⌘↵</span> or <span className="mono">F9</span> to run selected or full SQL.
          </div>
        )}
      </div>
    </div>
  );
}

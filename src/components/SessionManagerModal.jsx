import { useState } from 'react';
import { Server, Plus, Trash2, X, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { testConnection } from '../api/dbClient';

export default function SessionManagerModal({
  sessions,
  activeSessionId,
  onSelectSession,
  onSaveSession,
  onNewSession,
  onDeleteSession,
  onClose,
}) {
  const [selectedId, setSelectedId] = useState(activeSessionId || sessions[0]?.id || null);
  const current = sessions.find((s) => s.id === selectedId) || sessions[0] || null;
  const [draft, setDraft] = useState(current ? { ...current } : null);
  const [testResult, setTestResult] = useState(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handlePick = (s) => {
    setSelectedId(s.id);
    setDraft({ ...s });
    setTestResult(null);
  };

  const updateDraft = (patch) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (testResult) setTestResult(null);
  };

  const handleTestConnection = async () => {
    if (!draft) return;
    setTestResult({ status: 'testing', message: 'Testing connection...' });
    try {
      const res = await testConnection(draft);
      setTestResult({
        status: res.ok ? 'success' : 'error',
        message: res.message,
      });
    } catch (err) {
      setTestResult({
        status: 'error',
        message: String(err),
      });
    }
  };

  const handleCreateNew = () => {
    const created = onNewSession();
    setSelectedId(created.id);
    setDraft({ ...created });
    setTestResult(null);
  };

  const handleSave = () => {
    if (!draft) return;
    onSaveSession(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const handleOpen = () => {
    if (draft) {
      onSaveSession(draft);
      onSelectSession(draft);
    }
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-window" onClick={(e) => e.stopPropagation()}>
        <div className="modal-titlebar">
          <span>Session Manager</span>
          <button className="tb-btn" onClick={onClose} style={{ padding: '0 4px' }}>
            <X size={14} />
          </button>
        </div>

        <div className="modal-body">
          {/* Left Saved Sessions List */}
          <div className="session-list-pane">
            <div className="session-list-items">
              {sessions.length === 0 ? (
                <div style={{ padding: '12px 8px', fontSize: 11.5, color: 'var(--text-muted)' }}>
                  No saved sessions yet.
                </div>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`session-item ${s.id === selectedId ? 'active' : ''}`}
                    onClick={() => handlePick(s)}
                    onDoubleClick={() => {
                      const target = s.id === selectedId && draft ? draft : s;
                      onSaveSession(target);
                      onSelectSession(target);
                      onClose();
                    }}
                  >
                    <Server size={13} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.name}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div
              style={{
                padding: 8,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                gap: 6,
              }}
            >
              <button className="small-btn" style={{ flex: 1, justifyContent: 'center' }} onClick={handleCreateNew}>
                <Plus size={12} />
                New
              </button>
              <button
                className="small-btn"
                disabled={!selectedId || sessions.length === 0}
                onClick={() => {
                  onDeleteSession(selectedId);
                  const remaining = sessions.filter((s) => s.id !== selectedId);
                  if (remaining.length > 0) {
                    handlePick(remaining[0]);
                  } else {
                    setSelectedId(null);
                    setDraft(null);
                    setTestResult(null);
                  }
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </div>

          {/* Right Form */}
          {!draft ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                background: 'var(--bg-panel)',
                color: 'var(--text-muted)',
              }}
            >
              <Server size={26} />
              <div>No session selected. Create a new connection to get started.</div>
              <button className="small-btn accent" onClick={handleCreateNew}>
                <Plus size={12} />
                New Session
              </button>
            </div>
          ) : (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <div className="session-form-pane">
                <div className="form-row">
                  <label>Session name</label>
                  <input
                    className="form-input"
                    value={draft.name}
                    onChange={(e) => updateDraft({ name: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label>Network type</label>
                  <select
                    className="form-input"
                    value={draft.type}
                    onChange={(e) => updateDraft({ type: e.target.value })}
                  >
                    <option>MariaDB / MySQL (TCP/IP)</option>
                    <option>PostgreSQL (TCP/IP)</option>
                    <option>SQLite (Local file)</option>
                  </select>
                </div>
                <div className="form-row">
                  <label>Hostname / IP</label>
                  <input
                    className="form-input mono"
                    value={draft.host}
                    onChange={(e) => updateDraft({ host: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label>Port</label>
                  <input
                    className="form-input mono"
                    type="number"
                    style={{ width: 110 }}
                    value={draft.port}
                    onChange={(e) => updateDraft({ port: Number(e.target.value) })}
                  />
                </div>
                <div className="form-row">
                  <label>User</label>
                  <input
                    className="form-input mono"
                    value={draft.user}
                    onChange={(e) => updateDraft({ user: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label>Password</label>
                  <input
                    className="form-input mono"
                    type="password"
                    value={draft.password}
                    onChange={(e) => updateDraft({ password: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <label>Databases</label>
                  <input
                    className="form-input mono"
                    value={draft.databases}
                    placeholder="Separated by semicolon (;)"
                    onChange={(e) => updateDraft({ databases: e.target.value })}
                  />
                </div>

                {testResult && (
                  <div
                    style={{
                      marginTop: 6,
                      padding: '7px 10px',
                      borderRadius: 4,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-panel-alt)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 11.5,
                      color:
                        testResult.status === 'error'
                          ? 'var(--red)'
                          : testResult.status === 'success'
                            ? 'var(--green)'
                            : 'var(--text-secondary)',
                    }}
                  >
                    {testResult.status === 'testing' && <Loader2 size={14} />}
                    {testResult.status === 'success' && <CheckCircle2 size={14} />}
                    {testResult.status === 'error' && <AlertCircle size={14} />}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              className="small-btn"
              onClick={handleSave}
              disabled={!draft}
            >
              {savedNotice ? 'Saved!' : 'Save'}
            </button>
            <button
              className="small-btn"
              onClick={handleTestConnection}
              disabled={!draft || testResult?.status === 'testing'}
            >
              Test connection
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="small-btn" onClick={onClose}>
              Cancel
            </button>
            <button className="small-btn accent" onClick={handleOpen} disabled={!draft}>
              Open
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

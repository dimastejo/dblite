import { useState } from 'react';
import { X, Database } from 'lucide-react';

export default function CreateDatabaseModal({ onCreate, onClose }) {
  const [name, setName] = useState('');
  const [charset, setCharset] = useState('utf8mb4');
  const [collation, setCollation] = useState('utf8mb4_unicode_ci');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Database name is required.');
      return;
    }
    setSubmitting(true);
    setError('');
    const err = await onCreate({ name: trimmed, charset, collation });
    setSubmitting(false);
    if (err) {
      setError(err);
    } else {
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-window" style={{ width: 440, height: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-titlebar">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Database size={14} style={{ color: 'var(--amber)' }} />
            Create Database
          </span>
          <button className="tb-btn" onClick={onClose} style={{ padding: '0 4px' }}>
            <X size={14} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="session-form-pane">
            <div className="form-row">
              <label>Database name</label>
              <input
                autoFocus
                className="form-input mono"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="my_new_database"
              />
            </div>
            <div className="form-row">
              <label>Charset</label>
              <select className="form-input mono" value={charset} onChange={(e) => setCharset(e.target.value)}>
                <option value="utf8mb4">utf8mb4</option>
                <option value="utf8">utf8</option>
                <option value="latin1">latin1</option>
              </select>
            </div>
            <div className="form-row">
              <label>Collation</label>
              <select className="form-input mono" value={collation} onChange={(e) => setCollation(e.target.value)}>
                <option value="utf8mb4_unicode_ci">utf8mb4_unicode_ci</option>
                <option value="utf8mb4_general_ci">utf8mb4_general_ci</option>
                <option value="utf8_general_ci">utf8_general_ci</option>
              </select>
            </div>
            {error && (
              <div style={{ color: 'var(--red)', fontSize: 11.5, fontFamily: 'var(--font-mono)' }}>
                {error}
              </div>
            )}
          </div>

          <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="small-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="small-btn accent" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

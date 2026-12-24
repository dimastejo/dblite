export function renderCellValue(val) {
  if (val === null || val === undefined) {
    return <span className="null-badge">NULL</span>;
  }
  if (typeof val === 'number') {
    return <span className="val-num">{val}</span>;
  }
  if (typeof val === 'boolean') {
    return <span className="val-bool">{String(val)}</span>;
  }
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return <span className="val-date">{str}</span>;
  }
  return str;
}

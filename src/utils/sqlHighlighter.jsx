const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'AS',
  'ON', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS',
  'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'OFFSET',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'REPLACE',
  'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'TABLE', 'DATABASE', 'INDEX', 'VIEW',
  'PRIMARY', 'KEY', 'UNIQUE', 'FOREIGN', 'REFERENCES', 'CONSTRAINT',
  'DEFAULT', 'AUTO_INCREMENT', 'UNSIGNED', 'ENGINE', 'CHARSET', 'COLLATE', 'COMMENT',
  'SHOW', 'DATABASES', 'TABLES', 'COLUMNS', 'DESCRIBE', 'DESC', 'EXPLAIN', 'USE',
  'DISTINCT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'LIKE', 'ILIKE', 'BETWEEN', 'EXISTS', 'UNION', 'ALL', 'WITH', 'TRUE', 'FALSE',
  'BIGINT', 'INT', 'TINYINT', 'SMALLINT', 'VARCHAR', 'CHAR', 'TEXT', 'DECIMAL',
  'DATETIME', 'TIMESTAMP', 'DATE', 'ENUM', 'BOOLEAN', 'JSON', 'PRAGMA',
]);

const TOKEN_REGEX =
  /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:``|[^`])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

export function highlightSQL(sql) {
  if (!sql) return null;
  const parts = [];
  let lastIndex = 0;
  let match;

  TOKEN_REGEX.lastIndex = 0;
  while ((match = TOKEN_REGEX.exec(sql)) !== null) {
    if (match.index > lastIndex) {
      parts.push(sql.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${match.index}-${token.length}`;

    if (token.startsWith('--') || token.startsWith('/*')) {
      parts.push(
        <span key={key} className="sql-tok-comment">
          {token}
        </span>
      );
    } else if (token.startsWith("'") || token.startsWith('"')) {
      parts.push(
        <span key={key} className="sql-tok-string">
          {token}
        </span>
      );
    } else if (token.startsWith('`')) {
      parts.push(
        <span key={key} className="sql-tok-ident">
          {token}
        </span>
      );
    } else if (/^\d/.test(token)) {
      parts.push(
        <span key={key} className="sql-tok-number">
          {token}
        </span>
      );
    } else if (SQL_KEYWORDS.has(token.toUpperCase())) {
      parts.push(
        <span key={key} className="sql-tok-keyword">
          {token}
        </span>
      );
    } else {
      parts.push(token);
    }

    lastIndex = TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < sql.length) {
    parts.push(sql.slice(lastIndex));
  }

  // Trailing newline ensures <pre> height matches <textarea> when ending with \n
  if (sql.endsWith('\n')) {
    parts.push('\n');
  }

  return parts;
}

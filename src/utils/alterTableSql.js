function formatDefaultClause(col) {
  const def = (col.default ?? '').trim();
  if (!def) return '';
  const upper = def.toUpperCase();
  if (upper === 'NULL') return col.nullable ? 'DEFAULT NULL' : '';
  if (upper === 'AUTO_INCREMENT') return '';
  if (
    upper === 'CURRENT_TIMESTAMP' ||
    upper === 'CURRENT_TIMESTAMP()' ||
    upper.startsWith('CURRENT_TIMESTAMP(') ||
    upper === 'NOW()' ||
    upper === 'UUID()' ||
    upper.startsWith("'") ||
    /^-?\d+(\.\d+)?$/.test(def)
  ) {
    return `DEFAULT ${def}`;
  }
  return `DEFAULT '${def.replace(/'/g, "''")}'`;
}

function formatExtraClause(extraRaw) {
  if (!extraRaw?.trim()) return '';
  // MySQL 8 reports "DEFAULT_GENERATED" in SHOW FULL COLUMNS, which is not valid syntax in ALTER TABLE
  const cleaned = extraRaw
    .replace(/\bDEFAULT_GENERATED\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .replace(/\bauto_increment\b/gi, 'AUTO_INCREMENT')
    .replace(/\bon update current_timestamp\b/gi, 'ON UPDATE CURRENT_TIMESTAMP');
}

function buildColumnDefinition(col) {
  const parts = [`\`${col.name}\``, col.type || 'VARCHAR(255)'];
  parts.push(col.nullable ? 'NULL' : 'NOT NULL');
  const defClause = formatDefaultClause(col);
  if (defClause) parts.push(defClause);
  const extraClause = formatExtraClause(col.extra);
  if (extraClause) {
    parts.push(extraClause);
  }
  if (col.comment?.trim()) {
    parts.push(`COMMENT '${col.comment.trim().replace(/'/g, "''")}'`);
  }
  return parts.join(' ');
}

export function generateAlterTableSQL(dbName, tableName, originalColumns, draftColumns) {
  const clauses = [];
  const origById = new Map(originalColumns.map((c) => [c.name, c]));
  const keptOrigNames = new Set(
    draftColumns.filter((c) => !c.isNew).map((c) => c.origName)
  );

  // 1. Dropped columns
  for (const orig of originalColumns) {
    if (!keptOrigNames.has(orig.name)) {
      clauses.push(`DROP COLUMN \`${orig.name}\``);
    }
  }

  // 2. Modified columns
  for (const col of draftColumns) {
    if (col.isNew) continue;
    const orig = origById.get(col.origName);
    if (!orig) continue;

    const changed =
      col.name !== orig.name ||
      col.type !== orig.type ||
      Boolean(col.nullable) !== Boolean(orig.nullable) ||
      (col.default ?? '') !== (orig.default ?? '') ||
      (col.extra ?? '') !== (orig.extra ?? '') ||
      (col.comment ?? '') !== (orig.comment ?? '');

    if (changed) {
      if (col.name !== orig.name) {
        clauses.push(`CHANGE COLUMN \`${orig.name}\` ${buildColumnDefinition(col)}`);
      } else {
        clauses.push(`MODIFY COLUMN ${buildColumnDefinition(col)}`);
      }
    }

    if (col.key !== orig.key) {
      if (col.key === 'PRI') {
        clauses.push(`ADD PRIMARY KEY (\`${col.name}\`)`);
      } else if (col.key === 'UNI') {
        clauses.push(`ADD UNIQUE INDEX \`uq_${tableName}_${col.name}\` (\`${col.name}\`)`);
      } else if (col.key === 'MUL') {
        clauses.push(`ADD INDEX \`idx_${tableName}_${col.name}\` (\`${col.name}\`)`);
      }
    }
  }

  // 3. Added columns
  for (const col of draftColumns) {
    if (!col.isNew || !col.name.trim()) continue;
    clauses.push(`ADD COLUMN ${buildColumnDefinition(col)}`);
    if (col.key === 'PRI') {
      clauses.push(`ADD PRIMARY KEY (\`${col.name}\`)`);
    } else if (col.key === 'UNI') {
      clauses.push(`ADD UNIQUE INDEX \`uq_${tableName}_${col.name}\` (\`${col.name}\`)`);
    } else if (col.key === 'MUL') {
      clauses.push(`ADD INDEX \`idx_${tableName}_${col.name}\` (\`${col.name}\`)`);
    }
  }

  if (clauses.length === 0) return '';
  const target = dbName ? `\`${dbName}\`.\`${tableName}\`` : `\`${tableName}\``;
  return `ALTER TABLE ${target}\n  ${clauses.join(',\n  ')};`;
}

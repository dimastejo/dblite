export const INITIAL_SESSIONS = [
  {
    id: 'local-mariadb',
    name: 'Local MariaDB 11.4',
    folder: 'Local',
    type: 'MariaDB / MySQL (TCP/IP)',
    host: '127.0.0.1',
    port: 3306,
    user: 'root',
    password: '••••••••',
    databases: 'ecommerce_prod;analytics_dw',
    version: 'MariaDB 11.4.2',
    ssl: false,
    sshTunnel: false,
  },
  {
    id: 'local-postgres',
    name: 'Local PostgreSQL 16',
    folder: 'Local',
    type: 'PostgreSQL (TCP/IP)',
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: '••••••••',
    databases: 'app_core',
    version: 'PostgreSQL 16.4',
    ssl: false,
    sshTunnel: false,
  },
  {
    id: 'staging-mysql',
    name: 'Staging RDS (SSH)',
    folder: 'Staging',
    type: 'MySQL (SSH tunnel)',
    host: 'db-staging.internal',
    port: 3306,
    user: 'readonly_dev',
    password: '••••••••',
    databases: 'ecommerce_staging',
    version: 'MySQL 8.0.36',
    ssl: true,
    sshTunnel: true,
  },
];

export const MOCK_DATABASES = {
  ecommerce_prod: {
    collation: 'utf8mb4_unicode_ci',
    tables: {
      users: {
        engine: 'InnoDB',
        rowCount: 18420,
        dataSize: '4.2 MB',
        collation: 'utf8mb4_unicode_ci',
        comment: 'Registered customer accounts',
        columns: [
          { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI', default: 'AUTO_INCREMENT', extra: 'auto_increment', comment: '' },
          { name: 'uuid', type: 'CHAR(36)', nullable: false, key: 'UNI', default: '', extra: '', comment: 'Public UUID' },
          { name: 'full_name', type: 'VARCHAR(120)', nullable: false, key: '', default: '', extra: '', comment: '' },
          { name: 'email', type: 'VARCHAR(180)', nullable: false, key: 'UNI', default: '', extra: '', comment: '' },
          { name: 'role', type: "ENUM('customer','vip','admin')", nullable: false, key: 'MUL', default: "'customer'", extra: '', comment: '' },
          { name: 'is_verified', type: 'TINYINT(1)', nullable: false, key: '', default: '0', extra: '', comment: '' },
          { name: 'last_login_at', type: 'DATETIME', nullable: true, key: '', default: 'NULL', extra: '', comment: '' },
          { name: 'created_at', type: 'TIMESTAMP', nullable: false, key: '', default: 'CURRENT_TIMESTAMP', extra: '', comment: '' },
        ],
        indexes: [
          { name: 'PRIMARY', type: 'PRIMARY', columns: 'id', cardinality: 18420 },
          { name: 'uq_users_uuid', type: 'UNIQUE', columns: 'uuid', cardinality: 18420 },
          { name: 'uq_users_email', type: 'UNIQUE', columns: 'email', cardinality: 18420 },
          { name: 'idx_users_role', type: 'INDEX', columns: 'role', cardinality: 3 },
        ],
        foreignKeys: [],
        rows: [
          { id: 1001, uuid: '550e8400-e29b-41d4-a716-446655440001', full_name: 'Dimas Agil', email: 'dimas@example.id', role: 'admin', is_verified: 1, last_login_at: '2026-12-24 06:12:08', created_at: '2025-02-14 09:30:00' },
          { id: 1002, uuid: '550e8400-e29b-41d4-a716-446655440002', full_name: 'Nadia Kusuma', email: 'nadia.k@example.id', role: 'vip', is_verified: 1, last_login_at: '2026-12-23 21:44:19', created_at: '2025-03-01 11:15:22' },
          { id: 1003, uuid: '550e8400-e29b-41d4-a716-446655440003', full_name: 'Rizky Pratama', email: 'rizky.p@example.id', role: 'customer', is_verified: 1, last_login_at: '2026-12-22 14:02:51', created_at: '2025-05-19 16:40:10' },
          { id: 1004, uuid: '550e8400-e29b-41d4-a716-446655440004', full_name: 'Siti Rahmawati', email: 'siti.r@example.id', role: 'customer', is_verified: 0, last_login_at: null, created_at: '2026-12-20 08:05:44' },
          { id: 1005, uuid: '550e8400-e29b-41d4-a716-446655440005', full_name: 'Budi Santoso', email: 'budi.s@example.id', role: 'vip', is_verified: 1, last_login_at: '2026-12-24 05:50:11', created_at: '2025-08-09 13:20:05' },
          { id: 1006, uuid: '550e8400-e29b-41d4-a716-446655440006', full_name: 'Aulia Putri', email: 'aulia@example.id', role: 'customer', is_verified: 1, last_login_at: '2026-12-18 19:12:33', created_at: '2026-01-12 10:00:00' },
        ],
      },
      orders: {
        engine: 'InnoDB',
        rowCount: 64190,
        dataSize: '18.7 MB',
        collation: 'utf8mb4_unicode_ci',
        comment: 'Customer purchase orders',
        columns: [
          { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI', default: 'AUTO_INCREMENT', extra: 'auto_increment', comment: '' },
          { name: 'order_number', type: 'VARCHAR(32)', nullable: false, key: 'UNI', default: '', extra: '', comment: '' },
          { name: 'user_id', type: 'BIGINT UNSIGNED', nullable: false, key: 'MUL', default: '', extra: '', comment: 'FK -> users.id' },
          { name: 'status', type: "ENUM('pending','paid','shipped','cancelled')", nullable: false, key: 'MUL', default: "'pending'", extra: '', comment: '' },
          { name: 'total_amount', type: 'DECIMAL(12,2)', nullable: false, key: '', default: '0.00', extra: '', comment: 'IDR' },
          { name: 'payment_method', type: 'VARCHAR(40)', nullable: true, key: '', default: 'NULL', extra: '', comment: '' },
          { name: 'notes', type: 'TEXT', nullable: true, key: '', default: 'NULL', extra: '', comment: '' },
          { name: 'created_at', type: 'TIMESTAMP', nullable: false, key: 'MUL', default: 'CURRENT_TIMESTAMP', extra: '', comment: '' },
        ],
        indexes: [
          { name: 'PRIMARY', type: 'PRIMARY', columns: 'id', cardinality: 64190 },
          { name: 'uq_orders_number', type: 'UNIQUE', columns: 'order_number', cardinality: 64190 },
          { name: 'idx_orders_user_id', type: 'INDEX', columns: 'user_id', cardinality: 15210 },
          { name: 'idx_orders_status_created', type: 'INDEX', columns: 'status, created_at', cardinality: 4120 },
        ],
        foreignKeys: [
          { name: 'fk_orders_user', column: 'user_id', refTable: 'users', refColumn: 'id', onUpdate: 'CASCADE', onDelete: 'RESTRICT' },
        ],
        rows: [
          { id: 9041, order_number: 'ORD-2026-09041', user_id: 1002, status: 'paid', total_amount: '1499000.00', payment_method: 'QRIS', notes: 'Kirim sebelum jam 5 sore', created_at: '2026-12-24 05:12:40' },
          { id: 9042, order_number: 'ORD-2026-09042', user_id: 1005, status: 'shipped', total_amount: '3250000.00', payment_method: 'VA_BCA', notes: null, created_at: '2026-12-23 22:18:05' },
          { id: 9043, order_number: 'ORD-2026-09043', user_id: 1003, status: 'pending', total_amount: '425000.00', payment_method: null, notes: 'Menunggu konfirmasi transfer', created_at: '2026-12-23 19:45:12' },
          { id: 9044, order_number: 'ORD-2026-09044', user_id: 1001, status: 'paid', total_amount: '890000.00', payment_method: 'CC_VISA', notes: null, created_at: '2026-12-23 16:04:33' },
          { id: 9045, order_number: 'ORD-2026-09045', user_id: 1006, status: 'cancelled', total_amount: '199000.00', payment_method: 'GOPAY', notes: 'User cancelled', created_at: '2026-12-22 11:30:00' },
          { id: 9046, order_number: 'ORD-2026-09046', user_id: 1002, status: 'shipped', total_amount: '2150000.00', payment_method: 'VA_MANDIRI', notes: 'Packing kayu', created_at: '2026-12-22 09:14:27' },
        ],
      },
      products: {
        engine: 'InnoDB',
        rowCount: 1284,
        dataSize: '1.1 MB',
        collation: 'utf8mb4_unicode_ci',
        comment: 'Product catalog & inventory',
        columns: [
          { name: 'id', type: 'INT UNSIGNED', nullable: false, key: 'PRI', default: 'AUTO_INCREMENT', extra: 'auto_increment', comment: '' },
          { name: 'sku', type: 'VARCHAR(48)', nullable: false, key: 'UNI', default: '', extra: '', comment: '' },
          { name: 'name', type: 'VARCHAR(160)', nullable: false, key: '', default: '', extra: '', comment: '' },
          { name: 'price', type: 'DECIMAL(10,2)', nullable: false, key: '', default: '0.00', extra: '', comment: '' },
          { name: 'stock', type: 'INT', nullable: false, key: '', default: '0', extra: '', comment: '' },
          { name: 'is_active', type: 'TINYINT(1)', nullable: false, key: '', default: '1', extra: '', comment: '' },
        ],
        indexes: [
          { name: 'PRIMARY', type: 'PRIMARY', columns: 'id', cardinality: 1284 },
          { name: 'uq_products_sku', type: 'UNIQUE', columns: 'sku', cardinality: 1284 },
        ],
        foreignKeys: [],
        rows: [
          { id: 101, sku: 'KB-MECH-75', name: 'Mechanical Keyboard 75% Gasket', price: '1499000.00', stock: 24, is_active: 1 },
          { id: 102, sku: 'MS-WL-PRO', name: 'Wireless Ergonomic Mouse Pro', price: '890000.00', stock: 58, is_active: 1 },
          { id: 103, sku: 'MON-4K-27', name: '27" IPS 4K USB-C Monitor', price: '5490000.00', stock: 7, is_active: 1 },
          { id: 104, sku: 'DOCK-TB4', name: 'Thunderbolt 4 Hub 12-in-1', price: '3250000.00', stock: 12, is_active: 1 },
          { id: 105, sku: 'CBL-USBC-2M', name: 'Braided USB-C 240W Cable 2m', price: '199000.00', stock: 0, is_active: 0 },
        ],
      },
      order_items: {
        engine: 'InnoDB',
        rowCount: 142800,
        dataSize: '26.4 MB',
        collation: 'utf8mb4_unicode_ci',
        comment: 'Line items per order',
        columns: [
          { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI', default: 'AUTO_INCREMENT', extra: 'auto_increment', comment: '' },
          { name: 'order_id', type: 'BIGINT UNSIGNED', nullable: false, key: 'MUL', default: '', extra: '', comment: '' },
          { name: 'product_id', type: 'INT UNSIGNED', nullable: false, key: 'MUL', default: '', extra: '', comment: '' },
          { name: 'qty', type: 'INT UNSIGNED', nullable: false, key: '', default: '1', extra: '', comment: '' },
          { name: 'unit_price', type: 'DECIMAL(10,2)', nullable: false, key: '', default: '', extra: '', comment: '' },
        ],
        indexes: [
          { name: 'PRIMARY', type: 'PRIMARY', columns: 'id', cardinality: 142800 },
          { name: 'idx_items_order', type: 'INDEX', columns: 'order_id', cardinality: 64190 },
        ],
        foreignKeys: [
          { name: 'fk_items_order', column: 'order_id', refTable: 'orders', refColumn: 'id', onUpdate: 'CASCADE', onDelete: 'CASCADE' },
          { name: 'fk_items_product', column: 'product_id', refTable: 'products', refColumn: 'id', onUpdate: 'CASCADE', onDelete: 'RESTRICT' },
        ],
        rows: [
          { id: 5001, order_id: 9041, product_id: 101, qty: 1, unit_price: '1499000.00' },
          { id: 5002, order_id: 9042, product_id: 104, qty: 1, unit_price: '3250000.00' },
          { id: 5003, order_id: 9044, product_id: 102, qty: 1, unit_price: '890000.00' },
        ],
      },
      audit_logs: {
        engine: 'InnoDB',
        rowCount: 310420,
        dataSize: '64.8 MB',
        collation: 'utf8mb4_unicode_ci',
        comment: 'System security & mutation audit trail',
        columns: [
          { name: 'id', type: 'BIGINT UNSIGNED', nullable: false, key: 'PRI', default: 'AUTO_INCREMENT', extra: 'auto_increment', comment: '' },
          { name: 'actor_id', type: 'BIGINT UNSIGNED', nullable: true, key: 'MUL', default: 'NULL', extra: '', comment: '' },
          { name: 'action', type: 'VARCHAR(64)', nullable: false, key: 'MUL', default: '', extra: '', comment: '' },
          { name: 'ip_address', type: 'VARCHAR(45)', nullable: false, key: '', default: '', extra: '', comment: '' },
          { name: 'created_at', type: 'TIMESTAMP', nullable: false, key: '', default: 'CURRENT_TIMESTAMP', extra: '', comment: '' },
        ],
        indexes: [{ name: 'PRIMARY', type: 'PRIMARY', columns: 'id', cardinality: 310420 }],
        foreignKeys: [],
        rows: [
          { id: 88101, actor_id: 1001, action: 'USER_LOGIN', ip_address: '103.28.12.44', created_at: '2026-12-24 06:12:08' },
          { id: 88102, actor_id: 1002, action: 'ORDER_PAID', ip_address: '182.1.45.90', created_at: '2026-12-24 05:12:41' },
          { id: 88103, actor_id: null, action: 'CRON_CLEANUP', ip_address: '127.0.0.1', created_at: '2026-12-24 04:00:00' },
        ],
      },
    },
    views: ['v_active_orders_summary', 'v_vip_customers'],
    procedures: ['sp_recalculate_stock', 'sp_archive_old_orders'],
  },
  analytics_dw: {
    collation: 'utf8mb4_general_ci',
    tables: {
      daily_revenue: {
        engine: 'InnoDB',
        rowCount: 730,
        dataSize: '128 KB',
        collation: 'utf8mb4_general_ci',
        comment: 'Aggregated daily GMV metrics',
        columns: [
          { name: 'metric_date', type: 'DATE', nullable: false, key: 'PRI', default: '', extra: '', comment: '' },
          { name: 'total_orders', type: 'INT', nullable: false, key: '', default: '0', extra: '', comment: '' },
          { name: 'gmv_idr', type: 'DECIMAL(14,2)', nullable: false, key: '', default: '0.00', extra: '', comment: '' },
        ],
        indexes: [{ name: 'PRIMARY', type: 'PRIMARY', columns: 'metric_date', cardinality: 730 }],
        foreignKeys: [],
        rows: [
          { metric_date: '2026-12-24', total_orders: 142, gmv_idr: '184520000.00' },
          { metric_date: '2026-12-23', total_orders: 389, gmv_idr: '492100000.00' },
          { metric_date: '2026-12-22', total_orders: 356, gmv_idr: '418900000.00' },
        ],
      },
    },
    views: ['v_monthly_cohort'],
    procedures: [],
  },
};

export function generateCreateTableSQL(tableName, tableMeta) {
  if (!tableMeta) return '';
  const lines = tableMeta.columns.map((col) => {
    const parts = [`  \`${col.name}\` ${col.type}`];
    if (!col.nullable) parts.push('NOT NULL');
    if (col.default && col.default !== 'AUTO_INCREMENT') {
      parts.push(`DEFAULT ${col.default}`);
    }
    if (col.extra) parts.push(col.extra.toUpperCase());
    if (col.comment) parts.push(`COMMENT '${col.comment}'`);
    return parts.join(' ');
  });

  tableMeta.indexes?.forEach((idx) => {
    if (idx.type === 'PRIMARY') {
      lines.push(`  PRIMARY KEY (\`${idx.columns}\`)`);
    } else if (idx.type === 'UNIQUE') {
      lines.push(`  UNIQUE KEY \`${idx.name}\` (\`${idx.columns}\`)`);
    } else {
      lines.push(`  KEY \`${idx.name}\` (${idx.columns.split(',').map((c) => `\`${c.trim()}\``).join(', ')})`);
    }
  });

  tableMeta.foreignKeys?.forEach((fk) => {
    lines.push(
      `  CONSTRAINT \`${fk.name}\` FOREIGN KEY (\`${fk.column}\`) REFERENCES \`${fk.refTable}\` (\`${fk.refColumn}\`) ON DELETE ${fk.onDelete} ON UPDATE ${fk.onUpdate}`
    );
  });

  return `CREATE TABLE \`${tableName}\` (\n${lines.join(',\n')}\n) ENGINE=${tableMeta.engine} DEFAULT CHARSET=utf8mb4 COLLATE=${tableMeta.collation} COMMENT='${tableMeta.comment}';`;
}

export function executeMockSQL(sqlText, activeDbName) {
  const start = performance.now();
  const trimmed = sqlText.trim().replace(/;+$/, '');
  const upper = trimmed.toUpperCase();
  const db = MOCK_DATABASES[activeDbName] || MOCK_DATABASES.ecommerce_prod;

  if (!trimmed) {
    return {
      error: 'Empty query.',
      durationMs: 1,
      columns: [],
      rows: [],
      affectedRows: 0,
    };
  }

  if (upper.startsWith('SHOW TABLES')) {
    const rows = Object.keys(db.tables).map((name) => ({
      [`Tables_in_${activeDbName}`]: name,
      Engine: db.tables[name].engine,
      Rows: db.tables[name].rowCount,
    }));
    return {
      columns: [`Tables_in_${activeDbName}`, 'Engine', 'Rows'],
      rows,
      affectedRows: 0,
      durationMs: Math.max(2, Math.round(performance.now() - start + 3)),
    };
  }

  if (upper.startsWith('SHOW DATABASES')) {
    const rows = Object.keys(MOCK_DATABASES).map((name) => ({ Database: name }));
    return {
      columns: ['Database'],
      rows,
      affectedRows: 0,
      durationMs: 2,
    };
  }

  const descMatch = trimmed.match(/^(?:DESCRIBE|DESC)\s+`?([a-zA-Z0-9_]+)`?/i);
  if (descMatch) {
    const tName = descMatch[1];
    const tbl = db.tables[tName];
    if (!tbl) {
      return {
        error: `ERROR 1146 (42S02): Table '${activeDbName}.${tName}' doesn't exist`,
        durationMs: 2,
        columns: [],
        rows: [],
        affectedRows: 0,
      };
    }
    return {
      columns: ['Field', 'Type', 'Null', 'Key', 'Default', 'Extra'],
      rows: tbl.columns.map((c) => ({
        Field: c.name,
        Type: c.type,
        Null: c.nullable ? 'YES' : 'NO',
        Key: c.key,
        Default: c.default === 'NULL' ? null : c.default,
        Extra: c.extra,
      })),
      affectedRows: 0,
      durationMs: 3,
    };
  }

  const selectMatch = trimmed.match(/^SELECT\s+([\s\S]+?)\s+FROM\s+`?([a-zA-Z0-9_]+)`?(?:\s+WHERE\s+([\s\S]+?))?(?:\s+LIMIT\s+(\d+))?$/i);
  if (selectMatch) {
    const [, colsExpr, tName, whereExpr, limitStr] = selectMatch;
    const tbl = db.tables[tName];
    if (!tbl) {
      return {
        error: `ERROR 1146 (42S02): Table '${activeDbName}.${tName}' doesn't exist`,
        durationMs: 2,
        columns: [],
        rows: [],
        affectedRows: 0,
      };
    }

    let rows = [...tbl.rows];

    if (whereExpr) {
      const eqMatch = whereExpr.match(/`?([a-zA-Z0-9_]+)`?\s*=\s*'?([^']+)'?/i);
      if (eqMatch) {
        const [, col, val] = eqMatch;
        rows = rows.filter((r) => String(r[col] ?? '').toLowerCase() === val.trim().toLowerCase());
      }
    }

    if (limitStr) {
      rows = rows.slice(0, Number(limitStr));
    }

    let columns = tbl.columns.map((c) => c.name);
    if (colsExpr.trim() !== '*') {
      const requested = colsExpr.split(',').map((s) => s.trim().replace(/`/g, ''));
      columns = requested.filter((c) => c in (tbl.rows[0] || {}) || tbl.columns.some((tc) => tc.name === c));
      if (columns.length === 0) {
        return {
          error: `ERROR 1054 (42S22): Unknown column '${colsExpr.trim()}' in 'field list'`,
          durationMs: 2,
          columns: [],
          rows: [],
          affectedRows: 0,
        };
      }
      rows = rows.map((r) => {
        const projected = {};
        columns.forEach((c) => {
          projected[c] = r[c];
        });
        return projected;
      });
    }

    return {
      columns,
      rows,
      affectedRows: 0,
      durationMs: 4,
    };
  }

  return {
    columns: ['Info'],
    rows: [{ Info: `Query executed (mock preview): ${trimmed.slice(0, 80)}` }],
    affectedRows: 1,
    durationMs: 5,
  };
}

use crate::sessions::SessionConfig;
use serde::Serialize;
use serde_json::{Map, Value};
use sqlx::mysql::{MySqlConnectOptions, MySqlPoolOptions, MySqlRow};
use sqlx::postgres::{PgConnectOptions, PgPoolOptions, PgRow};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions, SqliteRow};
use sqlx::{Column, Executor, MySqlPool, PgPool, Row, SqlitePool, TypeInfo};
use std::collections::HashMap;
use std::str::FromStr;
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

pub enum DbPool {
    MySql(MySqlPool),
    Postgres(PgPool),
    Sqlite(SqlitePool),
}

pub struct ActiveConnection {
    pub pool: DbPool,
    pub session: SessionConfig,
}

pub struct AppDbState {
    pub connections: Mutex<HashMap<String, ActiveConnection>>,
}

impl Default for AppDbState {
    fn default() -> Self {
        Self {
            connections: Mutex::new(HashMap::new()),
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestConnectionResult {
    pub ok: bool,
    pub version: String,
    pub latency_ms: u128,
    pub message: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectResult {
    pub version: String,
    pub databases: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableSummary {
    pub name: String,
    pub engine: String,
    pub row_count: i64,
    pub data_size: String,
    pub collation: String,
    pub comment: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DatabaseObjects {
    pub tables: Vec<TableSummary>,
    pub views: Vec<String>,
    pub procedures: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ColumnMeta {
    pub name: String,
    #[serde(rename = "type")]
    pub data_type: String,
    pub nullable: bool,
    pub key: String,
    pub default: String,
    pub extra: String,
    pub comment: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexMeta {
    pub name: String,
    #[serde(rename = "type")]
    pub index_type: String,
    pub columns: String,
    pub cardinality: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ForeignKeyMeta {
    pub name: String,
    pub column: String,
    pub ref_table: String,
    pub ref_column: String,
    pub on_update: String,
    pub on_delete: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TableStructure {
    pub columns: Vec<ColumnMeta>,
    pub indexes: Vec<IndexMeta>,
    pub foreign_keys: Vec<ForeignKeyMeta>,
    pub create_sql: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryResult {
    pub columns: Vec<String>,
    pub rows: Vec<Map<String, Value>>,
    pub affected_rows: u64,
    pub duration_ms: u128,
    pub sql: String,
    pub error: Option<String>,
}

fn format_bytes(bytes: i64) -> String {
    if bytes <= 0 {
        return "0 B".to_string();
    }
    let kb = bytes as f64 / 1024.0;
    if kb < 1024.0 {
        return format!("{:.0} KB", kb);
    }
    let mb = kb / 1024.0;
    if mb < 1024.0 {
        return format!("{:.1} MB", mb);
    }
    format!("{:.2} GB", mb / 1024.0)
}

async fn create_pool(session: &SessionConfig) -> Result<DbPool, String> {
    let db_type = session.db_type.to_lowercase();
    let first_db = session
        .databases
        .split(';')
        .map(|s| s.trim())
        .find(|s| !s.is_empty())
        .unwrap_or("");

    if db_type.contains("sqlite") {
        let path = if first_db.is_empty() {
            ":memory:"
        } else {
            first_db
        };
        let opts = SqliteConnectOptions::from_str(&format!("sqlite://{path}"))
            .map_err(|e| e.to_string())?
            .create_if_missing(true);
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .acquire_timeout(Duration::from_secs(6))
            .connect_with(opts)
            .await
            .map_err(|e| format!("SQLite connection error: {e}"))?;
        return Ok(DbPool::Sqlite(pool));
    }

    if db_type.contains("postgres") {
        let mut opts = PgConnectOptions::new()
            .host(if session.host.is_empty() {
                "127.0.0.1"
            } else {
                &session.host
            })
            .port(if session.port == 0 { 5432 } else { session.port })
            .username(if session.user.is_empty() {
                "postgres"
            } else {
                &session.user
            })
            .password(&session.password);
        if !first_db.is_empty() {
            opts = opts.database(first_db);
        } else {
            opts = opts.database("postgres");
        }
        let pool = PgPoolOptions::new()
            .max_connections(5)
            .acquire_timeout(Duration::from_secs(6))
            .connect_with(opts)
            .await
            .map_err(|e| format!("PostgreSQL connection error: {e}"))?;
        return Ok(DbPool::Postgres(pool));
    }

    // Default: MySQL / MariaDB
    let mut opts = MySqlConnectOptions::new()
        .host(if session.host.is_empty() {
            "127.0.0.1"
        } else {
            &session.host
        })
        .port(if session.port == 0 { 3306 } else { session.port })
        .username(if session.user.is_empty() {
            "root"
        } else {
            &session.user
        })
        .password(&session.password);
    if !first_db.is_empty() {
        opts = opts.database(first_db);
    }
    let pool = MySqlPoolOptions::new()
        .max_connections(5)
        .acquire_timeout(Duration::from_secs(6))
        .connect_with(opts)
        .await
        .map_err(|e| format!("MySQL/MariaDB connection error: {e}"))?;
    Ok(DbPool::MySql(pool))
}

async fn fetch_version(pool: &DbPool) -> String {
    match pool {
        DbPool::MySql(p) => sqlx::query_scalar::<_, String>("SELECT VERSION()")
            .fetch_one(p)
            .await
            .unwrap_or_else(|_| "MySQL / MariaDB".to_string()),
        DbPool::Postgres(p) => sqlx::query_scalar::<_, String>("SELECT version()")
            .fetch_one(p)
            .await
            .map(|v| v.split(',').next().unwrap_or(&v).to_string())
            .unwrap_or_else(|_| "PostgreSQL".to_string()),
        DbPool::Sqlite(p) => sqlx::query_scalar::<_, String>("SELECT sqlite_version()")
            .fetch_one(p)
            .await
            .map(|v| format!("SQLite {v}"))
            .unwrap_or_else(|_| "SQLite 3".to_string()),
    }
}

async fn fetch_databases(pool: &DbPool, session: &SessionConfig) -> Result<Vec<String>, String> {
    match pool {
        DbPool::MySql(p) => {
            if let Ok(dbs) = sqlx::query_scalar::<_, String>("SHOW DATABASES")
                .fetch_all(p)
                .await
            {
                return Ok(dbs);
            }
            // Fallback for restricted MySQL users without global SHOW DATABASES privilege
            let mut list: Vec<String> = sqlx::query_scalar::<_, String>(
                "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA ORDER BY SCHEMA_NAME",
            )
            .fetch_all(p)
            .await
            .unwrap_or_default();

            for configured in session
                .databases
                .split(';')
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                if !list.iter().any(|d| d == configured) {
                    list.push(configured.to_string());
                }
            }

            if list.is_empty() {
                if let Ok(Some(curr)) =
                    sqlx::query_scalar::<_, Option<String>>("SELECT DATABASE()")
                        .fetch_one(p)
                        .await
                {
                    if !curr.is_empty() {
                        list.push(curr);
                    }
                }
            }

            Ok(list)
        }
        DbPool::Postgres(p) => sqlx::query_scalar::<_, String>(
            "SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY datname",
        )
        .fetch_all(p)
        .await
        .map_err(|e| e.to_string()),
        DbPool::Sqlite(_) => Ok(vec!["main".to_string()]),
    }
}

fn mysql_col_str(row: &MySqlRow, name: &str) -> String {
    if let Ok(Some(s)) = row.try_get::<Option<String>, _>(name) {
        return s;
    }
    if let Ok(Some(b)) = row.try_get::<Option<Vec<u8>>, _>(name) {
        return String::from_utf8_lossy(&b).to_string();
    }
    String::new()
}

fn mysql_col_opt_str(row: &MySqlRow, name: &str) -> Option<String> {
    if let Ok(v) = row.try_get::<Option<String>, _>(name) {
        return v;
    }
    if let Ok(v) = row.try_get::<Option<Vec<u8>>, _>(name) {
        return v.map(|b| String::from_utf8_lossy(&b).to_string());
    }
    None
}

fn mysql_val_to_json(row: &MySqlRow, idx: usize) -> Value {
    let type_name = row.column(idx).type_info().name();
    if let Ok(v) = row.try_get::<Option<i64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<u64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<f64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<bool>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<String>, _>(idx) {
        return v.map(Value::String).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<chrono::NaiveDateTime>, _>(idx) {
        return v
            .map(|dt| Value::String(dt.format("%Y-%m-%d %H:%M:%S").to_string()))
            .unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>(idx) {
        return v
            .map(|dt| Value::String(dt.format("%Y-%m-%d %H:%M:%S").to_string()))
            .unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<chrono::NaiveDate>, _>(idx) {
        return v
            .map(|d| Value::String(d.format("%Y-%m-%d").to_string()))
            .unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<sqlx::types::BigDecimal>, _>(idx) {
        return v.map(|d| Value::String(d.to_string())).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<Vec<u8>>, _>(idx) {
        return v
            .map(|b| Value::String(String::from_utf8_lossy(&b).to_string()))
            .unwrap_or(Value::Null);
    }
    Value::String(format!("<{type_name}>"))
}

fn pg_val_to_json(row: &PgRow, idx: usize) -> Value {
    let type_name = row.column(idx).type_info().name();
    if let Ok(v) = row.try_get::<Option<i64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<i32>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<f64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<bool>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<String>, _>(idx) {
        return v.map(Value::String).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<chrono::NaiveDateTime>, _>(idx) {
        return v
            .map(|dt| Value::String(dt.format("%Y-%m-%d %H:%M:%S").to_string()))
            .unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<chrono::DateTime<chrono::Utc>>, _>(idx) {
        return v
            .map(|dt| Value::String(dt.format("%Y-%m-%d %H:%M:%S").to_string()))
            .unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<sqlx::types::Uuid>, _>(idx) {
        return v.map(|u| Value::String(u.to_string())).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<sqlx::types::BigDecimal>, _>(idx) {
        return v.map(|d| Value::String(d.to_string())).unwrap_or(Value::Null);
    }
    Value::String(format!("<{type_name}>"))
}

fn sqlite_val_to_json(row: &SqliteRow, idx: usize) -> Value {
    if let Ok(v) = row.try_get::<Option<i64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<f64>, _>(idx) {
        return v.map(Value::from).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<String>, _>(idx) {
        return v.map(Value::String).unwrap_or(Value::Null);
    }
    if let Ok(v) = row.try_get::<Option<Vec<u8>>, _>(idx) {
        return v
            .map(|b| Value::String(String::from_utf8_lossy(&b).to_string()))
            .unwrap_or(Value::Null);
    }
    Value::Null
}

#[tauri::command]
pub async fn test_connection(session: SessionConfig) -> Result<TestConnectionResult, String> {
    let start = Instant::now();
    match create_pool(&session).await {
        Ok(pool) => {
            let version = fetch_version(&pool).await;
            let latency_ms = start.elapsed().as_millis();
            Ok(TestConnectionResult {
                ok: true,
                message: format!("Connected to {version} • {latency_ms} ms"),
                version,
                latency_ms,
            })
        }
        Err(err) => Ok(TestConnectionResult {
            ok: false,
            version: String::new(),
            latency_ms: start.elapsed().as_millis(),
            message: err,
        }),
    }
}

#[tauri::command]
pub async fn connect_session(
    session: SessionConfig,
    state: tauri::State<'_, AppDbState>,
) -> Result<ConnectResult, String> {
    let pool = create_pool(&session).await?;
    let version = fetch_version(&pool).await;
    let databases = fetch_databases(&pool, &session).await?;

    let mut guard = state.connections.lock().await;
    guard.insert(session.id.clone(), ActiveConnection { pool, session });

    Ok(ConnectResult { version, databases })
}

#[tauri::command]
pub async fn disconnect_session(
    session_id: String,
    state: tauri::State<'_, AppDbState>,
) -> Result<(), String> {
    let mut guard = state.connections.lock().await;
    guard.remove(&session_id);
    Ok(())
}

#[tauri::command]
pub async fn load_database_objects(
    session_id: String,
    db_name: String,
    state: tauri::State<'_, AppDbState>,
) -> Result<DatabaseObjects, String> {
    let guard = state.connections.lock().await;
    let conn = guard.get(&session_id).ok_or("Session is not connected")?;

    match &conn.pool {
        DbPool::MySql(p) => {
            let safe_db = db_name.replace('`', "");
            let status_sql = format!("SHOW TABLE STATUS FROM `{safe_db}`");
            let mut tables = Vec::new();
            let mut views = Vec::new();

            if let Ok(rows) = p.fetch_all(status_sql.as_str()).await {
                for row in rows {
                    let name = mysql_col_str(&row, "Name");
                    if name.is_empty() {
                        continue;
                    }
                    let engine = mysql_col_opt_str(&row, "Engine");
                    let comment = mysql_col_str(&row, "Comment");
                    if engine.is_none() && comment.eq_ignore_ascii_case("VIEW") {
                        views.push(name);
                        continue;
                    }
                    let row_count: i64 = row
                        .try_get::<Option<u64>, _>("Rows")
                        .ok()
                        .flatten()
                        .map(|v| v as i64)
                        .or_else(|| row.try_get::<Option<i64>, _>("Rows").ok().flatten())
                        .unwrap_or(0);
                    let data_len: i64 = row
                        .try_get::<Option<u64>, _>("Data_length")
                        .ok()
                        .flatten()
                        .map(|v| v as i64)
                        .or_else(|| row.try_get::<Option<i64>, _>("Data_length").ok().flatten())
                        .unwrap_or(0);
                    let collation = mysql_col_str(&row, "Collation");
                    tables.push(TableSummary {
                        name,
                        engine: engine.unwrap_or_else(|| "InnoDB".to_string()),
                        row_count,
                        data_size: format_bytes(data_len),
                        collation,
                        comment,
                    });
                }
            } else {
                let info_rows = sqlx::query(&format!(
                    "SELECT TABLE_NAME, ENGINE, TABLE_TYPE, COALESCE(TABLE_ROWS, 0) AS TABLE_ROWS, COALESCE(DATA_LENGTH, 0) AS DATA_LENGTH, COALESCE(TABLE_COLLATION, '') AS TABLE_COLLATION, COALESCE(TABLE_COMMENT, '') AS TABLE_COMMENT
                     FROM information_schema.TABLES WHERE TABLE_SCHEMA = '{}' ORDER BY TABLE_NAME",
                    safe_db.replace('\'', "''")
                ))
                .fetch_all(p)
                .await
                .map_err(|e| format!("Failed to load tables: {e}"))?;

                for row in info_rows {
                    let name = mysql_col_str(&row, "TABLE_NAME");
                    if name.is_empty() {
                        continue;
                    }
                    let t_type = mysql_col_str(&row, "TABLE_TYPE");
                    if t_type.eq_ignore_ascii_case("VIEW") {
                        views.push(name);
                        continue;
                    }
                    let row_count: i64 = row
                        .try_get::<Option<u64>, _>("TABLE_ROWS")
                        .ok()
                        .flatten()
                        .map(|v| v as i64)
                        .or_else(|| row.try_get::<Option<i64>, _>("TABLE_ROWS").ok().flatten())
                        .unwrap_or(0);
                    let data_len: i64 = row
                        .try_get::<Option<u64>, _>("DATA_LENGTH")
                        .ok()
                        .flatten()
                        .map(|v| v as i64)
                        .or_else(|| row.try_get::<Option<i64>, _>("DATA_LENGTH").ok().flatten())
                        .unwrap_or(0);
                    tables.push(TableSummary {
                        name,
                        engine: mysql_col_opt_str(&row, "ENGINE").unwrap_or_else(|| "InnoDB".to_string()),
                        row_count,
                        data_size: format_bytes(data_len),
                        collation: mysql_col_str(&row, "TABLE_COLLATION"),
                        comment: mysql_col_str(&row, "TABLE_COMMENT"),
                    });
                }
            }

            let procs = sqlx::query_scalar::<_, String>(&format!(
                "SELECT ROUTINE_NAME FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = '{}' ORDER BY ROUTINE_NAME",
                db_name.replace('\'', "''")
            ))
            .fetch_all(p)
            .await
            .unwrap_or_default();

            Ok(DatabaseObjects {
                tables,
                views,
                procedures: procs,
            })
        }
        DbPool::Postgres(p) => {
            let rows = sqlx::query(
                "SELECT c.relname AS name, COALESCE(c.reltuples::bigint, 0) AS row_count, pg_total_relation_size(c.oid) AS size_bytes
                 FROM pg_class c
                 JOIN pg_namespace n ON n.oid = c.relnamespace
                 WHERE n.nspname = 'public' AND c.relkind = 'r'
                 ORDER BY c.relname",
            )
            .fetch_all(p)
            .await
            .map_err(|e| format!("Failed to load PostgreSQL tables: {e}"))?;

            let tables = rows
                .into_iter()
                .map(|r| TableSummary {
                    name: r.try_get("name").unwrap_or_default(),
                    engine: "PostgreSQL".to_string(),
                    row_count: r.try_get::<i64, _>("row_count").unwrap_or(0).max(0),
                    data_size: format_bytes(r.try_get::<i64, _>("size_bytes").unwrap_or(0)),
                    collation: "UTF8".to_string(),
                    comment: String::new(),
                })
                .collect();

            let views = sqlx::query_scalar::<_, String>(
                "SELECT table_name FROM information_schema.views WHERE table_schema = 'public' ORDER BY table_name",
            )
            .fetch_all(p)
            .await
            .unwrap_or_default();

            Ok(DatabaseObjects {
                tables,
                views,
                procedures: vec![],
            })
        }
        DbPool::Sqlite(p) => {
            let names = sqlx::query_scalar::<_, String>(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )
            .fetch_all(p)
            .await
            .map_err(|e| format!("Failed to load SQLite tables: {e}"))?;

            let mut tables = Vec::new();
            for name in names {
                let count: i64 = sqlx::query_scalar(&format!("SELECT COUNT(*) FROM \"{}\"", name.replace('"', "\"\"")))
                    .fetch_one(p)
                    .await
                    .unwrap_or(0);
                tables.push(TableSummary {
                    name,
                    engine: "SQLite".to_string(),
                    row_count: count,
                    data_size: "-".to_string(),
                    collation: "BINARY".to_string(),
                    comment: String::new(),
                });
            }

            let views = sqlx::query_scalar::<_, String>(
                "SELECT name FROM sqlite_master WHERE type='view' ORDER BY name",
            )
            .fetch_all(p)
            .await
            .unwrap_or_default();

            Ok(DatabaseObjects {
                tables,
                views,
                procedures: vec![],
            })
        }
    }
}

#[tauri::command]
pub async fn get_table_structure(
    session_id: String,
    db_name: String,
    table_name: String,
    state: tauri::State<'_, AppDbState>,
) -> Result<TableStructure, String> {
    let guard = state.connections.lock().await;
    let conn = guard.get(&session_id).ok_or("Session is not connected")?;

    match &conn.pool {
        DbPool::MySql(p) => {
            let safe_db = db_name.replace('`', "");
            let safe_tbl = table_name.replace('`', "");

            let col_rows = sqlx::query(&format!("SHOW FULL COLUMNS FROM `{safe_db}`.`{safe_tbl}`"))
                .fetch_all(p)
                .await
                .map_err(|e| e.to_string())?;

            let columns = col_rows
                .into_iter()
                .map(|r| ColumnMeta {
                    name: mysql_col_str(&r, "Field"),
                    data_type: mysql_col_str(&r, "Type"),
                    nullable: mysql_col_str(&r, "Null") == "YES",
                    key: mysql_col_str(&r, "Key"),
                    default: mysql_col_opt_str(&r, "Default")
                        .unwrap_or_else(|| "NULL".to_string()),
                    extra: mysql_col_str(&r, "Extra"),
                    comment: mysql_col_str(&r, "Comment"),
                })
                .collect();

            let idx_rows = sqlx::query(&format!("SHOW INDEX FROM `{safe_db}`.`{safe_tbl}`"))
                .fetch_all(p)
                .await
                .unwrap_or_default();

            let indexes = idx_rows
                .into_iter()
                .map(|r| {
                    let key_name: String = r.try_get("Key_name").unwrap_or_default();
                    let non_unique: i64 = r.try_get("Non_unique").unwrap_or(1);
                    IndexMeta {
                        index_type: if key_name == "PRIMARY" {
                            "PRIMARY".to_string()
                        } else if non_unique == 0 {
                            "UNIQUE".to_string()
                        } else {
                            "INDEX".to_string()
                        },
                        name: key_name,
                        columns: r.try_get("Column_name").unwrap_or_default(),
                        cardinality: r.try_get::<Option<i64>, _>("Cardinality").unwrap_or(None).unwrap_or(0),
                    }
                })
                .collect();

            let ddl_row = sqlx::query(&format!("SHOW CREATE TABLE `{safe_db}`.`{safe_tbl}`"))
                .fetch_optional(p)
                .await
                .ok()
                .flatten();
            let create_sql = ddl_row
                .map(|r| {
                    if let Ok(s) = r.try_get::<String, _>(1) {
                        s
                    } else if let Ok(b) = r.try_get::<Vec<u8>, _>(1) {
                        String::from_utf8_lossy(&b).to_string()
                    } else {
                        String::new()
                    }
                })
                .unwrap_or_default();

            let fk_rows = sqlx::query(&format!(
                "SELECT k.CONSTRAINT_NAME, k.COLUMN_NAME, k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME,
                        COALESCE(r.UPDATE_RULE, 'RESTRICT') AS UPDATE_RULE,
                        COALESCE(r.DELETE_RULE, 'RESTRICT') AS DELETE_RULE
                 FROM information_schema.KEY_COLUMN_USAGE k
                 LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r
                   ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
                 WHERE k.TABLE_SCHEMA = '{}' AND k.TABLE_NAME = '{}' AND k.REFERENCED_TABLE_NAME IS NOT NULL",
                safe_db.replace('\'', "''"),
                safe_tbl.replace('\'', "''")
            ))
            .fetch_all(p)
            .await
            .unwrap_or_default();

            let foreign_keys = fk_rows
                .into_iter()
                .map(|r| ForeignKeyMeta {
                    name: mysql_col_str(&r, "CONSTRAINT_NAME"),
                    column: mysql_col_str(&r, "COLUMN_NAME"),
                    ref_table: mysql_col_str(&r, "REFERENCED_TABLE_NAME"),
                    ref_column: mysql_col_str(&r, "REFERENCED_COLUMN_NAME"),
                    on_update: mysql_col_str(&r, "UPDATE_RULE"),
                    on_delete: mysql_col_str(&r, "DELETE_RULE"),
                })
                .collect();

            Ok(TableStructure {
                columns,
                indexes,
                foreign_keys,
                create_sql,
            })
        }
        DbPool::Postgres(p) => {
            let safe_tbl = table_name.replace('\'', "''");
            let col_rows = sqlx::query(&format!(
                "SELECT column_name, data_type, is_nullable, COALESCE(column_default, '') AS col_default
                 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = '{safe_tbl}'
                 ORDER BY ordinal_position"
            ))
            .fetch_all(p)
            .await
            .map_err(|e| e.to_string())?;

            let columns = col_rows
                .into_iter()
                .map(|r| ColumnMeta {
                    name: r.try_get("column_name").unwrap_or_default(),
                    data_type: r.try_get("data_type").unwrap_or_default(),
                    nullable: r.try_get::<String, _>("is_nullable").unwrap_or_default() == "YES",
                    key: String::new(),
                    default: r.try_get("col_default").unwrap_or_default(),
                    extra: String::new(),
                    comment: String::new(),
                })
                .collect();

            Ok(TableStructure {
                columns,
                indexes: vec![],
                foreign_keys: vec![],
                create_sql: format!("-- Table {table_name} (PostgreSQL)"),
            })
        }
        DbPool::Sqlite(p) => {
            let safe_tbl = table_name.replace('"', "\"\"");
            let col_rows = sqlx::query(&format!("PRAGMA table_info(\"{safe_tbl}\")"))
                .fetch_all(p)
                .await
                .map_err(|e| e.to_string())?;

            let columns = col_rows
                .into_iter()
                .map(|r| {
                    let pk: i64 = r.try_get("pk").unwrap_or(0);
                    let notnull: i64 = r.try_get("notnull").unwrap_or(0);
                    ColumnMeta {
                        name: r.try_get("name").unwrap_or_default(),
                        data_type: r.try_get("type").unwrap_or_default(),
                        nullable: notnull == 0,
                        key: if pk > 0 { "PRI".to_string() } else { String::new() },
                        default: r
                            .try_get::<Option<String>, _>("dflt_value")
                            .unwrap_or(None)
                            .unwrap_or_else(|| "NULL".to_string()),
                        extra: String::new(),
                        comment: String::new(),
                    }
                })
                .collect();

            let create_sql = sqlx::query_scalar::<_, String>(&format!(
                "SELECT sql FROM sqlite_master WHERE type='table' AND name='{}'",
                table_name.replace('\'', "''")
            ))
            .fetch_optional(p)
            .await
            .ok()
            .flatten()
            .unwrap_or_default();

            Ok(TableStructure {
                columns,
                indexes: vec![],
                foreign_keys: vec![],
                create_sql,
            })
        }
    }
}

#[tauri::command]
pub async fn get_table_data(
    session_id: String,
    db_name: String,
    table_name: String,
    where_clause: Option<String>,
    order_by: Option<String>,
    order_dir: Option<String>,
    limit: Option<u32>,
    state: tauri::State<'_, AppDbState>,
) -> Result<QueryResult, String> {
    let guard = state.connections.lock().await;
    let conn = guard.get(&session_id).ok_or("Session is not connected")?;
    let lim = limit.unwrap_or(1000);

    let where_sql = where_clause
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| format!(" WHERE {s}"))
        .unwrap_or_default();

    let order_sql = order_by
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|col| {
            let dir = if order_dir.as_deref() == Some("desc") {
                "DESC"
            } else {
                "ASC"
            };
            format!(" ORDER BY {col} {dir}")
        })
        .unwrap_or_default();

    let sql = match &conn.pool {
        DbPool::MySql(_) => format!(
            "SELECT * FROM `{}`.`{}`{where_sql}{order_sql} LIMIT {lim}",
            db_name.replace('`', ""),
            table_name.replace('`', "")
        ),
        DbPool::Postgres(_) | DbPool::Sqlite(_) => format!(
            "SELECT * FROM \"{}\"{where_sql}{order_sql} LIMIT {lim}",
            table_name.replace('"', "\"\"")
        ),
    };

    drop(guard);
    execute_query(session_id, db_name, sql, state).await
}

#[tauri::command]
pub async fn execute_query(
    session_id: String,
    db_name: String,
    sql: String,
    state: tauri::State<'_, AppDbState>,
) -> Result<QueryResult, String> {
    let start = Instant::now();
    let guard = state.connections.lock().await;
    let conn = guard.get(&session_id).ok_or("Session is not connected")?;

    let trimmed = sql.trim();
    let upper = trimmed.to_uppercase();
    let returns_rows = upper.starts_with("SELECT")
        || upper.starts_with("SHOW")
        || upper.starts_with("DESCRIBE")
        || upper.starts_with("DESC ")
        || upper.starts_with("EXPLAIN")
        || upper.starts_with("PRAGMA")
        || upper.starts_with("WITH");

    match &conn.pool {
        DbPool::MySql(p) => {
            let mut db_conn = p.acquire().await.map_err(|e| e.to_string())?;
            if !db_name.is_empty() && !upper.starts_with("SHOW DATABASES") {
                let use_sql = format!("USE `{}`", db_name.replace('`', ""));
                db_conn
                    .execute(use_sql.as_str())
                    .await
                    .map_err(|e| format!("Failed to select database `{db_name}`: {e}"))?;
            }
            if returns_rows {
                match db_conn.fetch_all(trimmed).await {
                    Ok(raw_rows) => {
                        let columns: Vec<String> = raw_rows
                            .first()
                            .map(|r| r.columns().iter().map(|c| c.name().to_string()).collect())
                            .unwrap_or_default();
                        let rows = raw_rows
                            .iter()
                            .map(|r| {
                                let mut map = Map::new();
                                for (i, col) in r.columns().iter().enumerate() {
                                    map.insert(col.name().to_string(), mysql_val_to_json(r, i));
                                }
                                map
                            })
                            .collect();
                        Ok(QueryResult {
                            columns,
                            rows,
                            affected_rows: 0,
                            duration_ms: start.elapsed().as_millis(),
                            sql: trimmed.to_string(),
                            error: None,
                        })
                    }
                    Err(e) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: 0,
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: Some(e.to_string()),
                    }),
                }
            } else {
                match db_conn.execute(trimmed).await {
                    Ok(res) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: res.rows_affected(),
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: None,
                    }),
                    Err(e) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: 0,
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: Some(e.to_string()),
                    }),
                }
            }
        }
        DbPool::Postgres(p) => {
            if returns_rows {
                match sqlx::query(trimmed).fetch_all(p).await {
                    Ok(raw_rows) => {
                        let columns: Vec<String> = raw_rows
                            .first()
                            .map(|r| r.columns().iter().map(|c| c.name().to_string()).collect())
                            .unwrap_or_default();
                        let rows = raw_rows
                            .iter()
                            .map(|r| {
                                let mut map = Map::new();
                                for (i, col) in r.columns().iter().enumerate() {
                                    map.insert(col.name().to_string(), pg_val_to_json(r, i));
                                }
                                map
                            })
                            .collect();
                        Ok(QueryResult {
                            columns,
                            rows,
                            affected_rows: 0,
                            duration_ms: start.elapsed().as_millis(),
                            sql: trimmed.to_string(),
                            error: None,
                        })
                    }
                    Err(e) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: 0,
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: Some(e.to_string()),
                    }),
                }
            } else {
                match sqlx::query(trimmed).execute(p).await {
                    Ok(res) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: res.rows_affected(),
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: None,
                    }),
                    Err(e) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: 0,
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: Some(e.to_string()),
                    }),
                }
            }
        }
        DbPool::Sqlite(p) => {
            if returns_rows {
                match sqlx::query(trimmed).fetch_all(p).await {
                    Ok(raw_rows) => {
                        let columns: Vec<String> = raw_rows
                            .first()
                            .map(|r| r.columns().iter().map(|c| c.name().to_string()).collect())
                            .unwrap_or_default();
                        let rows = raw_rows
                            .iter()
                            .map(|r| {
                                let mut map = Map::new();
                                for (i, col) in r.columns().iter().enumerate() {
                                    map.insert(col.name().to_string(), sqlite_val_to_json(r, i));
                                }
                                map
                            })
                            .collect();
                        Ok(QueryResult {
                            columns,
                            rows,
                            affected_rows: 0,
                            duration_ms: start.elapsed().as_millis(),
                            sql: trimmed.to_string(),
                            error: None,
                        })
                    }
                    Err(e) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: 0,
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: Some(e.to_string()),
                    }),
                }
            } else {
                match sqlx::query(trimmed).execute(p).await {
                    Ok(res) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: res.rows_affected(),
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: None,
                    }),
                    Err(e) => Ok(QueryResult {
                        columns: vec![],
                        rows: vec![],
                        affected_rows: 0,
                        duration_ms: start.elapsed().as_millis(),
                        sql: trimmed.to_string(),
                        error: Some(e.to_string()),
                    }),
                }
            }
        }
    }
}

#[tauri::command]
pub async fn export_database_sql(
    session_id: String,
    db_name: String,
    state: tauri::State<'_, AppDbState>,
) -> Result<String, String> {
    let guard = state.connections.lock().await;
    let conn = guard.get(&session_id).ok_or("Session is not connected")?;

    let mut out = String::new();
    out.push_str(&format!("-- db-lite SQL Dump\n-- Database: {db_name}\n\n"));

    match &conn.pool {
        DbPool::MySql(p) => {
            let safe_db = db_name.replace('`', "");
            let tables = sqlx::query_scalar::<_, String>(&format!(
                "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = '{}' AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
                safe_db.replace('\'', "''")
            ))
            .fetch_all(p)
            .await
            .map_err(|e| e.to_string())?;

            for tbl in tables {
                let safe_tbl = tbl.replace('`', "");
                out.push_str(&format!("-- Table: `{safe_tbl}`\nDROP TABLE IF EXISTS `{safe_tbl}`;\n"));
                if let Ok(Some(ddl_row)) = sqlx::query(&format!("SHOW CREATE TABLE `{safe_db}`.`{safe_tbl}`"))
                    .fetch_optional(p)
                    .await
                {
                    let ddl = if let Ok(s) = ddl_row.try_get::<String, _>(1) {
                        s
                    } else if let Ok(b) = ddl_row.try_get::<Vec<u8>, _>(1) {
                        String::from_utf8_lossy(&b).to_string()
                    } else {
                        String::new()
                    };
                    if !ddl.is_empty() {
                        out.push_str(&ddl);
                        out.push_str(";\n\n");
                    }
                }

                if let Ok(rows) = sqlx::query(&format!("SELECT * FROM `{safe_db}`.`{safe_tbl}` LIMIT 1000"))
                    .fetch_all(p)
                    .await
                {
                    if !rows.is_empty() {
                        let cols: Vec<String> = rows[0]
                            .columns()
                            .iter()
                            .map(|c| format!("`{}`", c.name()))
                            .collect();
                        for r in &rows {
                            let vals: Vec<String> = (0..cols.len())
                                .map(|i| match mysql_val_to_json(r, i) {
                                    Value::Null => "NULL".to_string(),
                                    Value::Number(n) => n.to_string(),
                                    Value::Bool(b) => if b { "1" } else { "0" }.to_string(),
                                    Value::String(s) => format!("'{}'", s.replace('\\', "\\\\").replace('\'', "''")),
                                    other => format!("'{}'", other.to_string().replace('\'', "''")),
                                })
                                .collect();
                            out.push_str(&format!(
                                "INSERT INTO `{safe_tbl}` ({}) VALUES ({});\n",
                                cols.join(", "),
                                vals.join(", ")
                            ));
                        }
                        out.push('\n');
                    }
                }
            }
        }
        DbPool::Sqlite(p) => {
            let rows = sqlx::query(
                "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )
            .fetch_all(p)
            .await
            .map_err(|e| e.to_string())?;
            for r in rows {
                let name: String = r.try_get("name").unwrap_or_default();
                let sql: String = r.try_get("sql").unwrap_or_default();
                out.push_str(&format!("-- Table: {name}\n{sql};\n\n"));
            }
        }
        DbPool::Postgres(_) => {
            out.push_str("-- PostgreSQL SQL dump export is not yet supported in this build.\n");
        }
    }

    Ok(out)
}

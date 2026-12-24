mod db;
mod sessions;

use db::AppDbState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppDbState::default())
        .invoke_handler(tauri::generate_handler![
            sessions::load_sessions,
            sessions::save_sessions,
            db::test_connection,
            db::connect_session,
            db::disconnect_session,
            db::load_database_objects,
            db::get_table_structure,
            db::get_table_data,
            db::execute_query,
            db::export_database_sql,
        ])
        .run(tauri::generate_context!())
        .expect("error while running db-lite Tauri application");
}

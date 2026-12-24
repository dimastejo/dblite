use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionConfig {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub folder: String,
    #[serde(rename = "type")]
    pub db_type: String,
    pub host: String,
    pub port: u16,
    pub user: String,
    pub password: String,
    #[serde(default)]
    pub databases: String,
    #[serde(default)]
    pub version: String,
}

fn sessions_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app config dir: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {e}"))?;
    }
    Ok(dir.join("sessions.json"))
}

#[tauri::command]
pub fn load_sessions(app: AppHandle) -> Result<Vec<SessionConfig>, String> {
    let path = sessions_file_path(&app)?;
    if !path.exists() {
        // Migrate sessions from previous identifier if present
        if let Some(legacy_dir) = path.parent().and_then(|p| p.parent()) {
            let legacy_file = legacy_dir.join("com.dimasagil.heidimac").join("sessions.json");
            if legacy_file.exists() {
                if let Ok(content) = fs::read_to_string(&legacy_file) {
                    let _ = fs::write(&path, &content);
                    if let Ok(parsed) = serde_json::from_str::<Vec<SessionConfig>>(&content) {
                        return Ok(parsed);
                    }
                }
            }
        }
        let empty: Vec<SessionConfig> = Vec::new();
        fs::write(&path, "[]").map_err(|e| format!("Write error: {e}"))?;
        return Ok(empty);
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Read error: {e}"))?;
    serde_json::from_str(&content).map_err(|e| format!("Parse sessions.json error: {e}"))
}

#[tauri::command]
pub fn save_sessions(app: AppHandle, sessions: Vec<SessionConfig>) -> Result<(), String> {
    let path = sessions_file_path(&app)?;
    let json =
        serde_json::to_string_pretty(&sessions).map_err(|e| format!("Serialize error: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Write error: {e}"))?;
    Ok(())
}

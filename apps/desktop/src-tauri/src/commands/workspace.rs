use crate::state::{AppState, BackendInfo};

/// Native folder picker. Returns the selected path, or None if cancelled.
#[tauri::command]
pub fn pick_directory() -> Option<String> {
    rfd::FileDialog::new()
        .pick_folder()
        .map(|p| p.to_string_lossy().to_string())
}

/// Backend port/health for the UI. Never exposes the session token.
#[tauri::command]
pub fn backend_status(state: tauri::State<'_, AppState>) -> Option<BackendInfo> {
    state
        .backend
        .lock()
        .ok()
        .and_then(|slot| slot.clone())
}

mod commands;
mod services;
mod state;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(state::AppState::default())
        .setup(|app| {
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                services::backend::spawn_and_inject(&handle);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::workspace::pick_directory,
            commands::workspace::backend_status
        ])
        .build(tauri::generate_context!())
        .expect("error while building SAW AI Command Center")
        .run(|app_handle, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                services::backend::kill_child(app_handle);
            }
        });
}

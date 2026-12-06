mod commands;
mod persistence;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(persistence::ProfileState::new(env!("CARGO_PKG_VERSION")))
        .invoke_handler(tauri::generate_handler![
            commands::app_version,
            commands::profile_create,
            commands::profile_open,
            commands::profile_switch,
            commands::profile_close,
            commands::profile_info,
            commands::profile_load_season,
            commands::profile_save_season,
            commands::game_day_delete,
            commands::price_rule_delete,
            commands::pdf_save,
        ])
        .run(tauri::generate_context!())
        .expect("Fehler beim Starten der Highlightkasse");
}

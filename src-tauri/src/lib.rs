mod google;

#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // Atualização automática: busca o latest.json do último release no GitHub.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .invoke_handler(tauri::generate_handler![
            google::google_sign_in,
            google::google_refresh,
            google::google_sign_out,
            print_page
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Form ATM");
}

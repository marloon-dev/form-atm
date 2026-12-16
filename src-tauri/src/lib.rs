mod google;

#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

/// Exportar PDF: recebe os bytes do PDF (corpo binário do invoke) e o nome sugerido
/// (cabeçalho "file-name"), abre a janela "Salvar como" do sistema e grava o arquivo.
/// Devolve false se a pessoa cancelar.
#[tauri::command]
async fn save_pdf(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("conteúdo do PDF inválido".into());
    };
    let name = request
        .headers()
        .get("file-name")
        .and_then(|v| v.to_str().ok())
        .map(|v| v.replace(['/', '\\', ':'], "-"))
        .filter(|v| v.ends_with(".pdf"))
        .unwrap_or_else(|| "ficha-form-atm.pdf".into());
    let Some(path) = app.dialog().file().set_file_name(&name).add_filter("PDF", &["pdf"]).blocking_save_file() else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(path, bytes).map_err(|e| e.to_string())?;
    Ok(true)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        // Atualização automática: busca o latest.json do último release no GitHub.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            google::google_sign_in,
            google::google_refresh,
            google::google_sign_out,
            print_page,
            save_pdf
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o Form ATM");
}

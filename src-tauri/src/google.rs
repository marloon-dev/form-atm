//! Login Google no macOS: OAuth 2.0 para apps instalados (cliente "App para computador"),
//! Authorization Code + PKCE, com retorno em http://127.0.0.1:<porta aleatória>.
//! O refresh token fica no Keychain do macOS; o JavaScript só recebe o access token (1 hora).

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::time::{Duration, Instant};
use tauri_plugin_opener::OpenerExt;

const AUTH_URL: &str = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL: &str = "https://oauth2.googleapis.com/token";
const REVOKE_URL: &str = "https://oauth2.googleapis.com/revoke";
const SCOPES: &str = "openid email profile https://www.googleapis.com/auth/drive.file";
const KEYCHAIN_SERVICE: &str = "app.formatm.google";
const KEYCHAIN_ACCOUNT: &str = "refresh_token";
const LOGIN_TIMEOUT: Duration = Duration::from_secs(300);

#[derive(Debug, Serialize, Deserialize)]
pub struct TokenResponse {
    pub access_token: String,
    pub expires_in: u64,
    #[serde(default)]
    pub scope: String,
    #[serde(default, skip_serializing)]
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub id_token: Option<String>,
}

fn random_token(bytes: usize) -> String {
    let mut buf = vec![0u8; bytes];
    rand::rngs::OsRng.fill_bytes(&mut buf);
    URL_SAFE_NO_PAD.encode(buf)
}

fn keychain() -> Result<keyring::Entry, String> {
    keyring::Entry::new(KEYCHAIN_SERVICE, KEYCHAIN_ACCOUNT).map_err(|e| e.to_string())
}

const DONE_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Form ATM</title>\
<body style=\"font-family:-apple-system,sans-serif;background:#f4f7f8;color:#1b3042;display:grid;place-items:center;height:100vh;margin:0\">\
<div style=\"text-align:center\"><h2>Pronto!</h2><p>Pode fechar esta aba e voltar ao Form ATM.</p></div>";

/// Espera o Google redirecionar o navegador para 127.0.0.1 e devolve (code, state).
fn wait_for_redirect(listener: TcpListener) -> Result<(String, String), String> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let started = Instant::now();
    loop {
        match listener.accept() {
            Ok((mut stream, _)) => {
                stream.set_nonblocking(false).ok();
                stream.set_read_timeout(Some(Duration::from_secs(10))).ok();
                let mut line = String::new();
                BufReader::new(&stream).read_line(&mut line).map_err(|e| e.to_string())?;
                // "GET /?code=...&state=... HTTP/1.1"
                let path = line.split_whitespace().nth(1).unwrap_or("/");
                let url = url::Url::parse(&format!("http://127.0.0.1{path}")).map_err(|e| e.to_string())?;
                let get = |k: &str| url.query_pairs().find(|(key, _)| key == k).map(|(_, v)| v.into_owned());
                if get("code").is_none() && get("error").is_none() {
                    // favicon ou outra requisição do navegador: ignora e continua esperando.
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                    continue;
                }
                let body = DONE_PAGE;
                let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body);
                if let Some(error) = get("error") {
                    return Err(if error == "access_denied" { "cancelled".into() } else { error });
                }
                return Ok((get("code").unwrap_or_default(), get("state").unwrap_or_default()));
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                if started.elapsed() > LOGIN_TIMEOUT {
                    return Err("cancelled".into());
                }
                std::thread::sleep(Duration::from_millis(120));
            }
            Err(e) => return Err(e.to_string()),
        }
    }
}

async fn token_request(params: &[(&str, &str)]) -> Result<TokenResponse, String> {
    let res = reqwest::Client::new()
        .post(TOKEN_URL)
        .form(params)
        .send()
        .await
        .map_err(|e| format!("Sem conexão com o Google: {e}"))?;
    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        if text.contains("invalid_grant") {
            return Err("not-signed-in".into());
        }
        return Err(format!("Google recusou o login ({status}): {text}"));
    }
    res.json::<TokenResponse>().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn google_sign_in(app: tauri::AppHandle, client_id: String, client_secret: String) -> Result<TokenResponse, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{port}");
    let verifier = random_token(48);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    let state = random_token(16);

    let mut auth = url::Url::parse(AUTH_URL).unwrap();
    auth.query_pairs_mut()
        .append_pair("client_id", &client_id)
        .append_pair("redirect_uri", &redirect_uri)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent select_account");
    app.opener().open_url(auth.as_str(), None::<&str>).map_err(|e| e.to_string())?;

    let (code, returned_state) = tauri::async_runtime::spawn_blocking(move || wait_for_redirect(listener))
        .await
        .map_err(|e| e.to_string())??;
    if returned_state != state {
        return Err("Resposta de login inválida (state não confere).".into());
    }

    let tokens = token_request(&[
        ("code", code.as_str()),
        ("client_id", client_id.as_str()),
        ("client_secret", client_secret.as_str()),
        ("redirect_uri", redirect_uri.as_str()),
        ("grant_type", "authorization_code"),
        ("code_verifier", verifier.as_str()),
    ])
    .await?;
    if let Some(refresh) = &tokens.refresh_token {
        // Sem cofre de senhas (ex.: Linux sem Secret Service) o login funciona, só não é lembrado.
        if let Ok(entry) = keychain() { let _ = entry.set_password(refresh); }
    }
    Ok(tokens)
}

#[tauri::command]
pub async fn google_refresh(client_id: String, client_secret: String) -> Result<TokenResponse, String> {
    let refresh = keychain()?.get_password().map_err(|_| "not-signed-in".to_string())?;
    token_request(&[
        ("refresh_token", refresh.as_str()),
        ("client_id", client_id.as_str()),
        ("client_secret", client_secret.as_str()),
        ("grant_type", "refresh_token"),
    ])
    .await
}

#[tauri::command]
pub async fn google_sign_out() -> Result<(), String> {
    let entry = keychain()?;
    if let Ok(refresh) = entry.get_password() {
        // Revoga no Google também; se estiver sem internet, ao menos apaga do Keychain.
        let _ = reqwest::Client::new().post(REVOKE_URL).form(&[("token", refresh.as_str())]).send().await;
    }
    let _ = entry.delete_credential();
    Ok(())
}

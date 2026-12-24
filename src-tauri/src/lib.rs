use serde::{Deserialize, Serialize};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::PathBuf;
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use url::Url;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeBrowserReq {
    pub device_id: String,
    pub alias: String,
    pub url: String,
    pub width: f64,
    pub height: f64,
    pub user_agent: String,
    pub proxy_url: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InternetCheckRes {
    pub ok: bool,
    pub latency_ms: u64,
    pub note: String,
}

fn sanitize_label(raw: &str) -> String {
    let mut out: String = raw
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .collect();
    if out.is_empty() {
        out.push_str("device");
    }
    format!("dev-{out}")
}

#[tauri::command]
async fn open_device_browser(app: AppHandle, req: NativeBrowserReq) -> Result<String, String> {
    let parsed = Url::parse(&req.url).map_err(|e| format!("Invalid URL: {e}"))?;
    let scheme = parsed.scheme();
    if scheme != "http" && scheme != "https" {
        return Err("Only http:// and https:// URLs are allowed.".to_string());
    }

    let label = sanitize_label(&req.device_id);
    if let Some(existing) = app.get_webview_window(&label) {
        existing.set_focus().map_err(|e| e.to_string())?;
        existing.navigate(parsed).map_err(|e| e.to_string())?;
        return Ok(format!("navigated:{label}"));
    }

    let data_dir: PathBuf = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("profiles")
        .join(&label);

    let mut builder = WebviewWindowBuilder::new(&app, &label, WebviewUrl::External(parsed))
        .title(format!("Device #{} — Internet Browser", req.alias))
        .inner_size(req.width.max(320.0), req.height.max(480.0))
        .data_directory(data_dir)
        .user_agent(&req.user_agent);

    if let Some(proxy_raw) = req.proxy_url {
        let trimmed = proxy_raw.trim();
        if !trimmed.is_empty() {
            let proxy_url = Url::parse(trimmed).map_err(|e| format!("Invalid proxy URL: {e}"))?;
            builder = builder.proxy_url(proxy_url);
        }
    }

    builder.build().map_err(|e| format!("WebView build failed: {e}"))?;
    Ok(format!("opened:{label}"))
}

#[tauri::command]
fn check_internet(url: Option<String>) -> InternetCheckRes {
    let target = url.unwrap_or_else(|| "https://www.google.com".to_string());
    let host = Url::parse(&target)
        .ok()
        .and_then(|u| u.host_str().map(|s| s.to_string()))
        .unwrap_or_else(|| "1.1.1.1".to_string());
    let addr_str = format!("{host}:443");

    let start = Instant::now();
    let addrs = match addr_str.to_socket_addrs() {
        Ok(mut iter) => iter.next(),
        Err(e) => {
            return InternetCheckRes {
                ok: false,
                latency_ms: 0,
                note: format!("DNS resolution failed: {e}"),
            };
        }
    };

    if let Some(addr) = addrs {
        match TcpStream::connect_timeout(&addr, Duration::from_secs(3)) {
            Ok(_) => InternetCheckRes {
                ok: true,
                latency_ms: start.elapsed().as_millis() as u64,
                note: format!("TCP 443 reachable on {host}"),
            },
            Err(e) => InternetCheckRes {
                ok: false,
                latency_ms: start.elapsed().as_millis() as u64,
                note: format!("Connection failed: {e}"),
            },
        }
    } else {
        InternetCheckRes {
            ok: false,
            latency_ms: 0,
            note: "No IP address resolved".to_string(),
        }
    }
}

#[tauri::command]
fn scan_adb_devices() -> Result<Vec<String>, String> {
    let output = Command::new("adb")
        .arg("devices")
        .output()
        .map_err(|e| format!("Failed to run adb (is Android platform-tools in PATH?): {e}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let devices = stdout
        .lines()
        .skip(1)
        .filter_map(|line| {
            let mut parts = line.split_whitespace();
            let serial = parts.next()?;
            let state = parts.next()?;
            if state == "device" {
                Some(serial.to_string())
            } else {
                None
            }
        })
        .collect();
    Ok(devices)
}

#[tauri::command]
fn install_apk_adb(serial: String, apk_path: String) -> Result<String, String> {
    if serial.trim().is_empty() || apk_path.trim().is_empty() {
        return Err("Serial and APK path are required.".to_string());
    }
    let output = Command::new("adb")
        .args(["-s", serial.trim(), "install", "-r", apk_path.trim()])
        .output()
        .map_err(|e| format!("Failed to run adb install: {e}"))?;

    if !output.status.success() {
        return Err(String::from_utf8_lossy(&output.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            open_device_browser,
            check_internet,
            scan_adb_devices,
            install_apk_adb
        ])
        .run(tauri::generate_context!())
        .expect("error while running Phone Sim Studio");
}

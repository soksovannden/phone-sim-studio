mod adb;
mod bridge;
mod vm;

use adb::{
    capture_screenshot_base64, connect_adb, install_apk, launch_scrcpy, list_adb_devices,
    open_url_in_android, send_android_command, set_android_http_proxy, test_internet_in_android,
    AdbDeviceInfo, AdbInternetResult,
};
use bridge::{BridgeManager, BridgeStatus};
use serde::{Deserialize, Serialize};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use url::Url;
use vm::{
    clone_vm_instance, list_vm_instances, run_diagnostics, start_vm_instance, stop_vm_instance,
    HostDiagnostics, VmCloneReq, VmInstanceInfo, VmStartReq,
};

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
fn get_host_diagnostics() -> HostDiagnostics {
    run_diagnostics()
}

#[tauri::command]
fn list_vms() -> Vec<VmInstanceInfo> {
    list_vm_instances()
}

#[tauri::command]
fn start_vm(req: VmStartReq) -> Result<String, String> {
    start_vm_instance(req)
}

#[tauri::command]
fn stop_vm(engine: String, target: String) -> Result<String, String> {
    stop_vm_instance(&engine, &target)
}

#[tauri::command]
fn clone_vm(req: VmCloneReq) -> Result<String, String> {
    clone_vm_instance(req)
}

#[tauri::command]
fn scan_adb_devices() -> Result<Vec<String>, String> {
    Ok(list_adb_devices()?.into_iter().map(|d| d.serial).collect())
}

#[tauri::command]
fn list_adb_devices_detailed() -> Result<Vec<AdbDeviceInfo>, String> {
    list_adb_devices()
}

#[tauri::command]
fn adb_connect(endpoint: String) -> Result<String, String> {
    connect_adb(&endpoint)
}

#[tauri::command]
fn adb_open_url(serial: String, url: String) -> Result<String, String> {
    open_url_in_android(&serial, &url)
}

#[tauri::command]
fn adb_test_internet(serial: String) -> Result<AdbInternetResult, String> {
    test_internet_in_android(&serial)
}

#[tauri::command]
fn adb_set_proxy(serial: String, proxy: String) -> Result<String, String> {
    set_android_http_proxy(&serial, &proxy)
}

#[tauri::command]
fn adb_send_command(serial: String, action: String, payload: Option<String>) -> Result<String, String> {
    send_android_command(&serial, &action, payload.as_deref())
}

#[tauri::command]
fn install_apk_adb(serial: String, apk_path: String) -> Result<String, String> {
    install_apk(&serial, &apk_path)
}

#[tauri::command]
fn adb_screenshot(serial: String) -> Result<String, String> {
    capture_screenshot_base64(&serial)
}

#[tauri::command]
fn adb_launch_scrcpy(serial: String, title: Option<String>) -> Result<String, String> {
    launch_scrcpy(&serial, title.as_deref())
}

#[tauri::command]
fn start_remote_bridge(state: State<'_, Mutex<BridgeManager>>, port: Option<u16>) -> Result<BridgeStatus, String> {
    let mut mgr = state.lock().map_err(|_| "Bridge lock poisoned".to_string())?;
    mgr.start(port.unwrap_or(17890))
}

#[tauri::command]
fn stop_remote_bridge(state: State<'_, Mutex<BridgeManager>>) -> Result<BridgeStatus, String> {
    let mut mgr = state.lock().map_err(|_| "Bridge lock poisoned".to_string())?;
    Ok(mgr.stop())
}

#[tauri::command]
fn get_remote_bridge_status(state: State<'_, Mutex<BridgeManager>>) -> Result<BridgeStatus, String> {
    let mgr = state.lock().map_err(|_| "Bridge lock poisoned".to_string())?;
    Ok(mgr.current())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(BridgeManager::default()))
        .invoke_handler(tauri::generate_handler![
            open_device_browser,
            check_internet,
            get_host_diagnostics,
            list_vms,
            start_vm,
            stop_vm,
            clone_vm,
            scan_adb_devices,
            list_adb_devices_detailed,
            adb_connect,
            adb_open_url,
            adb_test_internet,
            adb_set_proxy,
            adb_send_command,
            install_apk_adb,
            adb_screenshot,
            adb_launch_scrcpy,
            start_remote_bridge,
            stop_remote_bridge,
            get_remote_bridge_status
        ])
        .run(tauri::generate_context!())
        .expect("error while running Phone Sim Studio");
}

use crate::adb::{
    capture_screenshot_base64, list_adb_devices, open_url_in_android, send_android_command,
    test_internet_in_android,
};
use crate::vm::{list_vm_instances, run_diagnostics, start_vm_instance, stop_vm_instance, VmStartReq};
use serde::Serialize;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BridgeStatus {
    pub running: bool,
    pub bind_url: String,
    pub lan_ip: String,
    pub port: u16,
    pub token: String,
}

#[derive(Default)]
pub struct BridgeManager {
    running: Option<Arc<AtomicBool>>,
    status: Mutex<Option<BridgeStatus>>,
}

fn detect_lan_ip() -> String {
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                return addr.ip().to_string();
            }
        }
    }
    "127.0.0.1".into()
}

fn generate_token() -> String {
    let mut bytes = [0u8; 16];
    if getrandom::getrandom(&mut bytes).is_err() {
        return "fallback-set-manual-token".into();
    }
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn respond_json(stream: &mut TcpStream, status: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {status}\r\n\
         Content-Type: application/json; charset=utf-8\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Headers: Content-Type, X-Bridge-Token\r\n\
         Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
         Content-Length: {}\r\n\
         Connection: close\r\n\r\n{}",
        body.len(),
        body
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}

fn extract_header<'a>(headers: &'a str, name: &str) -> Option<&'a str> {
    let target = name.to_ascii_lowercase();
    for line in headers.lines().skip(1) {
        if let Some((k, v)) = line.split_once(':') {
            if k.trim().to_ascii_lowercase() == target {
                return Some(v.trim());
            }
        }
    }
    None
}

fn handle_client(mut stream: TcpStream, token: &str) {
    let mut buf = vec![0u8; 65536];
    let Ok(n) = stream.read(&mut buf) else {
        return;
    };
    if n == 0 {
        return;
    }
    let raw = String::from_utf8_lossy(&buf[..n]);
    let Some((headers, body)) = raw.split_once("\r\n\r\n") else {
        return;
    };
    let mut first = headers.lines().next().unwrap_or("").split_whitespace();
    let method = first.next().unwrap_or("");
    let path = first.next().unwrap_or("/");

    if method == "OPTIONS" {
        respond_json(&mut stream, "204 No Content", "");
        return;
    }

    let provided = extract_header(headers, "X-Bridge-Token").unwrap_or("");
    if provided != token {
        respond_json(&mut stream, "401 Unauthorized", r#"{"error":"Invalid pairing token"}"#);
        return;
    }

    match (method, path) {
        ("GET", "/api/status") => {
            let diag = serde_json::to_string(&run_diagnostics()).unwrap_or_else(|_| "{}".into());
            respond_json(&mut stream, "200 OK", &diag);
        }
        ("GET", "/api/vms") => {
            let vms = serde_json::to_string(&list_vm_instances()).unwrap_or_else(|_| "[]".into());
            respond_json(&mut stream, "200 OK", &vms);
        }
        ("GET", "/api/devices") => match list_adb_devices() {
            Ok(list) => respond_json(&mut stream, "200 OK", &serde_json::to_string(&list).unwrap_or_default()),
            Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
        },
        ("POST", "/api/vm/start") => {
            let Ok(req) = serde_json::from_str::<VmStartReq>(body) else {
                respond_json(&mut stream, "400 Bad Request", r#"{"error":"Invalid JSON"}"#);
                return;
            };
            match start_vm_instance(req) {
                Ok(msg) => respond_json(&mut stream, "200 OK", &serde_json::json!({"message": msg}).to_string()),
                Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
            }
        }
        ("POST", "/api/vm/stop") => {
            let v: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
            let engine = v.get("engine").and_then(|x| x.as_str()).unwrap_or("");
            let target = v.get("target").and_then(|x| x.as_str()).unwrap_or("");
            match stop_vm_instance(engine, target) {
                Ok(msg) => respond_json(&mut stream, "200 OK", &serde_json::json!({"message": msg}).to_string()),
                Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
            }
        }
        ("POST", "/api/adb/open-url") => {
            let v: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
            let serial = v.get("serial").and_then(|x| x.as_str()).unwrap_or("");
            let url = v.get("url").and_then(|x| x.as_str()).unwrap_or("");
            match open_url_in_android(serial, url) {
                Ok(msg) => respond_json(&mut stream, "200 OK", &serde_json::json!({"message": msg}).to_string()),
                Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
            }
        }
        ("POST", "/api/adb/command") => {
            let v: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
            let serial = v.get("serial").and_then(|x| x.as_str()).unwrap_or("");
            let action = v.get("action").and_then(|x| x.as_str()).unwrap_or("");
            let payload = v.get("payload").and_then(|x| x.as_str());
            match send_android_command(serial, action, payload) {
                Ok(msg) => respond_json(&mut stream, "200 OK", &serde_json::json!({"message": msg}).to_string()),
                Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
            }
        }
        ("POST", "/api/adb/test-internet") => {
            let v: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
            let serial = v.get("serial").and_then(|x| x.as_str()).unwrap_or("");
            match test_internet_in_android(serial) {
                Ok(res) => respond_json(&mut stream, "200 OK", &serde_json::to_string(&res).unwrap_or_default()),
                Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
            }
        }
        ("POST", "/api/adb/screenshot") => {
            let v: serde_json::Value = serde_json::from_str(body).unwrap_or_default();
            let serial = v.get("serial").and_then(|x| x.as_str()).unwrap_or("");
            match capture_screenshot_base64(serial) {
                Ok(data_url) => respond_json(&mut stream, "200 OK", &serde_json::json!({"image": data_url}).to_string()),
                Err(e) => respond_json(&mut stream, "500 Internal Server Error", &serde_json::json!({"error": e}).to_string()),
            }
        }
        _ => respond_json(&mut stream, "404 Not Found", r#"{"error":"Not found"}"#),
    }
}

impl BridgeManager {
    pub fn start(&mut self, port: u16) -> Result<BridgeStatus, String> {
        if let Some(existing) = self.status.lock().ok().and_then(|s| s.clone()) {
            if existing.running {
                return Ok(existing);
            }
        }
        let listener = TcpListener::bind(("0.0.0.0", port))
            .map_err(|e| format!("Failed to bind bridge on port {port}: {e}"))?;
        listener
            .set_nonblocking(true)
            .map_err(|e| format!("Failed to set nonblocking listener: {e}"))?;

        let flag = Arc::new(AtomicBool::new(true));
        let thread_flag = flag.clone();
        let token = generate_token();
        let thread_token = token.clone();
        let lan_ip = detect_lan_ip();
        let status = BridgeStatus {
            running: true,
            bind_url: format!("http://{lan_ip}:{port}"),
            lan_ip,
            port,
            token,
        };

        thread::spawn(move || {
            while thread_flag.load(Ordering::Relaxed) {
                match listener.accept() {
                    Ok((stream, _)) => {
                        let tok = thread_token.clone();
                        thread::spawn(move || handle_client(stream, &tok));
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(std::time::Duration::from_millis(80));
                    }
                    Err(_) => break,
                }
            }
        });

        self.running = Some(flag);
        if let Ok(mut guard) = self.status.lock() {
            *guard = Some(status.clone());
        }
        Ok(status)
    }

    pub fn stop(&mut self) -> BridgeStatus {
        if let Some(flag) = self.running.take() {
            flag.store(false, Ordering::Relaxed);
        }
        let empty = BridgeStatus {
            running: false,
            bind_url: String::new(),
            lan_ip: detect_lan_ip(),
            port: 0,
            token: String::new(),
        };
        if let Ok(mut guard) = self.status.lock() {
            *guard = Some(empty.clone());
        }
        empty
    }

    pub fn current(&self) -> BridgeStatus {
        self.status
            .lock()
            .ok()
            .and_then(|s| s.clone())
            .unwrap_or_else(|| BridgeStatus {
                running: false,
                bind_url: String::new(),
                lan_ip: detect_lan_ip(),
                port: 0,
                token: String::new(),
            })
    }
}

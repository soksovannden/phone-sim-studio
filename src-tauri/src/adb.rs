use crate::vm::{find_adb, find_scrcpy};
use base64::Engine;
use serde::Serialize;
use std::process::Command;
use url::Url;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbDeviceInfo {
    pub serial: String,
    pub state: String,
    pub model: String,
    pub transport: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AdbInternetResult {
    pub serial: String,
    pub ok: bool,
    pub output: String,
}

fn require_adb() -> Result<std::path::PathBuf, String> {
    find_adb().ok_or_else(|| "adb not found. Install Android platform-tools and add to PATH.".into())
}

fn parse_adb_devices_l(stdout: &str) -> Vec<AdbDeviceInfo> {
    stdout
        .lines()
        .skip(1)
        .filter_map(|line| {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return None;
            }
            let parts: Vec<&str> = trimmed.split_whitespace().collect();
            if parts.len() < 2 {
                return None;
            }
            let serial = parts[0].to_string();
            let state = parts[1].to_string();
            let model = parts
                .iter()
                .find_map(|p| p.strip_prefix("model:"))
                .unwrap_or("Android")
                .replace('_', " ");
            let transport = if serial.contains(':') {
                "TCP/VM".into()
            } else if serial.starts_with("emulator-") {
                "AVD".into()
            } else {
                "USB".into()
            };
            Some(AdbDeviceInfo {
                serial,
                state,
                model,
                transport,
            })
        })
        .collect()
}

pub fn list_adb_devices() -> Result<Vec<AdbDeviceInfo>, String> {
    let adb = require_adb()?;
    let out = Command::new(adb)
        .args(["devices", "-l"])
        .output()
        .map_err(|e| format!("Failed to run adb devices: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(parse_adb_devices_l(&String::from_utf8_lossy(&out.stdout)))
}

pub fn connect_adb(endpoint: &str) -> Result<String, String> {
    let clean = endpoint.trim();
    if clean.is_empty() || !clean.contains(':') {
        return Err("Endpoint must look like 127.0.0.1:5555 or 192.168.1.50:5555".into());
    }
    let adb = require_adb()?;
    let out = Command::new(adb)
        .args(["connect", clean])
        .output()
        .map_err(|e| format!("adb connect failed: {e}"))?;
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn open_url_in_android(serial: &str, raw_url: &str) -> Result<String, String> {
    let parsed = Url::parse(raw_url.trim()).map_err(|e| format!("Invalid URL: {e}"))?;
    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err("Only http:// and https:// URLs are allowed.".into());
    }
    let adb = require_adb()?;
    let out = Command::new(adb)
        .args([
            "-s",
            serial.trim(),
            "shell",
            "am",
            "start",
            "-a",
            "android.intent.action.VIEW",
            "-d",
            parsed.as_str(),
        ])
        .output()
        .map_err(|e| format!("Failed to open URL in Android: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(format!("Opened {} inside Android ({})", parsed.as_str(), serial))
}

pub fn test_internet_in_android(serial: &str) -> Result<AdbInternetResult, String> {
    let adb = require_adb()?;
    let out = Command::new(adb)
        .args(["-s", serial.trim(), "shell", "ping", "-c", "2", "-W", "2", "1.1.1.1"])
        .output()
        .map_err(|e| format!("Failed to run ping inside Android: {e}"))?;
    let stdout = String::from_utf8_lossy(&out.stdout).trim().to_string();
    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
    let combined = if stdout.is_empty() { stderr } else { stdout };
    Ok(AdbInternetResult {
        serial: serial.trim().to_string(),
        ok: out.status.success(),
        output: combined,
    })
}

pub fn set_android_http_proxy(serial: &str, proxy: &str) -> Result<String, String> {
    let adb = require_adb()?;
    let trimmed = proxy.trim();
    let value = if trimmed.is_empty() || trimmed == ":0" {
        ":0"
    } else {
        trimmed
    };
    let out = Command::new(adb)
        .args(["-s", serial.trim(), "shell", "settings", "put", "global", "http_proxy", value])
        .output()
        .map_err(|e| format!("Failed to set Android proxy: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    if value == ":0" {
        Ok(format!("Cleared HTTP proxy on {serial}."))
    } else {
        Ok(format!("Set HTTP proxy on {serial} -> {value}"))
    }
}

pub fn send_android_command(serial: &str, action: &str, payload: Option<&str>) -> Result<String, String> {
    let adb = require_adb()?;
    let s = serial.trim();
    let mut args = vec!["-s".to_string(), s.to_string()];

    match action {
        "home" => args.extend(["shell", "input", "keyevent", "KEYCODE_HOME"].into_iter().map(String::from)),
        "back" => args.extend(["shell", "input", "keyevent", "KEYCODE_BACK"].into_iter().map(String::from)),
        "switcher" => args.extend(["shell", "input", "keyevent", "KEYCODE_APP_SWITCH"].into_iter().map(String::from)),
        "wake" => args.extend(["shell", "input", "keyevent", "KEYCODE_WAKEUP"].into_iter().map(String::from)),
        "sleep" => args.extend(["shell", "input", "keyevent", "KEYCODE_SLEEP"].into_iter().map(String::from)),
        "power" => args.extend(["shell", "input", "keyevent", "KEYCODE_POWER"].into_iter().map(String::from)),
        "volUp" => args.extend(["shell", "input", "keyevent", "KEYCODE_VOLUME_UP"].into_iter().map(String::from)),
        "volDown" => args.extend(["shell", "input", "keyevent", "KEYCODE_VOLUME_DOWN"].into_iter().map(String::from)),
        "reboot" => args.push("reboot".into()),
        "tcpip5555" => args.extend(["tcpip".into(), "5555".into()]),
        "text" => {
            let safe = payload.unwrap_or("").replace(' ', "%s");
            args.extend(["shell".into(), "input".into(), "text".into(), safe]);
        }
        other => return Err(format!("Unsupported Android command: {other}")),
    }

    let out = Command::new(adb)
        .args(&args)
        .output()
        .map_err(|e| format!("ADB command failed: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(format!("Sent {action} to {s}"))
}

pub fn install_apk(serial: &str, apk_path: &str) -> Result<String, String> {
    if serial.trim().is_empty() || apk_path.trim().is_empty() {
        return Err("Serial and APK path are required.".into());
    }
    let adb = require_adb()?;
    let out = Command::new(adb)
        .args(["-s", serial.trim(), "install", "-r", apk_path.trim()])
        .output()
        .map_err(|e| format!("Failed to run adb install: {e}"))?;
    if !out.status.success() {
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

pub fn capture_screenshot_base64(serial: &str) -> Result<String, String> {
    let adb = require_adb()?;
    let out = Command::new(adb)
        .args(["-s", serial.trim(), "exec-out", "screencap", "-p"])
        .output()
        .map_err(|e| format!("screencap failed: {e}"))?;
    if !out.status.success() || out.stdout.is_empty() {
        return Err(format!(
            "Screenshot failed: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(&out.stdout);
    Ok(format!("data:image/png;base64,{b64}"))
}

pub fn launch_scrcpy(serial: &str, title: Option<&str>) -> Result<String, String> {
    let scrcpy = find_scrcpy().ok_or("scrcpy not found. Install scrcpy and add to PATH.")?;
    let mut cmd = Command::new(scrcpy);
    cmd.args(["-s", serial.trim(), "--max-fps", "60"]);
    if let Some(t) = title {
        if !t.trim().is_empty() {
            cmd.args(["--window-title", t.trim()]);
        }
    }
    cmd.spawn().map_err(|e| format!("Failed to launch scrcpy: {e}"))?;
    Ok(format!("Launched scrcpy for {serial}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_adb_devices_l_output() {
        let sample = "List of devices attached\nemulator-5554\tdevice product:sdk_gphone64 model:Pixel_8 device:emu64x transport_id:1\n127.0.0.1:16384\tdevice model:MuMu_12\n";
        let list = parse_adb_devices_l(sample);
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].model, "Pixel 8");
        assert_eq!(list[0].transport, "AVD");
        assert_eq!(list[1].transport, "TCP/VM");
    }
}

use serde::{Deserialize, Serialize};
use std::env;
use std::path::PathBuf;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineToolStatus {
    pub id: String,
    pub label: String,
    pub found: bool,
    pub path: Option<String>,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HostDiagnostics {
    pub os: String,
    pub virtualization_ok: bool,
    pub virtualization_note: String,
    pub tools: Vec<EngineToolStatus>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VmInstanceInfo {
    pub id: String,
    pub engine: String, // "avd" | "mumu" | "ldplayer"
    pub index: String,  // AVD name or numeric index
    pub name: String,
    pub running: bool,
    pub adb_serial: Option<String>,
    pub detail: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VmStartReq {
    pub engine: String,
    pub target: String,
    pub headless: Option<bool>,
    pub proxy_url: Option<String>,
    pub memory_mb: Option<u32>,
    pub cores: Option<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VmCloneReq {
    pub engine: String,
    pub source_index: String,
    pub new_name: String,
}

pub fn find_in_path(exe_names: &[&str]) -> Option<PathBuf> {
    let path_var = env::var_os("PATH")?;
    for dir in env::split_paths(&path_var) {
        for name in exe_names {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn find_first_existing(candidates: Vec<PathBuf>) -> Option<PathBuf> {
    candidates.into_iter().find(|p| p.is_file())
}

pub fn find_adb() -> Option<PathBuf> {
    if let Some(p) = find_in_path(&["adb.exe", "adb"]) {
        return Some(p);
    }
    let mut cands = Vec::new();
    for env_key in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Some(sdk) = env::var_os(env_key) {
            cands.push(PathBuf::from(sdk).join("platform-tools").join("adb.exe"));
        }
    }
    if let Some(local) = env::var_os("LOCALAPPDATA") {
        cands.push(
            PathBuf::from(local)
                .join("Android")
                .join("Sdk")
                .join("platform-tools")
                .join("adb.exe"),
        );
    }
    find_first_existing(cands)
}

pub fn find_emulator() -> Option<PathBuf> {
    if let Some(p) = find_in_path(&["emulator.exe", "emulator"]) {
        return Some(p);
    }
    let mut cands = Vec::new();
    for env_key in ["ANDROID_HOME", "ANDROID_SDK_ROOT"] {
        if let Some(sdk) = env::var_os(env_key) {
            cands.push(PathBuf::from(sdk).join("emulator").join("emulator.exe"));
        }
    }
    if let Some(local) = env::var_os("LOCALAPPDATA") {
        cands.push(
            PathBuf::from(local)
                .join("Android")
                .join("Sdk")
                .join("emulator")
                .join("emulator.exe"),
        );
    }
    find_first_existing(cands)
}

pub fn find_mumu_manager() -> Option<PathBuf> {
    if let Some(p) = find_in_path(&["MuMuManager.exe"]) {
        return Some(p);
    }
    let candidates = vec![
        PathBuf::from(r"C:\Program Files\Netease\MuMuPlayer-12.0\shell\MuMuManager.exe"),
        PathBuf::from(r"C:\Program Files\Netease\MuMu Player 12\shell\MuMuManager.exe"),
        PathBuf::from(r"D:\Program Files\Netease\MuMuPlayer-12.0\shell\MuMuManager.exe"),
        PathBuf::from(r"E:\Program Files\Netease\MuMuPlayer-12.0\shell\MuMuManager.exe"),
    ];
    find_first_existing(candidates)
}

pub fn find_ldconsole() -> Option<PathBuf> {
    if let Some(p) = find_in_path(&["ldconsole.exe", "dnconsole.exe"]) {
        return Some(p);
    }
    let candidates = vec![
        PathBuf::from(r"C:\LDPlayer\LDPlayer9\ldconsole.exe"),
        PathBuf::from(r"D:\LDPlayer\LDPlayer9\ldconsole.exe"),
        PathBuf::from(r"C:\XuanZhi\LDPlayer9\ldconsole.exe"),
        PathBuf::from(r"C:\LDPlayer\LDPlayer4.0\ldconsole.exe"),
    ];
    find_first_existing(candidates)
}

pub fn find_scrcpy() -> Option<PathBuf> {
    find_in_path(&["scrcpy.exe", "scrcpy"])
}

fn check_virtualization() -> (bool, String) {
    #[cfg(target_os = "windows")]
    {
        if let Ok(out) = Command::new("systeminfo").output() {
            let txt = String::from_utf8_lossy(&out.stdout).to_lowercase();
            if txt.contains("a hypervisor has been detected") {
                return (true, "Windows hypervisor active (Hyper-V/WHPX detected).".into());
            }
            if txt.contains("virtualization enabled in firmware: yes") {
                return (
                    true,
                    "CPU virtualization (VT-x/AMD-V) enabled in BIOS/UEFI.".into(),
                );
            }
            if txt.contains("virtualization enabled in firmware: no") {
                return (
                    false,
                    "Enable VT-x / AMD-V in BIOS and Windows Hypervisor Platform (WHPX).".into(),
                );
            }
        }
        return (
            true,
            "Could not query BIOS flag automatically; verify VT-x/AMD-V and WHPX if a VM fails to boot.".into(),
        );
    }
    #[cfg(not(target_os = "windows"))]
    {
        let kvm = std::path::Path::new("/dev/kvm").exists();
        if kvm {
            (true, "Linux KVM acceleration available (/dev/kvm).".into())
        } else {
            (false, "Run on a Windows PC with VT-x/AMD-V & WHPX (or Linux with /dev/kvm).".into())
        }
    }
}

pub fn run_diagnostics() -> HostDiagnostics {
    let (virt_ok, virt_note) = check_virtualization();
    let adb = find_adb();
    let emu = find_emulator();
    let mumu = find_mumu_manager();
    let ld = find_ldconsole();
    let scrcpy = find_scrcpy();

    let tool = |id: &str, label: &str, path: Option<PathBuf>, missing: &str| EngineToolStatus {
        id: id.into(),
        label: label.into(),
        found: path.is_some(),
        detail: if path.is_some() {
            "Ready".into()
        } else {
            missing.into()
        },
        path: path.map(|p| p.display().to_string()),
    };

    HostDiagnostics {
        os: env::consts::OS.into(),
        virtualization_ok: virt_ok,
        virtualization_note: virt_note,
        tools: vec![
            tool("adb", "ADB (Android Debug Bridge)", adb, "Install Android platform-tools & add to PATH."),
            tool("avd", "Android Emulator (AVD / QEMU)", emu, "Install Android Studio / SDK Emulator."),
            tool("mumu", "MuMu Player 12 (MuMuManager.exe)", mumu, "Install MuMu Player 12."),
            tool("ldplayer", "LDPlayer 9 (ldconsole.exe)", ld, "Install LDPlayer 9."),
            tool("scrcpy", "scrcpy (60fps H.264 Mirror)", scrcpy, "Optional: install scrcpy for 60fps mirroring."),
        ],
    }
}

fn parse_mumu_instances(json_text: &str) -> Vec<VmInstanceInfo> {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(json_text) else {
        return Vec::new();
    };
    let mut out = Vec::new();

    let push_entry = |entry: &serde_json::Value, out: &mut Vec<VmInstanceInfo>| {
        let idx = entry
            .get("index")
            .map(|v| v.to_string().trim_matches('"').to_string())
            .unwrap_or_default();
        if idx.is_empty() {
            return;
        }
        let name = entry
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("MuMu Instance")
            .to_string();
        let running = entry
            .get("is_process_started")
            .and_then(|v| v.as_bool())
            .unwrap_or(false)
            || entry
                .get("pid")
                .and_then(|v| v.as_i64())
                .map(|p| p > 0)
                .unwrap_or(false);
        let adb_port = entry.get("adb_port").and_then(|v| v.as_i64());
        let adb_serial = adb_port.filter(|p| *p > 0).map(|p| format!("127.0.0.1:{p}"));

        out.push(VmInstanceInfo {
            id: format!("mumu-{idx}"),
            engine: "mumu".into(),
            index: idx,
            name,
            running,
            adb_serial,
            detail: "MuMu Player 12".into(),
        });
    };

    if let Some(obj) = val.as_object() {
        if obj.contains_key("index") {
            push_entry(&val, &mut out);
        } else {
            for (_, v) in obj {
                push_entry(v, &mut out);
            }
        }
    } else if let Some(arr) = val.as_array() {
        for v in arr {
            push_entry(v, &mut out);
        }
    }

    out.sort_by(|a, b| a.index.cmp(&b.index));
    out
}

fn parse_ldplayer_instances(stdout: &str) -> Vec<VmInstanceInfo> {
    // ldconsole list2 format: index,title,topWnd,bindWnd,androidStarted,pid,vboxPid,width,height,dpi
    stdout
        .lines()
        .filter_map(|line| {
            let parts: Vec<&str> = line.trim().split(',').collect();
            if parts.len() < 5 {
                return None;
            }
            let idx = parts[0].trim();
            if idx.is_empty() || !idx.chars().all(|c| c.is_ascii_digit()) {
                return None;
            }
            let name = parts[1].trim().to_string();
            let running = parts[4].trim() == "1";
            let idx_num = idx.parse::<u16>().unwrap_or(0);
            let port = 5555u16.saturating_add(idx_num.saturating_mul(2));
            Some(VmInstanceInfo {
                id: format!("ldplayer-{idx}"),
                engine: "ldplayer".into(),
                index: idx.to_string(),
                name: if name.is_empty() {
                    format!("LDPlayer #{idx}")
                } else {
                    name
                },
                running,
                adb_serial: if running {
                    Some(format!("127.0.0.1:{port}"))
                } else {
                    None
                },
                detail: "LDPlayer 9".into(),
            })
        })
        .collect()
}

pub fn list_vm_instances() -> Vec<VmInstanceInfo> {
    let mut items = Vec::new();

    if let Some(emu) = find_emulator() {
        if let Ok(out) = Command::new(emu).arg("-list-avds").output() {
            let txt = String::from_utf8_lossy(&out.stdout);
            for line in txt.lines() {
                let name = line.trim();
                if name.is_empty() || name.starts_with("INFO") || name.starts_with("WARNING") {
                    continue;
                }
                items.push(VmInstanceInfo {
                    id: format!("avd-{name}"),
                    engine: "avd".into(),
                    index: name.to_string(),
                    name: name.to_string(),
                    running: false,
                    adb_serial: None,
                    detail: "Android SDK AVD (QEMU/WHPX)".into(),
                });
            }
        }
    }

    if let Some(mumu) = find_mumu_manager() {
        if let Ok(out) = Command::new(mumu).args(["info", "-v", "all"]).output() {
            let txt = String::from_utf8_lossy(&out.stdout);
            items.extend(parse_mumu_instances(&txt));
        }
    }

    if let Some(ld) = find_ldconsole() {
        if let Ok(out) = Command::new(ld).arg("list2").output() {
            let txt = String::from_utf8_lossy(&out.stdout);
            items.extend(parse_ldplayer_instances(&txt));
        }
    }

    items
}

pub fn start_vm_instance(req: VmStartReq) -> Result<String, String> {
    let target = req.target.trim();
    if target.is_empty() {
        return Err("VM target name/index is required.".into());
    }

    match req.engine.as_str() {
        "avd" => {
            let emu = find_emulator().ok_or("Android emulator.exe not found.")?;
            let mut cmd = Command::new(emu);
            cmd.args(["-avd", target, "-netdelay", "none", "-netspeed", "full"]);
            if req.headless.unwrap_or(false) {
                cmd.arg("-no-window");
            }
            if let Some(mem) = req.memory_mb {
                if mem >= 1024 {
                    cmd.args(["-memory", &mem.to_string()]);
                }
            }
            if let Some(cores) = req.cores {
                if cores >= 1 {
                    cmd.args(["-cores", &cores.to_string()]);
                }
            }
            if let Some(proxy) = req.proxy_url.as_deref() {
                let trimmed = proxy.trim();
                if !trimmed.is_empty() {
                    cmd.args(["-http-proxy", trimmed]);
                }
            }
            cmd.spawn().map_err(|e| format!("Failed to start AVD: {e}"))?;
            Ok(format!("Started Android AVD '{target}'."))
        }
        "mumu" => {
            let mumu = find_mumu_manager().ok_or("MuMuManager.exe not found.")?;
            let out = Command::new(mumu)
                .args(["control", "-v", target, "launch"])
                .output()
                .map_err(|e| format!("Failed to launch MuMu instance: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Launched MuMu instance #{target}."))
        }
        "ldplayer" => {
            let ld = find_ldconsole().ok_or("ldconsole.exe not found.")?;
            let out = Command::new(ld)
                .args(["launch", "--index", target])
                .output()
                .map_err(|e| format!("Failed to launch LDPlayer instance: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Launched LDPlayer instance #{target}."))
        }
        other => Err(format!("Unsupported VM engine: {other}")),
    }
}

pub fn stop_vm_instance(engine: &str, target: &str) -> Result<String, String> {
    let target = target.trim();
    if target.is_empty() {
        return Err("VM target is required.".into());
    }
    match engine {
        "mumu" => {
            let mumu = find_mumu_manager().ok_or("MuMuManager.exe not found.")?;
            let out = Command::new(mumu)
                .args(["control", "-v", target, "shutdown"])
                .output()
                .map_err(|e| format!("MuMu shutdown failed: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Stopped MuMu instance #{target}."))
        }
        "ldplayer" => {
            let ld = find_ldconsole().ok_or("ldconsole.exe not found.")?;
            let out = Command::new(ld)
                .args(["quit", "--index", target])
                .output()
                .map_err(|e| format!("LDPlayer quit failed: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Stopped LDPlayer instance #{target}."))
        }
        "avd" => {
            let adb = find_adb().ok_or("adb not found (needed to shut down AVD cleanly).")?;
            let out = Command::new(adb)
                .args(["-s", target, "emu", "kill"])
                .output()
                .map_err(|e| format!("AVD kill failed: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Stopped AVD '{target}'."))
        }
        other => Err(format!("Unsupported VM engine: {other}")),
    }
}

pub fn clone_vm_instance(req: VmCloneReq) -> Result<String, String> {
    match req.engine.as_str() {
        "mumu" => {
            let mumu = find_mumu_manager().ok_or("MuMuManager.exe not found.")?;
            let out = Command::new(mumu)
                .args(["clone", "-v", req.source_index.trim()])
                .output()
                .map_err(|e| format!("MuMu clone failed: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Cloned MuMu instance #{}.", req.source_index))
        }
        "ldplayer" => {
            let ld = find_ldconsole().ok_or("ldconsole.exe not found.")?;
            let mut args = vec!["copy".to_string(), "--from".into(), req.source_index.trim().into()];
            if !req.new_name.trim().is_empty() {
                args.push("--name".into());
                args.push(req.new_name.trim().into());
            }
            let out = Command::new(ld)
                .args(&args)
                .output()
                .map_err(|e| format!("LDPlayer copy failed: {e}"))?;
            if !out.status.success() {
                return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
            Ok(format!("Cloned LDPlayer instance #{} as '{}'.", req.source_index, req.new_name))
        }
        other => Err(format!("Cloning is supported for MuMu and LDPlayer (got '{other}').")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ldplayer_list2() {
        let sample = "0,LDPlayer,0,0,1,1234,5678,1080,1920,480\n1,WorkVM,0,0,0,-1,-1,720,1280,320\n";
        let list = parse_ldplayer_instances(sample);
        assert_eq!(list.len(), 2);
        assert!(list[0].running);
        assert_eq!(list[0].adb_serial.as_deref(), Some("127.0.0.1:5555"));
        assert!(!list[1].running);
        assert_eq!(list[1].name, "WorkVM");
    }

    #[test]
    fn parses_mumu_json_map() {
        let sample = r#"{"0":{"index":"0","name":"Main","is_process_started":true,"adb_port":16384}}"#;
        let list = parse_mumu_instances(sample);
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].name, "Main");
        assert!(list[0].running);
        assert_eq!(list[0].adb_serial.as_deref(), Some("127.0.0.1:16384"));
    }
}

# Phone Sim Studio

Real **Android VM & multi-device orchestrator** built with **React + TypeScript + Vite + Tailwind + Zustand + PWA + Tauri v2 (Rust)** for **Windows PCs** and **iPhone remote control**.

## Option C — Real Android VMs (MuMu / LDPlayer / AVD / QEMU)

Unlike web `<iframe>` previews, **real Android VMs** boot a real Android OS with its own virtual network card, real **Android Chrome**, real **APKs**, and real **VPN apps**:

- **Supported Windows Engines (`src-tauri/src/vm.rs`)**
  - **Android SDK Emulator (`emulator.exe`)** — AVD / QEMU with WHPX hardware acceleration, headless mode, `-memory`, `-cores`, `-http-proxy`
  - **MuMu Player 12 (`MuMuManager.exe`)** — list, launch, shutdown, clone, ADB port discovery
  - **LDPlayer 9 (`ldconsole.exe`)** — list2, launch, quit, copy/clone, ADB port discovery
  - **ADB (`adb.exe`) + `scrcpy`** — safe parameterized commands (no shell injection)
- **Real Internet Inside Android (`src-tauri/src/adb.rs`)**
  - Open **Google, Facebook, YouTube, or any URL** directly inside real Android Chrome (`am start -a android.intent.action.VIEW`)
  - Live `ping -c 2 1.1.1.1` connectivity test from inside Android OS
  - Per-VM HTTP proxy (`settings put global http_proxy <host:port>`)
  - Batch `.apk` sideloading (`adb -s <serial> install -r <apk>`)
  - Live PNG screenshot capture (`exec-out screencap -p`) & 60fps `scrcpy` launcher
- **iPhone Remote Control Bridge (`src-tauri/src/bridge.rs`)**
  - Token-authenticated LAN HTTP bridge (`X-Bridge-Token`) on port `17890`
  - Connect your iPhone PWA (`https://soksovannden.github.io/phone-sim-studio/`) → **VM Lab** → paste your Windows PC bridge URL + token to start/stop VMs, open websites inside Android Chrome, ping 1.1.1.1, and view live Android screenshots from your iPhone!

## Quick Start

### Windows Desktop App (`.exe` / `.msi`)
1. Download the installer from **GitHub Actions → Build Windows Installer (Tauri v2)** (or run `npx -y @tauri-apps/cli@2 build` on Windows).
2. Install at least one engine on Windows: **MuMu Player 12**, **LDPlayer 9**, or **Android Studio Emulator (AVD)** + **Android `platform-tools` (`adb`)** (and optional **`scrcpy`**).
3. Open **VM Lab → Rescan** to detect your virtualization status and engines.

### iPhone PWA (Remote Viewer)
1. Open **https://soksovannden.github.io/phone-sim-studio/** in Safari → **Share → Add to Home Screen**.
2. On Windows, open **VM Lab → Start Bridge (Port 17890)** and enter the printed URL + token in your iPhone's **VM Lab** tab.

## Project Structure
- `src-tauri/src/vm.rs` — AVD, MuMu Player 12, LDPlayer 9, and WHPX diagnostics
- `src-tauri/src/adb.rs` — Safe parameterized ADB, real Android Chrome URL launch, ping test, proxy, APK install, screenshots, `scrcpy`
- `src-tauri/src/bridge.rs` — Token-authenticated LAN bridge for iPhone remote control
- `src/workspace/VmLabTab.tsx` — Unified VM Lab dashboard (Windows native + iPhone remote)
- `src/bridge/native.ts` — Dual Tauri IPC + Remote HTTP client + WireGuard `.conf` generator

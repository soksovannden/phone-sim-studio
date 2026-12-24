# Phone Sim Studio

Cross-platform phone simulator & multi-device controller built with **React + TypeScript + Vite + Tailwind + Zustand + PWA + Tauri v2 (Rust)** for **Windows desktops** and **iOS iPhones**.

## Why Real Internet Access Works Here

- **Windows Desktop (`Tauri v2` + `WebView2`)**: Each virtual device opens a **real Chromium WebView2 window** with its own isolated cookie/session directory, mobile User-Agent, and optional HTTP/SOCKS5 proxy URL—bypassing `iframe` / CSP restrictions completely.
- **iPhone / Web PWA**: When hosted on a real HTTPS URL (outside chat preview sandboxes), the app runs directly in Safari / standalone Home Screen mode with full network access and one-tap Safari launch for sites that disallow iframe embedding.
- **VPN & Proxy**: Export a real **WireGuard `.conf`** profile straight to the official **WireGuard** app on iPhone or Windows, OR point Windows WebView2 instances at your local HTTP/SOCKS5 proxy (e.g., `http://127.0.0.1:7890`).
- **Physical Android ADB**: On Windows with Android `platform-tools` (`adb`) in `PATH`, scan connected USB devices and sideload `.apk` files via `adb -s <serial> install -r <path>`.

## Quick Start

### 1. Web / iPhone PWA Dev
```bash
npm install
npm run dev
```
Deploy the `dist/` build to any HTTPS host (Google Cloud, Cloudflare Pages, Vercel, or GitHub Pages), then on iPhone open in Safari → **Share → Add to Home Screen**.

### 2. Windows Native Desktop App (`.exe` / `.msi`)
Prerequisites on Windows: Node.js 22+, Rust toolchain, Visual Studio C++ Build Tools, WebView2 Runtime (preinstalled on Windows 11).
```bash
npm install
npx tauri dev       # live desktop dev with unrestricted per-device WebView2 browsers
npx tauri build     # builds NSIS .exe & .msi installers
```
Or push to GitHub to run `.github/workflows/build-windows.yml` automatically on `windows-latest`.

## Architecture
- `src/core/` — Zustand state store, domain types, snapshots, macros
- `src/profiles/` — Device specs (iPhone 16 Pro / Pro Max / SE, Android Lab), app & VPN catalogs
- `src/bridge/native.ts` — Tauri v2 IPC + Web/iPhone fallback + WireGuard `.conf` generator
- `src/i18n/strings.ts` — Bilingual English & Khmer (`km`) strings
- `src-tauri/` — Native Rust backend (`open_device_browser`, `check_internet`, `scan_adb_devices`, `install_apk_adb`)

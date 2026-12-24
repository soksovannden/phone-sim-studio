export interface NativeBrowserPayload {
  deviceId: string;
  alias: string;
  url: string;
  width: number;
  height: number;
  userAgent: string;
  proxyUrl?: string;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauri(): TauriInternals | null {
  const win = window as unknown as { __TAURI_INTERNALS__?: TauriInternals };
  return win.__TAURI_INTERNALS__ ?? null;
}

export function isTauriWindowsHost(): boolean {
  return getTauri() !== null;
}

/**
 * Opens a REAL Chromium WebView2 window on Windows (no iframe CSP / X-Frame-Options limits),
 * with isolated profile storage per device, mobile User-Agent, and optional proxy URL.
 * Falls back to opening a new browser tab on iPhone/Web.
 */
export async function openDeviceInternetWindow(payload: NativeBrowserPayload): Promise<string> {
  const tauri = getTauri();
  if (tauri) {
    return tauri.invoke<string>('open_device_browser', { req: payload });
  }
  window.open(payload.url, '_blank', 'noopener,noreferrer');
  return 'opened-external-tab';
}

export async function checkRealInternet(targetUrl = 'https://www.google.com/generate_204'): Promise<{ ok: boolean; latencyMs: number; note: string }> {
  const tauri = getTauri();
  if (tauri) {
    return tauri.invoke('check_internet', { url: targetUrl });
  }
  const start = performance.now();
  try {
    await fetch(targetUrl, { mode: 'no-cors', cache: 'no-store' });
    return { ok: true, latencyMs: Math.round(performance.now() - start), note: 'Direct browser fetch reachable' };
  } catch {
    return { ok: false, latencyMs: 0, note: 'Blocked by offline mode or sandbox CSP' };
  }
}

export async function scanAdbDevices(): Promise<string[]> {
  const tauri = getTauri();
  if (!tauri) return [];
  return tauri.invoke<string[]>('scan_adb_devices');
}

export async function installApkAdb(serial: string, apkPath: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) {
    throw new Error('ADB sideloading requires the Windows Tauri desktop app.');
  }
  return tauri.invoke<string>('install_apk_adb', { serial, apkPath });
}

export function buildWireGuardConf(params: {
  serverName: string;
  endpoint: string;
  privateKeyPlaceholder?: string;
  serverPublicKeyPlaceholder?: string;
  dns?: string;
  address?: string;
}): string {
  return [
    `# Phone Sim Studio — WireGuard Profile (${params.serverName})`,
    '# Replace the placeholder keys with your real VPN provider keys before connecting.',
    '[Interface]',
    `PrivateKey = ${params.privateKeyPlaceholder || 'REPLACE_WITH_YOUR_PRIVATE_KEY'}`,
    `Address = ${params.address || '10.66.66.2/32'}`,
    `DNS = ${params.dns || '1.1.1.1, 8.8.8.8'}`,
    '',
    '[Peer]',
    `PublicKey = ${params.serverPublicKeyPlaceholder || 'REPLACE_WITH_SERVER_PUBLIC_KEY'}`,
    `Endpoint = ${params.endpoint}`,
    'AllowedIPs = 0.0.0.0/0, ::/0',
    'PersistentKeepalive = 25',
    '',
  ].join('\n');
}

export function downloadTextFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface NativeBrowserPayload {
  deviceId: string;
  alias: string;
  url: string;
  width: number;
  height: number;
  userAgent: string;
  proxyUrl?: string;
}

export interface EngineToolStatus {
  id: string;
  label: string;
  found: boolean;
  path: string | null;
  detail: string;
}

export interface HostDiagnostics {
  os: string;
  virtualizationOk: boolean;
  virtualizationNote: string;
  tools: EngineToolStatus[];
}

export interface VmInstanceInfo {
  id: string;
  engine: 'avd' | 'mumu' | 'ldplayer' | string;
  index: string;
  name: string;
  running: boolean;
  adbSerial: string | null;
  detail: string;
}

export interface AdbDeviceInfo {
  serial: string;
  state: string;
  model: string;
  transport: string;
}

export interface AdbInternetResult {
  serial: string;
  ok: boolean;
  output: string;
}

export interface BridgeStatus {
  running: boolean;
  bindUrl: string;
  lanIp: string;
  port: number;
  token: string;
}

export interface RemoteBridgeConfig {
  baseUrl: string;
  token: string;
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

async function remoteFetch<T>(
  cfg: RemoteBridgeConfig,
  path: string,
  method: 'GET' | 'POST' = 'GET',
  body?: unknown
): Promise<T> {
  const base = cfg.baseUrl.trim().replace(/\/+$/, '');
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Bridge-Token': cfg.token.trim(),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data as T;
}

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

export async function fetchHostDiagnostics(remote?: RemoteBridgeConfig): Promise<HostDiagnostics> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<HostDiagnostics>('get_host_diagnostics');
  if (remote?.baseUrl && remote?.token) return remoteFetch<HostDiagnostics>(remote, '/api/status');
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function fetchVmInstances(remote?: RemoteBridgeConfig): Promise<VmInstanceInfo[]> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<VmInstanceInfo[]>('list_vms');
  if (remote?.baseUrl && remote?.token) return remoteFetch<VmInstanceInfo[]>(remote, '/api/vms');
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function startVm(
  req: { engine: string; target: string; headless?: boolean; proxyUrl?: string; memoryMb?: number; cores?: number },
  remote?: RemoteBridgeConfig
): Promise<string> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<string>('start_vm', { req });
  if (remote?.baseUrl && remote?.token) {
    const out = await remoteFetch<{ message: string }>(remote, '/api/vm/start', 'POST', req);
    return out.message;
  }
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function stopVm(engine: string, target: string, remote?: RemoteBridgeConfig): Promise<string> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<string>('stop_vm', { engine, target });
  if (remote?.baseUrl && remote?.token) {
    const out = await remoteFetch<{ message: string }>(remote, '/api/vm/stop', 'POST', { engine, target });
    return out.message;
  }
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function cloneVm(engine: string, sourceIndex: string, newName: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) throw new Error('Cloning VMs requires the Windows Tauri desktop app.');
  return tauri.invoke<string>('clone_vm', { req: { engine, sourceIndex, newName } });
}

export async function scanAdbDevices(): Promise<string[]> {
  const tauri = getTauri();
  if (!tauri) return [];
  return tauri.invoke<string[]>('scan_adb_devices');
}

export async function fetchAdbDevicesDetailed(remote?: RemoteBridgeConfig): Promise<AdbDeviceInfo[]> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<AdbDeviceInfo[]>('list_adb_devices_detailed');
  if (remote?.baseUrl && remote?.token) return remoteFetch<AdbDeviceInfo[]>(remote, '/api/devices');
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function connectAdbEndpoint(endpoint: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) throw new Error('ADB connect requires the Windows Tauri app.');
  return tauri.invoke<string>('adb_connect', { endpoint });
}

export async function openUrlInAndroidVm(serial: string, url: string, remote?: RemoteBridgeConfig): Promise<string> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<string>('adb_open_url', { serial, url });
  if (remote?.baseUrl && remote?.token) {
    const out = await remoteFetch<{ message: string }>(remote, '/api/adb/open-url', 'POST', { serial, url });
    return out.message;
  }
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function testInternetInAndroidVm(serial: string, remote?: RemoteBridgeConfig): Promise<AdbInternetResult> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<AdbInternetResult>('adb_test_internet', { serial });
  if (remote?.baseUrl && remote?.token) {
    return remoteFetch<AdbInternetResult>(remote, '/api/adb/test-internet', 'POST', { serial });
  }
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function setAndroidVmProxy(serial: string, proxy: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) throw new Error('Proxy setting requires the Windows Tauri app.');
  return tauri.invoke<string>('adb_set_proxy', { serial, proxy });
}

export async function sendAndroidVmCommand(
  serial: string,
  action: string,
  payload?: string,
  remote?: RemoteBridgeConfig
): Promise<string> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<string>('adb_send_command', { serial, action, payload: payload ?? null });
  if (remote?.baseUrl && remote?.token) {
    const out = await remoteFetch<{ message: string }>(remote, '/api/adb/command', 'POST', {
      serial,
      action,
      payload,
    });
    return out.message;
  }
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function captureAndroidScreenshot(serial: string, remote?: RemoteBridgeConfig): Promise<string> {
  const tauri = getTauri();
  if (tauri) return tauri.invoke<string>('adb_screenshot', { serial });
  if (remote?.baseUrl && remote?.token) {
    const out = await remoteFetch<{ image: string }>(remote, '/api/adb/screenshot', 'POST', { serial });
    return out.image;
  }
  throw new Error('Requires Windows Tauri app or connected Remote Bridge URL.');
}

export async function launchScrcpyMirror(serial: string, title?: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) throw new Error('scrcpy mirroring requires the Windows Tauri app.');
  return tauri.invoke<string>('adb_launch_scrcpy', { serial, title: title ?? null });
}

export async function installApkAdb(serial: string, apkPath: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) throw new Error('ADB sideloading requires the Windows Tauri desktop app.');
  return tauri.invoke<string>('install_apk_adb', { serial, apkPath });
}

export async function startRemoteBridge(port = 17890): Promise<BridgeStatus> {
  const tauri = getTauri();
  if (!tauri) throw new Error('Remote Bridge runs inside the Windows Tauri desktop app.');
  return tauri.invoke<BridgeStatus>('start_remote_bridge', { port });
}

export async function stopRemoteBridge(): Promise<BridgeStatus> {
  const tauri = getTauri();
  if (!tauri) throw new Error('Remote Bridge runs inside the Windows Tauri desktop app.');
  return tauri.invoke<BridgeStatus>('stop_remote_bridge');
}

export async function getRemoteBridgeStatus(): Promise<BridgeStatus | null> {
  const tauri = getTauri();
  if (!tauri) return null;
  return tauri.invoke<BridgeStatus>('get_remote_bridge_status');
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

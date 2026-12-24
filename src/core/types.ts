export type Lang = 'en' | 'km';
export type ThemeMode = 'gold' | 'graphite';
export type TabId = 'grid' | 'vm' | 'web' | 'apps' | 'vpn' | 'control' | 'macro' | 'display';
export type VpnProtocol = 'WireGuard' | 'OpenVPN' | 'SOCKS5' | 'HTTP Proxy';
export type VpnStatus = 'disconnected' | 'connecting' | 'connected';

export interface DeviceProfileSpec {
  id: string;
  name: string;
  os: 'ios' | 'android';
  island: 'dynamic' | 'classic' | 'punch';
  width: number;
  height: number;
  dpr: number;
  userAgent: string;
}

export interface AppPackage {
  id: string;
  name: string;
  short: string;
  icon: string;
  color: string;
  version: string;
  sizeMb: number;
  fileName: string;
  type: 'builtin' | 'apk' | 'ipa' | 'web';
  launchUrl?: string;
}

export interface VpnServer {
  id: string;
  flag: string;
  country: string;
  city: string;
  endpoint: string;
  pingMs: number;
  ipPrefix: string;
}

export interface DeviceVpnState {
  status: VpnStatus;
  serverId: string;
  protocol: VpnProtocol;
  tunnelIp: string;
  proxyUrl: string;
}

export interface DeviceInstance {
  id: string;
  alias: string;
  name: string;
  os: 'ios' | 'android';
  island: 'dynamic' | 'classic' | 'punch';
  spec: string;
  userAgent: string;
  conn: string;
  wallIndex: number;
  selected: boolean;
  landscape: boolean;
  locked: boolean;
  screenOff: boolean;
  volume: number;
  battery: number;
  charging: boolean;
  network: '5G' | '4G' | 'Wi-Fi' | 'Offline';
  gpsLabel: string;
  activeApp: string | null;
  installedApps: string[];
  browserUrl: string;
  vpn: DeviceVpnState;
}

export interface MacroStep {
  id: string;
  ts: string;
  action: string;
  detail: string;
}

export interface LogEntry {
  ts: string;
  msg: string;
}

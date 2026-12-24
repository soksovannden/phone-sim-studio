import { create } from 'zustand';
import {
  AppPackage,
  DeviceInstance,
  Lang,
  LogEntry,
  MacroStep,
  TabId,
  ThemeMode,
  VpnProtocol,
  VpnServer,
} from './types';
import { DEVICE_PROFILES } from '../profiles/devices';
import { DEFAULT_PACKAGES, DEFAULT_VPN_SERVERS } from '../profiles/catalog';

const STORAGE_KEY = 'phone_sim_studio_react_v1';

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function normalizeUrl(raw: string): string {
  const val = raw.trim();
  if (!val) return 'https://en.m.wikipedia.org';
  if (/^https?:\/\//i.test(val)) return val;
  if (val.includes('.') && !val.includes(' ')) return `https://${val}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(val)}`;
}

function createInitialDevices(): DeviceInstance[] {
  return DEVICE_PROFILES.map((p, idx) => ({
    id: `dev-0${idx + 1}`,
    alias: `0${idx + 1}`,
    name: p.name,
    os: p.os,
    island: p.island,
    spec: `${p.width}×${p.height} @${p.dpr}x`,
    userAgent: p.userAgent,
    conn: p.os === 'android' ? 'USB/ADB' : 'Sim/PWA',
    wallIndex: idx % 4,
    selected: idx !== 2,
    landscape: false,
    locked: false,
    screenOff: false,
    volume: 65,
    battery: 92 - idx * 10,
    charging: idx % 2 === 0,
    network: idx === 1 ? 'Wi-Fi' : '5G',
    gpsLabel: 'Phnom Penh, KH',
    activeApp: null,
    installedApps: idx === 1
      ? ['browser', 'settings', 'notes', 'muse-ai', 'wiki-web']
      : ['browser', 'settings', 'notes', 'wiki-web'],
    browserUrl: 'https://en.m.wikipedia.org',
    vpn: {
      status: 'disconnected',
      serverId: 'sg-01',
      protocol: 'WireGuard',
      tunnelIp: '',
      proxyUrl: '',
    },
  }));
}

interface StudioState {
  tab: TabId;
  lang: Lang;
  theme: ThemeMode;
  syncEnabled: boolean;
  columns: number;
  focusedDeviceId: string | null;
  devices: DeviceInstance[];
  packages: AppPackage[];
  vpnServers: VpnServer[];
  selectedVpnServerId: string;
  selectedVpnProtocol: VpnProtocol;
  customProxyUrl: string;
  browserInput: string;
  browserUrl: string;
  isRecording: boolean;
  macroSteps: MacroStep[];
  logs: LogEntry[];

  setTab: (tab: TabId) => void;
  toggleLang: () => void;
  setTheme: (theme: ThemeMode) => void;
  toggleSync: () => void;
  setColumns: (cols: number) => void;
  setFocusedDevice: (id: string | null) => void;
  toggleSelectDevice: (id: string) => void;
  selectAll: (val: boolean) => void;
  cloneDevice: () => void;
  addLog: (msg: string) => void;
  runCommand: (cmd: string, originId?: string, payload?: string) => void;
  setBrowserInput: (val: string) => void;
  navigateBrowser: (rawUrl: string) => void;
  installPackage: (pkg: AppPackage) => void;
  installPackageById: (pkgId: string) => void;
  uninstallApp: (appId: string) => void;
  setVpnServer: (id: string) => void;
  setVpnProtocol: (proto: VpnProtocol) => void;
  setCustomProxyUrl: (url: string) => void;
  addCustomVpnServer: (name: string, endpoint: string) => void;
  connectVpnSelected: () => void;
  disconnectVpnSelected: () => void;
  toggleVpnOne: (deviceId: string) => void;
  toggleRecording: () => void;
  clearMacro: () => void;
  saveSnapshot: () => void;
  restoreSnapshot: () => void;
}

export const useStudioStore = create<StudioState>((set, get) => ({
  tab: 'grid',
  lang: 'en',
  theme: 'gold',
  syncEnabled: true,
  columns: 2,
  focusedDeviceId: null,
  devices: createInitialDevices(),
  packages: DEFAULT_PACKAGES,
  vpnServers: DEFAULT_VPN_SERVERS,
  selectedVpnServerId: 'sg-01',
  selectedVpnProtocol: 'WireGuard',
  customProxyUrl: '',
  browserInput: 'https://en.m.wikipedia.org',
  browserUrl: 'https://en.m.wikipedia.org',
  isRecording: false,
  macroSteps: [],
  logs: [
    { ts: nowTime(), msg: 'Phone Sim Studio initialized (Windows Tauri v2 + iPhone PWA).' },
  ],

  setTab: (tab) => set({ tab }),
  toggleLang: () => set((s) => ({ lang: s.lang === 'en' ? 'km' : 'en' })),
  setTheme: (theme) => set({ theme }),
  toggleSync: () =>
    set((s) => ({
      syncEnabled: !s.syncEnabled,
      logs: [{ ts: nowTime(), msg: `Sync ${!s.syncEnabled ? 'ON' : 'OFF'}` }, ...s.logs].slice(0, 40),
    })),
  setColumns: (columns) => set({ columns }),
  setFocusedDevice: (focusedDeviceId) => set({ focusedDeviceId }),
  toggleSelectDevice: (id) =>
    set((s) => ({
      devices: s.devices.map((d) => (d.id === id ? { ...d, selected: !d.selected } : d)),
    })),
  selectAll: (val) =>
    set((s) => ({
      devices: s.devices.map((d) => ({ ...d, selected: val })),
    })),
  cloneDevice: () =>
    set((s) => {
      if (s.devices.length >= 8) {
        return { logs: [{ ts: nowTime(), msg: 'Max 8 virtual instances in default grid.' }, ...s.logs].slice(0, 40) };
      }
      const n = String(s.devices.length + 1).padStart(2, '0');
      const base = s.devices[s.devices.length - 1];
      const next: DeviceInstance = {
        ...base,
        id: `dev-${Date.now()}`,
        alias: n,
        selected: true,
        wallIndex: s.devices.length % 4,
        activeApp: null,
        vpn: { ...base.vpn, status: 'disconnected', tunnelIp: '' },
      };
      return {
        devices: [...s.devices, next],
        logs: [{ ts: nowTime(), msg: `Cloned instance #${n}` }, ...s.logs].slice(0, 40),
      };
    }),
  addLog: (msg) => set((s) => ({ logs: [{ ts: nowTime(), msg }, ...s.logs].slice(0, 40) })),

  runCommand: (cmd, originId, payload) => {
    const state = get();
    const targets = state.syncEnabled
      ? state.devices.filter((d) => d.selected)
      : state.devices.filter((d) => d.id === originId);
    const targetIds = new Set((targets.length ? targets : state.devices.slice(0, 1)).map((d) => d.id));

    const updated = state.devices.map((d) => {
      if (!targetIds.has(d.id)) return d;
      switch (cmd) {
        case 'home': return { ...d, screenOff: false, activeApp: null };
        case 'back': return { ...d, activeApp: null };
        case 'wake': return { ...d, screenOff: false, locked: false };
        case 'sleep': return { ...d, locked: true };
        case 'power': return { ...d, screenOff: !d.screenOff };
        case 'rotate': return { ...d, landscape: !d.landscape };
        case 'volUp': return { ...d, volume: Math.min(100, d.volume + 10) };
        case 'volDown': return { ...d, volume: Math.max(0, d.volume - 10) };
        case 'openApp': {
          const pkg = state.packages.find((p) => p.id === payload);
          if (pkg?.type === 'web' && pkg.launchUrl) {
            return { ...d, screenOff: false, locked: false, activeApp: 'browser', browserUrl: pkg.launchUrl };
          }
          return { ...d, screenOff: false, locked: false, activeApp: payload ?? null };
        }
        case 'openUrl': {
          const url = normalizeUrl(payload || state.browserUrl);
          return { ...d, screenOff: false, locked: false, activeApp: 'browser', browserUrl: url };
        }
        default:
          return d;
      }
    });

    const step: MacroStep | null = state.isRecording
      ? { id: `${Date.now()}`, ts: nowTime(), action: cmd, detail: payload ?? '' }
      : null;

    set({
      devices: updated,
      macroSteps: step ? [...state.macroSteps, step] : state.macroSteps,
      logs: [{ ts: nowTime(), msg: `${cmd}${payload ? `(${payload})` : ''} → ${targetIds.size} device(s)` }, ...state.logs].slice(0, 40),
    });
  },

  setBrowserInput: (browserInput) => set({ browserInput }),
  navigateBrowser: (rawUrl) => {
    const url = normalizeUrl(rawUrl);
    set({ browserInput: url, browserUrl: url });
    get().runCommand('openUrl', undefined, url);
  },

  installPackage: (pkg) =>
    set((s) => {
      const selected = s.devices.filter((d) => d.selected);
      if (!selected.length) {
        return { logs: [{ ts: nowTime(), msg: 'Select at least one device first.' }, ...s.logs].slice(0, 40) };
      }
      const ids = new Set(selected.map((d) => d.id));
      return {
        packages: s.packages.some((p) => p.id === pkg.id) ? s.packages : [...s.packages, pkg],
        devices: s.devices.map((d) =>
          ids.has(d.id) && !d.installedApps.includes(pkg.id)
            ? { ...d, installedApps: [...d.installedApps, pkg.id] }
            : d
        ),
        logs: [{ ts: nowTime(), msg: `Installed "${pkg.name}" to ${ids.size} device(s).` }, ...s.logs].slice(0, 40),
      };
    }),

  installPackageById: (pkgId) => {
    const pkg = get().packages.find((p) => p.id === pkgId);
    if (pkg) get().installPackage(pkg);
  },

  uninstallApp: (appId) => {
    if (appId === 'browser' || appId === 'settings') return;
    set((s) => {
      const ids = new Set(s.devices.filter((d) => d.selected).map((d) => d.id));
      return {
        devices: s.devices.map((d) =>
          ids.has(d.id)
            ? {
                ...d,
                installedApps: d.installedApps.filter((x) => x !== appId),
                activeApp: d.activeApp === appId ? null : d.activeApp,
              }
            : d
        ),
        logs: [{ ts: nowTime(), msg: `Uninstalled "${appId}" from ${ids.size} device(s).` }, ...s.logs].slice(0, 40),
      };
    });
  },

  setVpnServer: (selectedVpnServerId) => set({ selectedVpnServerId }),
  setVpnProtocol: (selectedVpnProtocol) => set({ selectedVpnProtocol }),
  setCustomProxyUrl: (customProxyUrl) => set({ customProxyUrl }),

  addCustomVpnServer: (name, endpoint) =>
    set((s) => {
      const id = `custom-${Date.now()}`;
      const server: VpnServer = {
        id,
        flag: '🛡️',
        country: 'Custom',
        city: name,
        endpoint,
        pingMs: 42,
        ipPrefix: '10.8.0',
      };
      return {
        vpnServers: [...s.vpnServers, server],
        selectedVpnServerId: id,
        logs: [{ ts: nowTime(), msg: `Added VPN server "${name}" (${endpoint}).` }, ...s.logs].slice(0, 40),
      };
    }),

  connectVpnSelected: () => {
    const s = get();
    const server = s.vpnServers.find((x) => x.id === s.selectedVpnServerId) ?? s.vpnServers[0];
    const ids = new Set(s.devices.filter((d) => d.selected).map((d) => d.id));
    if (!ids.size) return;
    set({
      devices: s.devices.map((d, idx) =>
        ids.has(d.id)
          ? {
              ...d,
              vpn: {
                status: 'connected',
                serverId: server.id,
                protocol: s.selectedVpnProtocol,
                tunnelIp: `${server.ipPrefix}.${20 + idx * 13}`,
                proxyUrl: s.customProxyUrl.trim(),
              },
            }
          : d
      ),
      logs: [{ ts: nowTime(), msg: `VPN connected (${server.city} · ${s.selectedVpnProtocol}) on ${ids.size} device(s).` }, ...s.logs].slice(0, 40),
    });
  },

  disconnectVpnSelected: () =>
    set((s) => {
      const ids = new Set(s.devices.filter((d) => d.selected).map((d) => d.id));
      return {
        devices: s.devices.map((d) =>
          ids.has(d.id) ? { ...d, vpn: { ...d.vpn, status: 'disconnected', tunnelIp: '', proxyUrl: '' } } : d
        ),
        logs: [{ ts: nowTime(), msg: `VPN disconnected on ${ids.size} device(s).` }, ...s.logs].slice(0, 40),
      };
    }),

  toggleVpnOne: (deviceId) => {
    const s = get();
    const server = s.vpnServers.find((x) => x.id === s.selectedVpnServerId) ?? s.vpnServers[0];
    set({
      devices: s.devices.map((d, idx) => {
        if (d.id !== deviceId) return d;
        if (d.vpn.status === 'connected') {
          return { ...d, vpn: { ...d.vpn, status: 'disconnected', tunnelIp: '', proxyUrl: '' } };
        }
        return {
          ...d,
          vpn: {
            status: 'connected',
            serverId: server.id,
            protocol: s.selectedVpnProtocol,
            tunnelIp: `${server.ipPrefix}.${30 + idx * 11}`,
            proxyUrl: s.customProxyUrl.trim(),
          },
        };
      }),
    });
  },

  toggleRecording: () => set((s) => ({ isRecording: !s.isRecording })),
  clearMacro: () => set({ macroSteps: [] }),

  saveSnapshot: () => {
    const s = get();
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          devices: s.devices,
          packages: s.packages,
          vpnServers: s.vpnServers,
          macroSteps: s.macroSteps,
          theme: s.theme,
          lang: s.lang,
        })
      );
      s.addLog('Snapshot saved to localStorage.');
    } catch {
      s.addLog('Snapshot save failed.');
    }
  },

  restoreSnapshot: () => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        get().addLog('No snapshot saved yet.');
        return;
      }
      const data = JSON.parse(raw);
      set((s) => ({
        devices: data.devices ?? s.devices,
        packages: data.packages ?? s.packages,
        vpnServers: data.vpnServers ?? s.vpnServers,
        macroSteps: data.macroSteps ?? s.macroSteps,
        theme: data.theme ?? s.theme,
        lang: data.lang ?? s.lang,
      }));
      get().addLog('Snapshot restored.');
    } catch {
      get().addLog('Snapshot invalid.');
    }
  },
}));

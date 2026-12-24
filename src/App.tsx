import { useState } from 'react';
import {
  Globe,
  Layers,
  Package,
  Shield,
  Sliders,
  Gamepad2,
  Circle,
  ExternalLink,
  Copy,
  RefreshCw,
  Download,
  Upload,
  Plus,
  Trash2,
  Cpu,
} from 'lucide-react';
import VmLabTab from './workspace/VmLabTab';
import { useStudioStore } from './core/store';
import { TabId, VpnProtocol } from './core/types';
import { STRINGS } from './i18n/strings';
import {
  buildWireGuardConf,
  checkRealInternet,
  downloadTextFile,
  isTauriWindowsHost,
  openDeviceInternetWindow,
  scanAdbDevices,
} from './bridge/native';

const WALLPAPERS = [
  'linear-gradient(155deg,#09202e 0%,#154d5f 50%,#071018 100%)',
  'linear-gradient(155deg,#0b111c 0%,#1b2845 55%,#2b210e 100%)',
  'linear-gradient(155deg,#1b1129 0%,#3d2152 50%,#110c19 100%)',
  'linear-gradient(155deg,#0e1e1c 0%,#1c3f36 52%,#0c1215 100%)',
];

export default function App() {
  const s = useStudioStore();
  const tr = STRINGS[s.lang];
  const isWindowsHost = isTauriWindowsHost();

  const [netStatus, setNetStatus] = useState<string>('Not tested');
  const [webAppName, setWebAppName] = useState('');
  const [webAppUrl, setWebAppUrl] = useState('https://');
  const [vpnCustomName, setVpnCustomName] = useState('');
  const [vpnCustomHost, setVpnCustomHost] = useState('');
  const [adbList, setAdbList] = useState<string[]>([]);

  const selectedDevices = s.devices.filter((d) => d.selected);
  const activeVpnCount = s.devices.filter((d) => d.vpn.status === 'connected').length;

  const tabs: Array<{ id: TabId; label: string; icon: JSX.Element }> = [
    { id: 'grid', label: tr.tabGrid, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'vm', label: tr.tabVm, icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'web', label: tr.tabWeb, icon: <Globe className="w-3.5 h-3.5" /> },
    { id: 'apps', label: tr.tabApps, icon: <Package className="w-3.5 h-3.5" /> },
    {
      id: 'vpn',
      label: activeVpnCount ? `${tr.tabVpn} (${activeVpnCount})` : tr.tabVpn,
      icon: <Shield className="w-3.5 h-3.5" />,
    },
    { id: 'control', label: tr.tabControl, icon: <Gamepad2 className="w-3.5 h-3.5" /> },
    { id: 'macro', label: tr.tabMacro, icon: <Circle className="w-3.5 h-3.5" /> },
    { id: 'display', label: tr.tabDisplay, icon: <Sliders className="w-3.5 h-3.5" /> },
  ];

  async function handleLaunchRealBrowser(deviceId?: string) {
    const dev = s.devices.find((d) => d.id === deviceId) ?? selectedDevices[0] ?? s.devices[0];
    if (!dev) return;
    const proxyUrl = dev.vpn.status === 'connected' ? dev.vpn.proxyUrl || s.customProxyUrl : '';
    const res = await openDeviceInternetWindow({
      deviceId: dev.id,
      alias: dev.alias,
      url: s.browserUrl,
      width: dev.landscape ? 874 : 412,
      height: dev.landscape ? 412 : 874,
      userAgent: dev.userAgent,
      proxyUrl: proxyUrl || undefined,
    });
    s.addLog(`Opened real browser for #${dev.alias}: ${res}`);
  }

  async function handleCheckInternet() {
    setNetStatus('Checking...');
    const res = await checkRealInternet();
    setNetStatus(res.ok ? `Online (${res.latencyMs}ms) — ${res.note}` : `Offline / Blocked — ${res.note}`);
    s.addLog(`Internet test: ${res.ok ? 'ONLINE' : 'BLOCKED'} (${res.latencyMs}ms)`);
  }

  async function handleScanAdb() {
    if (!isWindowsHost) {
      s.addLog('Live USB ADB requires running the Windows Tauri desktop build.');
      return;
    }
    try {
      const list = await scanAdbDevices();
      setAdbList(list);
      s.addLog(`ADB scan: ${list.length} device(s) detected.`);
    } catch (err) {
      s.addLog(`ADB error: ${String(err)}`);
    }
  }

  function handleImportFile(file: File | undefined) {
    if (!file) return;
    const ext = (file.name.split('.').pop() || 'apk').toLowerCase();
    const isIos = ext === 'ipa';
    const base = file.name.replace(/\.[^/.]+$/, '').slice(0, 18);
    s.installPackage({
      id: `local-${Date.now()}`,
      name: base,
      short: base.slice(0, 7),
      icon: isIos ? '🍎' : '📦',
      color: isIos ? '#475569' : '#16a34a',
      version: 'local',
      sizeMb: Math.max(0.1, Math.round((file.size / (1024 * 1024)) * 10) / 10),
      fileName: file.name,
      type: isIos ? 'ipa' : 'apk',
    });
  }

  function handleDownloadWg() {
    const server = s.vpnServers.find((x) => x.id === s.selectedVpnServerId) ?? s.vpnServers[0];
    const conf = buildWireGuardConf({ serverName: `${server.city}, ${server.country}`, endpoint: server.endpoint });
    downloadTextFile(`phone-sim-${server.id}.conf`, conf);
    s.addLog(`Exported WireGuard config: phone-sim-${server.id}.conf`);
  }

  const gridClass =
    s.columns === 1
      ? 'grid-cols-1'
      : s.columns === 2
      ? 'grid-cols-2'
      : s.columns === 3
      ? 'grid-cols-2 sm:grid-cols-3'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4';

  return (
    <div
      className={`min-h-[100dvh] flex flex-col ${s.theme === 'graphite' ? 'theme-graphite' : ''}`}
      style={{ background: 'var(--bg-app)', color: 'var(--text-main)' }}
    >
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          background: 'color-mix(in srgb, var(--bg-card) 92%, transparent)',
          borderColor: 'var(--border-main)',
          paddingTop: 'env(safe-area-inset-top)',
        }}
      >
        <div className="max-w-6xl mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold flex items-center gap-1.5 truncate">
              <span
                className="w-2 h-2 rounded-full"
                style={{ background: isWindowsHost ? 'var(--ok-main)' : 'var(--accent-main)' }}
              />
              {tr.appTitle}
            </div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
              {isWindowsHost ? tr.modeWindows : tr.modeWeb}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={s.toggleSync}
              className="px-2.5 py-1.5 rounded-full text-xs font-bold border"
              style={{
                background: s.syncEnabled ? 'var(--accent-main)' : 'var(--bg-elevated)',
                color: s.syncEnabled ? 'var(--accent-fg)' : 'var(--text-muted)',
                borderColor: s.syncEnabled ? 'var(--border-strong)' : 'var(--border-main)',
              }}
            >
              {s.syncEnabled ? tr.syncOn : tr.syncOff}
            </button>
            <button
              type="button"
              onClick={s.toggleLang}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold border"
              style={{
                background: 'var(--bg-elevated)',
                borderColor: 'var(--border-main)',
                color: 'var(--text-main)',
              }}
            >
              {s.lang === 'en' ? 'ខ្មែរ' : 'EN'}
            </button>
          </div>
        </div>
        <nav className="max-w-6xl mx-auto px-3 pb-2 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => s.setTab(t.id)}
              className="whitespace-nowrap px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 shrink-0"
              style={{
                background: s.tab === t.id ? 'var(--accent-soft)' : 'transparent',
                color: s.tab === t.id ? 'var(--accent-main)' : 'var(--text-muted)',
                borderColor: s.tab === t.id ? 'var(--border-strong)' : 'transparent',
              }}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-3 py-3 space-y-4">
        {s.tab === 'vm' && <VmLabTab onLog={s.addLog} />}

        {s.tab === 'grid' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--text-muted)' }}>
                {s.devices.length} devices · {selectedDevices.length} selected
              </span>
              <div className="flex gap-1.5">
                <button onClick={() => s.selectAll(true)} className="px-2.5 py-1.5 rounded-lg border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>Select All</button>
                <button onClick={() => s.selectAll(false)} className="px-2.5 py-1.5 rounded-lg border" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>Clear</button>
                <button onClick={s.cloneDevice} className="px-2.5 py-1.5 rounded-lg font-semibold border flex items-center gap-1" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)', borderColor: 'var(--border-strong)' }}>
                  <Plus className="w-3.5 h-3.5" /> Clone
                </button>
              </div>
            </div>

            <div className={`grid ${gridClass} gap-2.5`}>
              {s.devices.map((d) => {
                const vpnOn = d.vpn.status === 'connected';
                return (
                  <div
                    key={d.id}
                    className="rounded-2xl border p-1.5 flex flex-col"
                    style={{
                      background: 'var(--bg-card)',
                      borderColor: d.selected ? 'var(--border-strong)' : 'var(--border-main)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5 px-0.5">
                      <button
                        type="button"
                        onClick={() => s.toggleSelectDevice(d.id)}
                        className="flex items-center gap-1.5 min-w-0"
                      >
                        <span
                          className="w-4 h-4 rounded text-[10px] font-bold flex items-center justify-center border shrink-0"
                          style={{
                            background: d.selected ? 'var(--accent-main)' : 'transparent',
                            color: d.selected ? 'var(--accent-fg)' : 'var(--text-muted)',
                            borderColor: d.selected ? 'var(--border-strong)' : 'var(--border-main)',
                          }}
                        >
                          {d.selected ? '✓' : ''}
                        </span>
                        <span className="text-[11px] font-semibold truncate px-1.5 py-0.5 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)' }}>
                          #{d.alias} {d.conn}
                        </span>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {vpnOn && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
                            VPN
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleLaunchRealBrowser(d.id)}
                          title={tr.openRealBrowser}
                          className="p-1 rounded border text-[11px]"
                          style={{ borderColor: 'var(--border-main)', color: 'var(--accent-main)' }}
                        >
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div
                      className={`relative w-full ${d.landscape ? 'aspect-[16/10]' : d.island === 'classic' ? 'aspect-[9/16]' : 'aspect-[9/19]'} rounded-2xl overflow-hidden border border-black/60`}
                      style={{ background: WALLPAPERS[d.wallIndex % WALLPAPERS.length] }}
                    >
                      <div className="relative z-10 flex items-center justify-between px-2.5 pt-1 text-[10px] font-semibold text-white/95">
                        <span>2:24 {vpnOn ? '🛡️' : ''}</span>
                        {!d.landscape && d.island === 'dynamic' && <div className="w-12 h-2.5 bg-black rounded-full" />}
                        {!d.landscape && d.island === 'punch' && <div className="w-2.5 h-2.5 bg-black rounded-full" />}
                        <span>{d.network} {d.battery}%</span>
                      </div>

                      <div className="absolute inset-0 pt-6 pb-4 px-2.5 flex flex-col justify-between">
                        <div className="text-center">
                          <div className="text-2xl font-bold text-white/95">2:24</div>
                          <div className="text-[10px] text-white/75 truncate">{d.name}</div>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {d.installedApps.slice(0, 8).map((id) => {
                            const pkg = s.packages.find((p) => p.id === id);
                            if (!pkg) return null;
                            return (
                              <button
                                key={id}
                                type="button"
                                onClick={() => {
                                  if (id === 'browser') handleLaunchRealBrowser(d.id);
                                  else if (pkg.type === 'web' && pkg.launchUrl) {
                                    s.navigateBrowser(pkg.launchUrl);
                                    handleLaunchRealBrowser(d.id);
                                  } else {
                                    s.runCommand('openApp', d.id, id);
                                  }
                                }}
                                className="flex flex-col items-center gap-0.5 active:scale-95"
                              >
                                <span className="w-8 h-8 rounded-xl flex items-center justify-center text-sm shadow" style={{ background: pkg.color }}>
                                  {pkg.icon}
                                </span>
                                <span className="text-[9px] text-white/90 truncate max-w-full">{pkg.short}</span>
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex justify-center">
                          <div className="text-[10px] px-2 py-0.5 rounded-full bg-black/35 text-amber-300 border border-amber-400/30">
                            {vpnOn ? d.vpn.tunnelIp : d.spec}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-1.5 px-0.5 flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="truncate">{d.os.toUpperCase()}</span>
                      <button
                        type="button"
                        onClick={() => s.runCommand('rotate', d.id)}
                        className="underline"
                      >
                        Rotate
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {s.tab === 'web' && (
          <section className="max-w-3xl mx-auto rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold" style={{ color: 'var(--accent-main)' }}>🌐 Real Device Internet Browser</h2>
              <button
                type="button"
                onClick={handleCheckInternet}
                className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}
              >
                <RefreshCw className="w-3.5 h-3.5" /> {tr.checkNet}
              </button>
            </div>

            <div className="text-xs px-3 py-2 rounded-lg" style={{ background: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
              {isWindowsHost
                ? 'Windows Tauri v2 active: clicking Launch Real Browser opens an unrestricted native WebView2 window with isolated session, mobile User-Agent, and optional proxy URL.'
                : 'iPhone / Web PWA mode: outside the chat preview sandbox, real internet access works directly. Sites that disallow iframe embedding (Google, Facebook, YouTube) open natively via Launch Real Browser / Safari.'}
              <div className="mt-1 font-mono" style={{ color: 'var(--accent-main)' }}>Status: {netStatus}</div>
            </div>

            <div className="flex gap-2">
              <input
                value={s.browserInput}
                onChange={(e) => s.setBrowserInput(e.target.value)}
                placeholder="https://example.com or search..."
                className="flex-1 min-w-0 rounded-xl border px-3 py-2 text-sm"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }}
              />
              <button
                type="button"
                onClick={() => s.navigateBrowser(s.browserInput)}
                className="px-4 py-2 rounded-xl text-xs font-bold"
                style={{ background: 'var(--accent-main)', color: 'var(--accent-fg)' }}
              >
                Go
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleLaunchRealBrowser()}
                className="py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                style={{ background: 'var(--accent-main)', color: 'var(--accent-fg)' }}
              >
                <ExternalLink className="w-3.5 h-3.5" /> {tr.openRealBrowser}
              </button>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(s.browserUrl).then(() => s.addLog(`Copied ${s.browserUrl}`))}
                className="py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}
              >
                <Copy className="w-3.5 h-3.5" /> Copy URL
              </button>
              <button
                type="button"
                onClick={() => s.runCommand('openUrl', undefined, s.browserUrl)}
                className="py-2.5 px-3 rounded-xl border text-xs font-semibold col-span-2 sm:col-span-1"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}
              >
                {tr.pushUrl}
              </button>
            </div>

            <div className="rounded-xl overflow-hidden border bg-white h-[380px]" style={{ borderColor: 'var(--border-main)' }}>
              <iframe
                src={s.browserUrl}
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                className="w-full h-full border-0"
                title="Live Browser Frame"
              />
            </div>
          </section>
        )}

        {s.tab === 'apps' && (
          <div className="max-w-3xl mx-auto space-y-3">
            <section className="rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
              <h2 className="text-sm font-bold" style={{ color: 'var(--accent-main)' }}>📦 App Installer (.apk / .xapk / .ipa / Web App)</h2>
              <label className="rounded-xl border border-dashed py-3 px-4 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer" style={{ borderColor: 'var(--border-strong)', background: 'var(--accent-soft)', color: 'var(--accent-main)' }}>
                <Upload className="w-4 h-4" />
                {tr.chooseFile}
                <input type="file" accept=".apk,.xapk,.ipa,.zip" className="hidden" onChange={(e) => handleImportFile(e.target.files?.[0])} />
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={webAppName} onChange={(e) => setWebAppName(e.target.value)} placeholder="App Name" className="rounded-xl border px-3 py-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
                <input value={webAppUrl} onChange={(e) => setWebAppUrl(e.target.value)} placeholder="https://..." className="rounded-xl border px-3 py-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
                <button
                  type="button"
                  onClick={() => {
                    if (!webAppName.trim() || !webAppUrl.trim()) return;
                    s.installPackage({
                      id: `web-${Date.now()}`,
                      name: webAppName.trim(),
                      short: webAppName.trim().slice(0, 7),
                      icon: '🌍',
                      color: '#0284c7',
                      version: 'PWA',
                      sizeMb: 0.1,
                      fileName: webAppUrl.trim(),
                      type: 'web',
                      launchUrl: webAppUrl.trim(),
                    });
                    setWebAppName('');
                    setWebAppUrl('https://');
                  }}
                  className="rounded-xl py-2 px-3 text-xs font-bold"
                  style={{ background: 'var(--accent-main)', color: 'var(--accent-fg)' }}
                >
                  {tr.installWebApp}
                </button>
              </div>
            </section>

            <section className="rounded-2xl border p-4 space-y-2" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {s.packages.map((p) => {
                  const protectedApp = p.id === 'browser' || p.id === 'settings';
                  return (
                    <div key={p.id} className="rounded-xl border p-2.5 flex items-center justify-between gap-2" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style={{ background: p.color }}>{p.icon}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{p.name}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{p.type.toUpperCase()} · {p.version}</div>
                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => s.installPackageById(p.id)} className="px-2 py-1 rounded-lg text-[11px] font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)' }}>Install</button>
                        {!protectedApp && (
                          <button onClick={() => s.uninstallApp(p.id)} className="p-1 rounded-lg border" style={{ borderColor: 'var(--err-main)', color: 'var(--err-main)' }}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {s.tab === 'vpn' && (
          <div className="max-w-3xl mx-auto space-y-3">
            <section className="rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
              <h2 className="text-sm font-bold" style={{ color: 'var(--accent-main)' }}>🛡️ VPN &amp; Per-Device Proxy Routing</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {(['WireGuard', 'OpenVPN', 'SOCKS5', 'HTTP Proxy'] as VpnProtocol[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => s.setVpnProtocol(p)}
                    className="py-2 rounded-xl border text-xs font-semibold"
                    style={{
                      background: s.selectedVpnProtocol === p ? 'var(--accent-main)' : 'var(--bg-elevated)',
                      color: s.selectedVpnProtocol === p ? 'var(--accent-fg)' : 'var(--text-main)',
                      borderColor: 'var(--border-main)',
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {s.vpnServers.map((srv) => (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => s.setVpnServer(srv.id)}
                    className="px-3 py-2.5 rounded-xl border flex items-center justify-between text-xs"
                    style={{
                      background: s.selectedVpnServerId === srv.id ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      borderColor: s.selectedVpnServerId === srv.id ? 'var(--border-strong)' : 'var(--border-main)',
                    }}
                  >
                    <span className="font-semibold truncate">{srv.flag} {srv.city}, {srv.country}</span>
                    <span className="font-mono" style={{ color: 'var(--ok-main)' }}>{srv.pingMs}ms</span>
                  </button>
                ))}
              </div>

              <input
                value={s.customProxyUrl}
                onChange={(e) => s.setCustomProxyUrl(e.target.value)}
                placeholder="Optional real HTTP/SOCKS5 proxy for Windows WebView2 (e.g. http://127.0.0.1:7890)"
                className="w-full rounded-xl border px-3 py-2 text-xs font-mono"
                style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button onClick={s.connectVpnSelected} className="py-2.5 rounded-xl text-xs font-bold" style={{ background: 'var(--ok-main)', color: '#052e16' }}>{tr.vpnConnect}</button>
                <button onClick={s.disconnectVpnSelected} className="py-2.5 rounded-xl border text-xs font-semibold" style={{ borderColor: 'var(--err-main)', color: 'var(--err-main)' }}>{tr.vpnDisconnect}</button>
                <button onClick={handleDownloadWg} className="py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)', borderColor: 'var(--border-strong)' }}>
                  <Download className="w-3.5 h-3.5" /> {tr.downloadWg}
                </button>
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Real encrypted VPN: import the downloaded <code>.conf</code> into the official free <b>WireGuard</b> app on iPhone or Windows—or pass your local proxy (Clash/Sing-box/WireGuard) into the proxy box above for per-device WebView2 routing on Windows.
              </div>
            </section>

            <section className="rounded-2xl border p-4 space-y-2" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input value={vpnCustomName} onChange={(e) => setVpnCustomName(e.target.value)} placeholder="Custom Server Name" className="rounded-xl border px-3 py-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
                <input value={vpnCustomHost} onChange={(e) => setVpnCustomHost(e.target.value)} placeholder="host:port" className="rounded-xl border px-3 py-2 text-xs font-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
                <button
                  onClick={() => {
                    if (!vpnCustomName.trim() || !vpnCustomHost.trim()) return;
                    s.addCustomVpnServer(vpnCustomName.trim(), vpnCustomHost.trim());
                    setVpnCustomName('');
                    setVpnCustomHost('');
                  }}
                  className="rounded-xl py-2 text-xs font-bold"
                  style={{ background: 'var(--accent-main)', color: 'var(--accent-fg)' }}
                >
                  Add Endpoint
                </button>
              </div>
              <div className="space-y-1.5 pt-2">
                {s.devices.map((d) => (
                  <div key={d.id} className="rounded-xl border px-3 py-2 flex items-center justify-between text-xs" style={{ background: 'var(--bg-elevated)', borderColor: d.vpn.status === 'connected' ? 'var(--ok-main)' : 'var(--border-main)' }}>
                    <span>#{d.alias} {d.name} · {d.vpn.status === 'connected' ? `${d.vpn.tunnelIp} (${d.vpn.protocol})` : 'Direct'}</span>
                    <button onClick={() => s.toggleVpnOne(d.id)} className="px-2.5 py-1 rounded-lg text-[11px] font-bold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)' }}>
                      {d.vpn.status === 'connected' ? 'Off' : 'On'}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {s.tab === 'control' && (
          <section className="max-w-3xl mx-auto rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold" style={{ color: 'var(--accent-main)' }}>🎮 Device Controls &amp; ADB</h2>
              <button onClick={handleScanAdb} className="px-3 py-1.5 rounded-lg border text-xs font-semibold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>Scan USB ADB</button>
            </div>
            {adbList.length > 0 && <div className="text-xs font-mono" style={{ color: 'var(--ok-main)' }}>ADB: {adbList.join(', ')}</div>}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {['home', 'back', 'wake', 'sleep', 'volUp', 'volDown', 'power', 'rotate'].map((cmd) => (
                <button key={cmd} onClick={() => s.runCommand(cmd)} className="py-2.5 rounded-xl border text-xs font-semibold capitalize" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
                  {cmd}
                </button>
              ))}
            </div>
          </section>
        )}

        {s.tab === 'macro' && (
          <section className="max-w-3xl mx-auto rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
            <div className="flex gap-2">
              <button onClick={s.toggleRecording} className="px-4 py-2 rounded-xl text-xs font-bold" style={{ background: s.isRecording ? 'var(--err-main)' : 'var(--accent-main)', color: s.isRecording ? '#fff' : 'var(--accent-fg)' }}>
                {s.isRecording ? 'Stop Recording' : 'Record'}
              </button>
              <button onClick={s.clearMacro} className="px-4 py-2 rounded-xl border text-xs font-semibold" style={{ borderColor: 'var(--border-main)' }}>Clear</button>
            </div>
            <div className="space-y-1 text-xs font-mono">
              {s.macroSteps.length === 0 ? <div style={{ color: 'var(--text-muted)' }}>No steps recorded yet.</div> : s.macroSteps.map((st, idx) => (
                <div key={st.id} className="px-3 py-1.5 rounded-lg border flex justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
                  <span>#{idx + 1} {st.action} {st.detail}</span>
                  <span style={{ color: 'var(--text-muted)' }}>{st.ts}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {s.tab === 'display' && (
          <section className="max-w-2xl mx-auto rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
            <div className="flex items-center justify-between text-xs">
              <span>Columns</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((n) => (
                  <button key={n} onClick={() => s.setColumns(n)} className="w-8 h-8 rounded-lg border font-bold" style={{ background: s.columns === n ? 'var(--accent-main)' : 'var(--bg-elevated)', color: s.columns === n ? 'var(--accent-fg)' : 'var(--text-main)', borderColor: 'var(--border-main)' }}>{n}</button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={() => s.setTheme('gold')} className="py-2 rounded-xl border font-semibold" style={{ background: s.theme === 'gold' ? 'var(--accent-main)' : 'var(--bg-elevated)', color: s.theme === 'gold' ? 'var(--accent-fg)' : 'var(--text-main)', borderColor: 'var(--border-main)' }}>Black + Gold</button>
              <button onClick={() => s.setTheme('graphite')} className="py-2 rounded-xl border font-semibold" style={{ background: s.theme === 'graphite' ? 'var(--accent-main)' : 'var(--bg-elevated)', color: s.theme === 'graphite' ? 'var(--accent-fg)' : 'var(--text-main)', borderColor: 'var(--border-main)' }}>Graphite Blue</button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button onClick={s.saveSnapshot} className="py-2 rounded-xl border font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)', borderColor: 'var(--border-strong)' }}>{tr.saveSnap}</button>
              <button onClick={s.restoreSnapshot} className="py-2 rounded-xl border font-semibold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>{tr.restoreSnap}</button>
            </div>
          </section>
        )}

        <section className="rounded-2xl border p-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
          <div className="text-[11px] font-bold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>Activity Log</div>
          <div className="space-y-0.5 text-[11px] font-mono max-h-24 overflow-y-auto">
            {s.logs.slice(0, 6).map((l, i) => (
              <div key={i} className="flex gap-2">
                <span style={{ color: 'var(--text-muted)' }}>{l.ts}</span>
                <span className="truncate">{l.msg}</span>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

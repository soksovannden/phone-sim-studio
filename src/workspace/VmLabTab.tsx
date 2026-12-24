import { useEffect, useState } from 'react';
import {
  Camera,
  Copy,
  Cpu,
  Globe,
  HardDrive,
  Play,
  RefreshCw,
  Square,
  Terminal,
  Wifi,
} from 'lucide-react';
import {
  AdbDeviceInfo,
  BridgeStatus,
  HostDiagnostics,
  RemoteBridgeConfig,
  VmInstanceInfo,
  adbConnectFallbackSafe,
  captureAndroidScreenshot,
  cloneVm,
  fetchAdbDevicesDetailed,
  fetchHostDiagnostics,
  fetchVmInstances,
  getRemoteBridgeStatus,
  installApkAdb,
  isTauriWindowsHost,
  launchScrcpyMirror,
  openUrlInAndroidVm,
  sendAndroidVmCommand,
  setAndroidVmProxy,
  startRemoteBridge,
  startVm,
  stopRemoteBridge,
  stopVm,
  testInternetInAndroidVm,
} from './vmHelpers';

interface VmLabTabProps {
  onLog: (msg: string) => void;
}

const REMOTE_KEY = 'phone_sim_remote_bridge_v1';

export default function VmLabTab({ onLog }: VmLabTabProps) {
  const isNative = isTauriWindowsHost();

  const [remoteUrl, setRemoteUrl] = useState('');
  const [remoteToken, setRemoteToken] = useState('');
  const [remoteActive, setRemoteActive] = useState(false);

  const [diag, setDiag] = useState<HostDiagnostics | null>(null);
  const [vms, setVms] = useState<VmInstanceInfo[]>([]);
  const [adbDevices, setAdbDevices] = useState<AdbDeviceInfo[]>([]);
  const [activeSerial, setActiveSerial] = useState('');
  const [urlInput, setUrlInput] = useState('https://www.google.com');
  const [proxyInput, setProxyInput] = useState('');
  const [apkPath, setApkPath] = useState('');
  const [adbEndpoint, setAdbEndpoint] = useState('127.0.0.1:16384');
  const [pingResult, setPingResult] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMOTE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.baseUrl) setRemoteUrl(parsed.baseUrl);
        if (parsed.token) setRemoteToken(parsed.token);
      }
    } catch {
      // ignore invalid storage
    }
    if (isNative) {
      getRemoteBridgeStatus().then(setBridgeStatus).catch(() => {});
      void refreshAll();
    }
  }, [isNative]);

  const remoteCfg: RemoteBridgeConfig | undefined =
    !isNative && remoteActive && remoteUrl.trim() && remoteToken.trim()
      ? { baseUrl: remoteUrl.trim(), token: remoteToken.trim() }
      : undefined;

  async function refreshAll(overrideRemote?: RemoteBridgeConfig) {
    const cfg = overrideRemote ?? remoteCfg;
    if (!isNative && !cfg) {
      onLog('Connect your Windows PC Remote Bridge URL + token (or run the Windows desktop app).');
      return;
    }
    setBusy(true);
    try {
      const [d, v, a] = await Promise.all([
        fetchHostDiagnostics(cfg),
        fetchVmInstances(cfg),
        fetchAdbDevicesDetailed(cfg).catch(() => [] as AdbDeviceInfo[]),
      ]);
      setDiag(d);
      setVms(v);
      setAdbDevices(a);
      if (!activeSerial && a.length > 0) setActiveSerial(a[0].serial);
      onLog(`Scanned host: ${v.length} VM(s), ${a.length} ADB device(s).`);
    } catch (err) {
      onLog(`VM scan error: ${String(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function handleConnectRemote() {
    if (!remoteUrl.trim() || !remoteToken.trim()) {
      onLog('Enter both Windows Bridge URL and Pairing Token.');
      return;
    }
    const cfg = { baseUrl: remoteUrl.trim(), token: remoteToken.trim() };
    localStorage.setItem(REMOTE_KEY, JSON.stringify(cfg));
    setRemoteActive(true);
    await refreshAll(cfg);
  }

  async function handleStartVm(vm: VmInstanceInfo) {
    try {
      const msg = await startVm({ engine: vm.engine, target: vm.index, proxyUrl: proxyInput || undefined }, remoteCfg);
      onLog(msg);
      setTimeout(() => void refreshAll(), 1500);
    } catch (err) {
      onLog(`Start VM error: ${String(err)}`);
    }
  }

  async function handleStopVm(vm: VmInstanceInfo) {
    try {
      const msg = await stopVm(vm.engine, vm.adbSerial || vm.index, remoteCfg);
      onLog(msg);
      setTimeout(() => void refreshAll(), 1000);
    } catch (err) {
      onLog(`Stop VM error: ${String(err)}`);
    }
  }

  async function handleCloneVm(vm: VmInstanceInfo) {
    try {
      const msg = await cloneVm(vm.engine, vm.index, `${vm.name}-copy`);
      onLog(msg);
      setTimeout(() => void refreshAll(), 1200);
    } catch (err) {
      onLog(`Clone error: ${String(err)}`);
    }
  }

  async function handleOpenUrl() {
    if (!activeSerial) return onLog('Select a running Android VM / ADB device first.');
    try {
      const msg = await openUrlInAndroidVm(activeSerial, urlInput, remoteCfg);
      onLog(msg);
      setTimeout(() => void handleScreenshot(), 1200);
    } catch (err) {
      onLog(`Open URL error: ${String(err)}`);
    }
  }

  async function handlePingInternet() {
    if (!activeSerial) return onLog('Select a running Android VM / ADB device first.');
    setPingResult('Testing ping 1.1.1.1 inside Android...');
    try {
      const res = await testInternetInAndroidVm(activeSerial, remoteCfg);
      setPingResult(res.ok ? `ONLINE — ${res.output}` : `OFFLINE — ${res.output}`);
      onLog(`Android internet (${activeSerial}): ${res.ok ? 'ONLINE' : 'OFFLINE'}`);
    } catch (err) {
      setPingResult(String(err));
    }
  }

  async function handleScreenshot() {
    if (!activeSerial) return onLog('Select a running Android VM / ADB device first.');
    try {
      const dataUrl = await captureAndroidScreenshot(activeSerial, remoteCfg);
      setScreenshotUrl(dataUrl);
      onLog(`Captured live Android screen from ${activeSerial}.`);
    } catch (err) {
      onLog(`Screenshot error: ${String(err)}`);
    }
  }

  async function handleCmd(action: string) {
    if (!activeSerial) return onLog('Select a running Android VM / ADB device first.');
    try {
      const msg = await sendAndroidVmCommand(activeSerial, action, undefined, remoteCfg);
      onLog(msg);
    } catch (err) {
      onLog(`Command error: ${String(err)}`);
    }
  }

  async function handleToggleBridge() {
    try {
      if (bridgeStatus?.running) {
        setBridgeStatus(await stopRemoteBridge());
        onLog('iPhone Remote Bridge stopped.');
      } else {
        const st = await startRemoteBridge(17890);
        setBridgeStatus(st);
        onLog(`iPhone Remote Bridge running at ${st.bindUrl}`);
      }
    } catch (err) {
      onLog(`Bridge error: ${String(err)}`);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-3">
      {/* Remote Bridge Connector (for iPhone PWA) OR Server Control (for Windows Tauri) */}
      {isNative ? (
        <section className="rounded-2xl border p-4 space-y-2.5" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-main)' }}>
              <Wifi className="w-4 h-4" /> iPhone Remote Control Bridge
            </div>
            <button
              type="button"
              onClick={handleToggleBridge}
              className="px-3 py-1.5 rounded-lg text-xs font-bold"
              style={{
                background: bridgeStatus?.running ? 'var(--err-main)' : 'var(--ok-main)',
                color: bridgeStatus?.running ? '#fff' : '#052e16',
              }}
            >
              {bridgeStatus?.running ? 'Stop Bridge' : 'Start Bridge (Port 17890)'}
            </button>
          </div>
          {bridgeStatus?.running ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
              <div className="rounded-xl p-2.5 border flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
                <span className="truncate">{bridgeStatus.bindUrl}</span>
                <button onClick={() => navigator.clipboard?.writeText(bridgeStatus.bindUrl)} className="ml-2 p-1"><Copy className="w-3.5 h-3.5" /></button>
              </div>
              <div className="rounded-xl p-2.5 border flex items-center justify-between" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
                <span className="truncate">Token: {bridgeStatus.token}</span>
                <button onClick={() => navigator.clipboard?.writeText(bridgeStatus.token)} className="ml-2 p-1"><Copy className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ) : (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Start the token-protected LAN bridge so your iPhone can connect, open Google/Facebook inside your Windows Android VMs, and view live screenshots.
            </p>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border p-4 space-y-2.5" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
          <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-main)' }}>
            <Wifi className="w-4 h-4" /> Connect iPhone to Windows Android VM Host
          </h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Real Android VMs (<b>AVD/QEMU, MuMu Player 12, LDPlayer 9</b>) run on your Windows PC. Run the <b>Phone Sim Studio</b> Windows app, start the LAN Bridge, then paste its URL and token here to control them from your iPhone.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              placeholder="http://192.168.1.50:17890"
              className="rounded-xl border px-3 py-2 text-xs font-mono"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }}
            />
            <input
              value={remoteToken}
              onChange={(e) => setRemoteToken(e.target.value)}
              placeholder="Pairing token"
              className="rounded-xl border px-3 py-2 text-xs font-mono"
              style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }}
            />
          </div>
          <button
            type="button"
            onClick={handleConnectRemote}
            className="w-full py-2.5 rounded-xl text-xs font-bold"
            style={{ background: 'var(--accent-main)', color: 'var(--accent-fg)' }}
          >
            {remoteActive ? 'Reconnect & Refresh VMs' : 'Connect to Windows VM Host'}
          </button>
        </section>
      )}

      {/* Engine Diagnostics */}
      <section className="rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-main)' }}>
            <Cpu className="w-4 h-4" /> Real Android VM Engines
          </h2>
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={busy}
            className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Rescan
          </button>
        </div>

        {diag ? (
          <div className="space-y-2">
            <div className="text-xs px-3 py-2 rounded-lg border" style={{ background: 'var(--bg-elevated)', borderColor: diag.virtualizationOk ? 'var(--ok-main)' : 'var(--warn-main)' }}>
              <b>Virtualization ({diag.os}):</b> {diag.virtualizationNote}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {diag.tools.map((tool) => (
                <div key={tool.id} className="rounded-xl border p-2.5 text-xs flex items-start justify-between gap-2" style={{ background: 'var(--bg-elevated)', borderColor: tool.found ? 'var(--ok-main)' : 'var(--border-main)' }}>
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{tool.label}</div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>{tool.path || tool.detail}</div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ background: tool.found ? 'rgba(34,197,94,0.2)' : 'rgba(245,158,11,0.18)', color: tool.found ? 'var(--ok-main)' : 'var(--warn-main)' }}>
                    {tool.found ? 'READY' : 'MISSING'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Supports <b>Android SDK Emulator (AVD / QEMU + WHPX)</b>, <b>MuMu Player 12 (MuMuManager.exe)</b>, <b>LDPlayer 9 (ldconsole.exe)</b>, <b>ADB</b>, and <b>scrcpy</b>.
          </div>
        )}
      </section>

      {/* VM Instances List */}
      <section className="rounded-2xl border p-4 space-y-2.5" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
        <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-main)' }}>
          <HardDrive className="w-4 h-4" /> Real VM Instances ({vms.length})
        </h2>
        {vms.length === 0 ? (
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            No instances detected yet. Create an AVD in Android Studio, or install MuMu Player 12 / LDPlayer 9 on your Windows PC, then click <b>Rescan</b>.
          </div>
        ) : (
          <div className="space-y-2">
            {vms.map((vm) => (
              <div key={vm.id} className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 text-xs" style={{ background: 'var(--bg-elevated)', borderColor: vm.running ? 'var(--ok-main)' : 'var(--border-main)' }}>
                <div className="min-w-0">
                  <div className="font-bold truncate">{vm.name} <span className="font-mono opacity-75">[{vm.engine}:{vm.index}]</span></div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {vm.detail} · {vm.running ? 'Running' : 'Stopped'}{vm.adbSerial ? ` · ${vm.adbSerial}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => void handleStartVm(vm)} className="px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1" style={{ background: 'var(--ok-main)', color: '#052e16' }}>
                    <Play className="w-3 h-3" /> Start
                  </button>
                  <button onClick={() => void handleStopVm(vm)} className="px-2.5 py-1.5 rounded-lg border font-semibold flex items-center gap-1" style={{ borderColor: 'var(--err-main)', color: 'var(--err-main)' }}>
                    <Square className="w-3 h-3" /> Stop
                  </button>
                  {isNative && (vm.engine === 'mumu' || vm.engine === 'ldplayer') && (
                    <button onClick={() => void handleCloneVm(vm)} className="px-2.5 py-1.5 rounded-lg border font-semibold" style={{ borderColor: 'var(--border-main)' }}>
                      Clone
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Android VM Control: Real Internet, Proxy, APK, Screenshot */}
      <section className="rounded-2xl border p-4 space-y-3" style={{ background: 'var(--bg-card)', borderColor: 'var(--border-main)' }}>
        <h2 className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-main)' }}>
          <Globe className="w-4 h-4" /> Real Internet Inside Android VM / ADB Device
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
          <select
            value={activeSerial}
            onChange={(e) => setActiveSerial(e.target.value)}
            className="rounded-xl border px-3 py-2 text-xs font-mono"
            style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }}
          >
            <option value="">-- Select Running VM / Device --</option>
            {adbDevices.map((d) => (
              <option key={d.serial} value={d.serial}>
                {d.serial} ({d.model} · {d.transport} · {d.state})
              </option>
            ))}
          </select>
          {isNative && (
            <div className="flex gap-1.5">
              <input value={adbEndpoint} onChange={(e) => setAdbEndpoint(e.target.value)} placeholder="127.0.0.1:16384" className="rounded-xl border px-2.5 py-2 text-xs font-mono w-36" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
              <button onClick={() => void adbConnectFallbackSafe(adbEndpoint, onLog, () => void refreshAll())} className="px-3 py-2 rounded-xl border text-xs font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)', borderColor: 'var(--border-strong)' }}>
                Connect ADB
              </button>
            </div>
          )}
        </div>

        <div className="flex gap-2">
          <input value={urlInput} onChange={(e) => setUrlInput(e.target.value)} placeholder="https://www.google.com" className="flex-1 min-w-0 rounded-xl border px-3 py-2 text-xs font-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
          <button onClick={() => void handleOpenUrl()} className="px-4 py-2 rounded-xl text-xs font-bold shrink-0" style={{ background: 'var(--accent-main)', color: 'var(--accent-fg)' }}>
            Open in Android Chrome
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {['https://www.google.com', 'https://m.facebook.com', 'https://m.youtube.com', 'https://ipinfo.io'].map((u) => (
            <button key={u} onClick={() => setUrlInput(u)} className="px-2.5 py-1 rounded-full border" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
              {u.replace('https://', '')}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <button onClick={() => void handlePingInternet()} className="py-2 rounded-xl border font-semibold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
            Ping 1.1.1.1 in VM
          </button>
          <button onClick={() => void handleScreenshot()} className="py-2 rounded-xl border font-semibold flex items-center justify-center gap-1" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
            <Camera className="w-3.5 h-3.5" /> Live Frame
          </button>
          <button onClick={() => void handleCmd('home')} className="py-2 rounded-xl border font-semibold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
            Home Key
          </button>
          {isNative && (
            <button onClick={() => activeSerial && void launchScrcpyMirror(activeSerial, `VM ${activeSerial}`).then(onLog).catch((e) => onLog(String(e)))} className="py-2 rounded-xl border font-semibold flex items-center justify-center gap-1" style={{ background: 'var(--accent-soft)', color: 'var(--accent-main)', borderColor: 'var(--border-strong)' }}>
              <Terminal className="w-3.5 h-3.5" /> scrcpy 60fps
            </button>
          )}
        </div>

        {pingResult && (
          <pre className="text-[11px] font-mono p-2.5 rounded-xl border whitespace-pre-wrap" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>
            {pingResult}
          </pre>
        )}

        {isNative && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div className="flex gap-1.5">
              <input value={proxyInput} onChange={(e) => setProxyInput(e.target.value)} placeholder="VM HTTP Proxy (e.g. 127.0.0.1:7890)" className="flex-1 min-w-0 rounded-xl border px-2.5 py-2 text-xs font-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
              <button onClick={() => activeSerial && void setAndroidVmProxy(activeSerial, proxyInput).then(onLog).catch((e) => onLog(String(e)))} className="px-3 py-2 rounded-xl border text-xs font-semibold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>Set Proxy</button>
            </div>
            <div className="flex gap-1.5">
              <input value={apkPath} onChange={(e) => setApkPath(e.target.value)} placeholder="C:\apks\app.apk" className="flex-1 min-w-0 rounded-xl border px-2.5 py-2 text-xs font-mono" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)', color: 'var(--text-main)' }} />
              <button onClick={() => activeSerial && apkPath.trim() && void installApkAdb(activeSerial, apkPath.trim()).then(onLog).catch((e) => onLog(String(e)))} className="px-3 py-2 rounded-xl border text-xs font-semibold" style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border-main)' }}>Install APK</button>
            </div>
          </div>
        )}

        {screenshotUrl && (
          <div className="rounded-xl border overflow-hidden max-w-xs mx-auto bg-black" style={{ borderColor: 'var(--border-strong)' }}>
            <img src={screenshotUrl} alt="Live Android VM screen" className="w-full h-auto block" />
          </div>
        )}
      </section>
    </div>
  );
}

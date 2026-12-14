import { useEffect, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { eventBus } from '../core/eventBus';
import { serviceManager, type ServiceRecord } from '../core/serviceManager';
import { windowStore, useWindowStore } from '../core/windowStore';

export default function TaskManagerApp(_props: AppProps) {
  const state = useWindowStore();
  const [tab, setTab] = useState<'processes' | 'performance' | 'details'>('processes');
  const [perfMetric, setPerfMetric] = useState<'cpu' | 'memory'>('cpu');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [services, setServices] = useState<ServiceRecord[]>(() => serviceManager.list());
  const [cpuHist, setCpuHist] = useState<number[]>(() => Array(60).fill(12));
  const [memHist, setMemHist] = useState<number[]>(() => Array(60).fill(28));

  useEffect(() => {
    const unsub = eventBus.subscribe('service:changed', () => setServices(serviceManager.list()));
    const timer = setInterval(() => {
      const winLoad = Math.min(85, 6 + state.windows.length * 7 + Math.round(Math.random() * 10));
      const memLoad = Math.min(90, 20 + state.windows.length * 6 + Math.round(Math.random() * 4));
      setCpuHist((prev) => [...prev.slice(1), winLoad]);
      setMemHist((prev) => [...prev.slice(1), memLoad]);
    }, 1000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [state.windows.length]);

  const rows = [
    ...state.windows.map((w, idx) => ({
      id: w.id,
      kind: 'window' as const,
      pid: 1000 + idx * 12,
      name: w.title,
      user: 'User',
      status: w.minimized ? 'Minimized' : 'Running',
      cpu: `${(1.2 + ((idx * 1.7) % 4)).toFixed(1)}%`,
      mem: `${32 + idx * 14} MB`,
    })),
    ...services.map((s, idx) => ({
      id: s.id,
      kind: 'service' as const,
      pid: 400 + idx * 8,
      name: s.name,
      user: 'SYSTEM',
      status: s.status,
      cpu: s.status === 'running' ? '0.2%' : '0.0%',
      mem: s.status === 'running' ? '12 MB' : '0 MB',
    })),
  ];

  const selectedRow = rows.find((r) => r.id === selectedId) ?? null;

  const endSelected = () => {
    if (!selectedRow) return;
    if (selectedRow.kind === 'window') windowStore.closeWindow(selectedRow.id);
    else serviceManager.stop(selectedRow.id);
    setSelectedId(null);
  };

  const killAll = async () => {
    const res = await windowStore.messageBox(
      'Kill All',
      'Close all running windows and stop non-essential services?',
      { buttons: 'yesno', icon: 'ri-alert-line' }
    );
    if (res !== 'yes') return;
    state.windows.forEach((w) => windowStore.closeWindow(w.id));
    services.forEach((s) => serviceManager.stop(s.id));
  };

  const hist = perfMetric === 'cpu' ? cpuHist : memHist;
  const strokeColor = perfMetric === 'cpu' ? '#38bdf8' : '#a855f7';
  const fillPts = `0,100 ${hist.map((v, i) => `${(i / (hist.length - 1)) * 300},${100 - v}`).join(' ')} 300,100`;
  const linePts = hist.map((v, i) => `${(i / (hist.length - 1)) * 300},${100 - v}`).join(' ');

  return (
    <div class="app-shell">
      <div class="app-toolbar">
        <button type="button" class={`os-btn ${tab === 'processes' ? 'primary' : ''}`} onClick={() => setTab('processes')}>
          Processes
        </button>
        <button type="button" class={`os-btn ${tab === 'performance' ? 'primary' : ''}`} onClick={() => setTab('performance')}>
          Performance
        </button>
        <button type="button" class={`os-btn ${tab === 'details' ? 'primary' : ''}`} onClick={() => setTab('details')}>
          Details
        </button>
        <div style={{ flex: 1 }} />
        <button type="button" class="os-btn danger" onClick={() => void killAll()}>
          Kill all
        </button>
      </div>

      {tab === 'performance' ? (
        <div class="app-split">
          <aside class="app-sidebar" style={{ width: '170px' }}>
            <button
              type="button"
              class={`app-sidebar-item ${perfMetric === 'cpu' ? 'active' : ''}`}
              onClick={() => setPerfMetric('cpu')}
            >
              <i class="ri-cpu-line" />
              <span>CPU ({cpuHist[cpuHist.length - 1]}%)</span>
            </button>
            <button
              type="button"
              class={`app-sidebar-item ${perfMetric === 'memory' ? 'active' : ''}`}
              onClick={() => setPerfMetric('memory')}
            >
              <i class="ri-ram-2-line" />
              <span>Memory ({memHist[memHist.length - 1]}%)</span>
            </button>
          </aside>
          <div class="app-main" style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h3 style={{ margin: 0 }}>{perfMetric === 'cpu' ? 'CPU' : 'Memory'}</h3>
              <span style={{ fontSize: '20px', fontWeight: 700, color: strokeColor }}>
                {hist[hist.length - 1]}%
              </span>
            </div>
            <svg viewBox="0 0 300 100" style={{ width: '100%', height: '200px', background: 'rgba(0,0,0,0.25)', border: '1px solid var(--border-color)' }}>
              {[20, 40, 60, 80].map((y) => (
                <line key={y} x1="0" y1={y} x2="300" y2={y} stroke="rgba(255,255,255,0.06)" stroke-width="0.6" />
              ))}
              {[60, 120, 180, 240].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="100" stroke="rgba(255,255,255,0.06)" stroke-width="0.6" />
              ))}
              <polygon fill={strokeColor} fill-opacity="0.18" points={fillPts} />
              <polyline fill="none" stroke={strokeColor} stroke-width="1.8" points={linePts} />
            </svg>
            <div style={{ display: 'flex', gap: '24px', fontSize: '12px', color: 'var(--text-muted)' }}>
              <span>Cores: {navigator.hardwareConcurrency || 4}</span>
              <span>Active Windows: {state.windows.length}</span>
              <span>Services: {services.filter((s) => s.status === 'running').length}/{services.length} running</span>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div class="app-main">
            <table class="os-table">
              <thead>
                <tr>
                  <th>Name</th>
                  {tab === 'details' && <th>PID</th>}
                  {tab === 'details' && <th>User name</th>}
                  <th>Status</th>
                  <th>CPU</th>
                  <th>Memory</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    class={selectedId === r.id ? 'selected' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedId(r.id)}
                  >
                    <td>{r.name}</td>
                    {tab === 'details' && <td style={{ fontFamily: 'var(--font-mono)' }}>{r.pid}</td>}
                    {tab === 'details' && <td style={{ color: 'var(--text-muted)' }}>{r.user}</td>}
                    <td style={{ color: r.status === 'stopped' ? '#f87171' : '#4ade80' }}>{r.status}</td>
                    <td>{r.cpu}</td>
                    <td>{r.mem}</td>
                    <td style={{ display: 'flex', gap: '6px' }}>
                      {r.kind === 'window' ? (
                        <button type="button" class="os-btn" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => windowStore.focusWindow(r.id)}>
                          Focus
                        </button>
                      ) : r.status === 'running' ? (
                        <button type="button" class="os-btn" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => serviceManager.restart(r.id)}>
                          Restart
                        </button>
                      ) : (
                        <button type="button" class="os-btn primary" style={{ padding: '2px 8px', fontSize: '11px' }} onClick={() => serviceManager.start(r.id)}>
                          Start
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="app-statusbar">
            <span>Processes: {rows.length}</span>
            <button
              type="button"
              class="os-btn danger"
              style={{ padding: '2px 10px', fontSize: '11px' }}
              disabled={!selectedRow}
              onClick={endSelected}
            >
              End task
            </button>
          </div>
        </>
      )}
    </div>
  );
}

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
      icon: w.icon,
      pid: 1000 + idx * 12,
      name: w.title,
      user: 'User',
      status: w.minimized ? 'Minimized' : 'Running',
      cpu: `${(1 + ((idx * 1.4) % 4)).toFixed(0)}%`,
      mem: `${29 + idx * 14} MB`,
    })),
    ...services.map((s, idx) => ({
      id: s.id,
      kind: 'service' as const,
      icon: 'ri-settings-3-line',
      pid: 400 + idx * 8,
      name: s.id,
      user: 'SYSTEM',
      status: s.status === 'running' ? 'Running' : 'Stopped',
      cpu: s.status === 'running' ? '1%' : '0%',
      mem: s.status === 'running' ? '8 MB' : '0 MB',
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
    <div class="app-shell" style={{ background: '#181818' }}>
      <div style={{ display: 'flex', background: '#252526', borderBottom: '1px solid #333', padding: '0 8px' }}>
        {(['processes', 'performance', 'details'] as const).map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              style={{
                padding: '9px 16px',
                border: 'none',
                borderBottom: active ? '2px solid transparent' : 'none',
                background: active ? '#181818' : 'transparent',
                color: active ? '#fff' : '#aaa',
                fontSize: '13px',
                cursor: 'pointer',
                textTransform: 'capitalize',
              }}
            >
              {t}
            </button>
          );
        })}
      </div>

      {tab === 'performance' ? (
        <div class="app-split">
          <aside class="app-sidebar" style={{ width: '175px', background: '#202020' }}>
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
              <h3 style={{ margin: 0, fontWeight: 400 }}>{perfMetric === 'cpu' ? 'CPU' : 'Memory'}</h3>
              <span style={{ fontSize: '20px', fontWeight: 600, color: strokeColor }}>
                {hist[hist.length - 1]}%
              </span>
            </div>
            <svg viewBox="0 0 300 100" style={{ width: '100%', height: '200px', background: '#111', border: '1px solid #333' }}>
              {[20, 40, 60, 80].map((y) => (
                <line key={y} x1="0" y1={y} x2="300" y2={y} stroke="rgba(255,255,255,0.06)" stroke-width="0.6" />
              ))}
              {[60, 120, 180, 240].map((x) => (
                <line key={x} x1={x} y1="0" x2={x} y2="100" stroke="rgba(255,255,255,0.06)" stroke-width="0.6" />
              ))}
              <polygon fill={strokeColor} fill-opacity="0.18" points={fillPts} />
              <polyline fill="none" stroke={strokeColor} stroke-width="1.8" points={linePts} />
            </svg>
            <div style={{ display: 'flex', gap: '24px', fontSize: '12px', color: '#999' }}>
              <span>Cores: {navigator.hardwareConcurrency || 4}</span>
              <span>Active Windows: {state.windows.length}</span>
              <span>Services: {services.filter((s) => s.status === 'running').length}/{services.length} running</span>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div class="app-main" style={{ padding: 0 }}>
            <table class="os-table">
              <thead>
                <tr>
                  <th>Name</th>
                  {tab === 'details' && <th>PID</th>}
                  {tab === 'details' && <th>User name</th>}
                  <th>Status</th>
                  <th>CPU</th>
                  <th>Memory</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    class={selectedId === r.id ? 'selected' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedId(r.id)}
                    onDblClick={() => {
                      if (r.kind === 'window') windowStore.focusWindow(r.id);
                    }}
                  >
                    <td>
                      <i class={r.icon} style={{ marginRight: '10px', opacity: 0.85 }} />
                      {r.name}
                    </td>
                    {tab === 'details' && <td style={{ fontFamily: 'var(--font-mono)' }}>{r.pid}</td>}
                    {tab === 'details' && <td style={{ color: '#aaa' }}>{r.user}</td>}
                    <td style={{ color: r.status === 'Stopped' ? '#f87171' : '#ddd' }}>{r.status}</td>
                    <td>{r.cpu}</td>
                    <td>{r.mem}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', padding: '10px 14px', background: '#252526', borderTop: '1px solid #333' }}>
            <button type="button" class="os-btn" onClick={() => void killAll()}>
              Kill all
            </button>
            <button type="button" class="os-btn" disabled={!selectedRow} style={{ opacity: selectedRow ? 1 : 0.5 }} onClick={endSelected}>
              End task
            </button>
          </div>
        </>
      )}
    </div>
  );
}

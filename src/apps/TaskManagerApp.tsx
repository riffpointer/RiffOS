import { useEffect, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { eventBus } from '../core/eventBus';
import { serviceManager, type ServiceRecord } from '../core/serviceManager';
import { windowStore, useWindowStore } from '../core/windowStore';

export default function TaskManagerApp(_props: AppProps) {
  const state = useWindowStore();
  const [tab, setTab] = useState<'processes' | 'performance'>('processes');
  const [services, setServices] = useState<ServiceRecord[]>(() => serviceManager.list());
  const [cpuHist, setCpuHist] = useState<number[]>(() => Array(30).fill(12));
  const [memHist, setMemHist] = useState<number[]>(() => Array(30).fill(28));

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

  const toPoints = (arr: number[]) =>
    arr.map((v, i) => `${(i / (arr.length - 1)) * 300},${100 - v}`).join(' ');

  return (
    <div class="app-shell">
      <div class="app-toolbar">
        <button type="button" class={`os-btn ${tab === 'processes' ? 'primary' : ''}`} onClick={() => setTab('processes')}>
          Processes & Services
        </button>
        <button type="button" class={`os-btn ${tab === 'performance' ? 'primary' : ''}`} onClick={() => setTab('performance')}>
          Performance
        </button>
        <div style={{ flex: 1 }} />
        <button
          type="button"
          class="os-btn danger"
          onClick={() => {
            state.windows.forEach((w) => windowStore.closeWindow(w.id));
          }}
        >
          Close All Windows
        </button>
      </div>

      <div class="app-main">
        {tab === 'processes' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>Active Windows ({state.windows.length})</h3>
              <table class="os-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>State</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {state.windows.map((w) => (
                    <tr key={w.id}>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{w.id}</td>
                      <td>{w.title}</td>
                      <td style={{ color: 'var(--text-muted)' }}>{w.minimized ? 'Minimized' : 'Running'}</td>
                      <td style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" class="os-btn" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => windowStore.focusWindow(w.id)}>
                          Focus
                        </button>
                        <button type="button" class="os-btn danger" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => windowStore.closeWindow(w.id)}>
                          End Task
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '14px' }}>System Services ({services.length})</h3>
              <table class="os-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      <td style={{ color: s.status === 'running' ? '#4ade80' : '#f87171' }}>{s.status}</td>
                      <td style={{ display: 'flex', gap: '6px' }}>
                        {s.status === 'running' ? (
                          <>
                            <button type="button" class="os-btn" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => serviceManager.restart(s.id)}>
                              Restart
                            </button>
                            <button type="button" class="os-btn danger" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => serviceManager.stop(s.id)}>
                              Stop
                            </button>
                          </>
                        ) : (
                          <button type="button" class="os-btn primary" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => serviceManager.start(s.id)}>
                            Start
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                <strong>CPU Usage</strong>
                <span>{cpuHist[cpuHist.length - 1]}%</span>
              </div>
              <svg viewBox="0 0 300 100" style={{ width: '100%', height: '140px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px' }}>
                <polyline fill="none" stroke="#38bdf8" stroke-width="2" points={toPoints(cpuHist)} />
              </svg>
            </div>
            <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                <strong>Memory Usage</strong>
                <span>{memHist[memHist.length - 1]}%</span>
              </div>
              <svg viewBox="0 0 300 100" style={{ width: '100%', height: '140px', background: 'rgba(0,0,0,0.2)', borderRadius: '6px' }}>
                <polyline fill="none" stroke="#a855f7" stroke-width="2" points={toPoints(memHist)} />
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

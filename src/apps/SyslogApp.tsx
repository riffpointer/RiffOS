import { AppState } from '../shell/AppState';
import { useEffect, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { sysLog, type LogEntry, type LogSeverity } from '../core/sysLog';

const SEV_COLOR: Record<LogSeverity, string> = {
  info: '#38bdf8',
  warn: '#fbbf24',
  error: '#f87171',
  debug: '#94a3b8',
};

export default function SyslogApp(_props: AppProps) {
  const [logs, setLogs] = useState<readonly LogEntry[]>(() => sysLog.getAll());
  const [filter, setFilter] = useState<LogSeverity | 'all'>('all');

  useEffect(() => {
    return sysLog.subscribe((entries) => setLogs([...entries]));
  }, []);

  const visible = filter === 'all' ? logs : logs.filter((l) => l.severity === filter);

  return (
    <div class="app-shell">
      <div class="app-toolbar">
        <select
          class="os-input"
          style={{ width: 'auto' }}
          value={filter}
          onChange={(e) => setFilter((e.target as HTMLSelectElement).value as LogSeverity | 'all')}
        >
          <option value="all">All Severities</option>
          <option value="info">Info</option>
          <option value="warn">Warning</option>
          <option value="error">Error</option>
          <option value="debug">Debug</option>
        </select>
        <div style={{ flex: 1 }} />
        <button type="button" class="os-btn" disabled={!logs.length} onClick={() => sysLog.clear()}>
          <i class="hgi-stroke hgi-delete-02" /> Clear Log
        </button>
      </div>

      <div
        class="app-main"
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '12px',
          lineHeight: '1.6',
          background: '#0c0f14',
          color: '#e2e8f0',
        }}
      >
        {!visible.length && <AppState icon="hgi-stroke hgi-file-02" title={logs.length ? 'No matching events' : 'Log cleared'}
          detail={logs.length ? 'Choose another severity to see more events.' : 'New system events will appear here.'}>
          {logs.length > 0 && <button class="os-btn" onClick={() => setFilter('all')}>Show all events</button>}
        </AppState>}
        {visible.map((entry) => (
          <div key={entry.id}>
            <span style={{ color: '#64748b' }}>[{entry.timestamp}] </span>
            <span style={{ color: SEV_COLOR[entry.severity], fontWeight: 700 }}>
              [{entry.severity.toUpperCase()}]
            </span>{' '}
            <span>{entry.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { processManager } from '../core/processManager';
import { windowStore, useWindowStore } from '../core/windowStore';

export function SearchPanel() {
  const state = useWindowStore();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const apps = useMemo(() => {
    const all = appRegistry.getAll();
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.exe.toLowerCase().includes(q)
    );
  }, [query, state.searchOpen]);

  useEffect(() => {
    if (state.searchOpen) {
      setQuery('');
      setSelectedIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [state.searchOpen]);

  if (!state.searchOpen) return null;

  const launch = (id: string) => {
    windowStore.setPartial({ searchOpen: false });
    processManager.launchApp(id);
  };

  return (
    <>
      <div
        style={{ position: 'fixed', inset: 0, zIndex: 3099 }}
        onClick={() => windowStore.setPartial({ searchOpen: false })}
      />
      <div class="os-search-panel">
        <div style={{ padding: '10px 14px', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
          Applications
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 8px' }}>
          {apps.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
              No matching apps
            </div>
          ) : (
            apps.map((app, idx) => (
              <button
                key={app.id}
                type="button"
                class={`app-sidebar-item ${idx === selectedIdx ? 'active' : ''}`}
                style={{ width: '100%', padding: '9px 10px' }}
                onClick={() => launch(app.id)}
                onMouseEnter={() => setSelectedIdx(idx)}
              >
                <i class={app.icon} style={{ color: app.color, fontSize: '20px' }} />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                  <span>{app.name}</span>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 400 }}>
                    {app.description}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 12px',
            borderTop: '1px solid var(--border-color)',
            background: 'var(--bg-surface)',
          }}
        >
          <i class="ri-search-line" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            class="os-input"
            style={{ border: 'none', background: 'transparent', padding: '4px 0' }}
            placeholder="Type to search apps..."
            value={query}
            onInput={(e) => {
              setQuery((e.target as HTMLInputElement).value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(apps.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && apps[selectedIdx]) {
                e.preventDefault();
                launch(apps[selectedIdx].id);
              } else if (e.key === 'Escape') {
                windowStore.setPartial({ searchOpen: false });
              }
            }}
          />
        </div>
      </div>
    </>
  );
}

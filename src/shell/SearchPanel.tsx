import { AppState } from './AppState';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { processManager } from '../core/processManager';
import { tileHandlers } from '../core/tileEffect';
import { windowStore, useWindowStore } from '../core/windowStore';

function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 1;
  if (t.startsWith(q)) return 100 + q.length;
  if (t.includes(q)) return 50 + q.length;

  let qi = 0;
  let score = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      score += 10;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}

export function SearchPanel() {
  const state = useWindowStore();
  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const apps = useMemo(() => {
    const all = appRegistry.getAll();
    const q = query.trim();
    if (!q) return all;
    return all
      .map((app) => ({
        app,
        score: Math.max(fuzzyScore(q, app.name), fuzzyScore(q, app.exe)),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.app);
  }, [query, state.searchOpen]);

  useEffect(() => {
    if (state.searchOpen) {
      setQuery(state.searchText ?? '');
      if (state.searchText) windowStore.setPartial({ searchText: undefined });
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
        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: '40px', zIndex: 3499 }}
        onClick={() => windowStore.setPartial({ searchOpen: false })}
      />
      <div class="os-search-panel">
        <div style={{ padding: '14px 18px 8px', fontSize: '0.75rem', fontWeight: 600, color: 'rgba(255,255,255,0.65)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
          APPS
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 8px' }}>
          {apps.length === 0 ? (
            <AppState icon="ri-search-eye-line" title="No matching apps" detail="Try a shorter name or search by executable.">
              <button class="os-btn" onClick={() => { setQuery(''); inputRef.current?.focus(); }}>Clear search</button>
            </AppState>
          ) : (
            apps.map((app, idx) => (
              <button
                key={app.id}
                type="button"
                class={`app-sidebar-item win10-tile ${idx === selectedIdx ? 'active' : ''}`}
                style={{ width: '100%', padding: '10px 14px', borderRadius: 0, gap: '14px', color: '#fff' }}
                {...tileHandlers()}
                onClick={() => launch(app.id)}
                onMouseEnter={() => setSelectedIdx(idx)}
              >
                <i class={app.icon} style={{ color: app.color, fontSize: '1.15rem' }} />
                <span style={{ fontWeight: 400 }}>{app.name}</span>
              </button>
            ))
          )}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            margin: '8px 14px 14px',
            padding: '0 12px',
            gap: '10px',
            backgroundColor: focused ? '#ffffff' : 'rgba(255, 255, 255, 0.08)',
            border: `2px solid ${focused ? 'var(--accent)' : 'rgba(255, 255, 255, 0.14)'}`,
            color: focused ? '#111111' : '#ffffff',
          }}
        >
          <i class="ri-search-line" style={{ color: focused ? 'var(--accent)' : '#999' }} />
          <input
            ref={inputRef}
            type="text"
            style={{
              flex: 1,
              background: 'none',
              border: 'none',
              outline: 'none',
              padding: '9px 0',
              fontSize: '13px',
              color: focused ? '#111111' : '#ffffff',
            }}
            placeholder="Search RiffOS"
            value={query}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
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

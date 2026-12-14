import { useEffect, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { windowStore, useWindowStore } from '../core/windowStore';

export function Switcher() {
  const state = useWindowStore();
  const [idx, setIdx] = useState(0);

  const windows = [...state.windows].sort((a, b) => b.zIndex - a.zIndex);

  useEffect(() => {
    if (!state.switcherOpen) return;
    setIdx(windows.length > 1 ? 1 : 0);
  }, [state.switcherOpen]);

  useEffect(() => {
    if (!state.switcherOpen) return;
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        const chosen = windows[idx];
        windowStore.setPartial({ switcherOpen: false });
        if (chosen) windowStore.focusWindow(chosen.id);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault();
        setIdx((i) => (windows.length ? (i + 1) % windows.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = windows[idx];
        windowStore.setPartial({ switcherOpen: false });
        if (chosen) windowStore.focusWindow(chosen.id);
      } else if (e.key === 'Escape') {
        windowStore.setPartial({ switcherOpen: false });
      }
    };
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [state.switcherOpen, idx, windows.length]);

  if (!state.switcherOpen || windows.length === 0) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 8000,
        display: 'grid',
        placeItems: 'center',
        background: 'rgba(0, 0, 0, 0.35)',
        backdropFilter: 'blur(6px)',
      }}
      onClick={() => windowStore.setPartial({ switcherOpen: false })}
    >
      <div
        style={{
          display: 'flex',
          gap: '12px',
          padding: '16px',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--bg-elevated)',
          boxShadow: 'var(--shadow-window)',
          maxWidth: '90vw',
          overflowX: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {windows.map((win, i) => {
          const app = appRegistry.get(win.appId);
          return (
            <button
              key={win.id}
              type="button"
              onClick={() => {
                windowStore.setPartial({ switcherOpen: false });
                windowStore.focusWindow(win.id);
              }}
              style={{
                width: '150px',
                padding: '16px 12px',
                borderRadius: 'var(--radius-md)',
                border: i === idx ? '2px solid var(--accent)' : '1px solid var(--border-color)',
                background: i === idx ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
                cursor: 'pointer',
              }}
            >
              <i class={win.icon} style={{ fontSize: '34px', color: app?.color }} />
              <span style={{ fontSize: '12px', fontWeight: 600, textAlign: 'center' }}>{win.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

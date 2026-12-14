import { useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { windowStore, useWindowStore } from '../core/windowStore';

export function Taskbar() {
  const state = useWindowStore();
  const sysPopRef = useRef<HTMLDivElement>(null);
  const [ctxWinId, setCtxWinId] = useState<string | null>(null);
  const ctxWin = state.windows.find((w) => w.id === ctxWinId) ?? null;

  const openSysMenu = (e: MouseEvent, winId: string) => {
    e.preventDefault();
    setCtxWinId(winId);
    const pop = sysPopRef.current;
    if (!pop) return;
    pop.style.left = `${Math.min(e.clientX, window.innerWidth - 200)}px`;
    pop.style.top = 'auto';
    pop.style.bottom = '44px';
    if (!pop.matches(':popover-open')) pop.showPopover();
  };

  const closeSysMenu = () => {
    if (sysPopRef.current?.matches(':popover-open')) sysPopRef.current.hidePopover();
  };

  return (
    <>
      <nav class="os-taskbar" aria-label="Taskbar">
        <button
          type="button"
          class="os-taskbar-search"
          style={state.searchOpen ? { backgroundColor: 'rgba(255, 255, 255, 0.15)', color: '#fff' } : undefined}
          title="Search (Alt + S)"
          onClick={() => windowStore.setPartial({ searchOpen: !state.searchOpen })}
        >
          <i class="ri-search-line" />
        </button>

        {state.windows.map((win) => {
          const app = appRegistry.get(win.appId);
          const isActive = state.activeWindowId === win.id && !win.minimized;
          return (
            <button
              key={win.id}
              type="button"
              class={`os-taskbar-item ${isActive ? 'active' : ''}`}
              onClick={() => {
                if (isActive) windowStore.minimizeWindow(win.id);
                else windowStore.focusWindow(win.id);
              }}
              onContextMenu={(e) => openSysMenu(e, win.id)}
              title={win.title}
            >
              <i class={win.icon} style={{ color: app?.color, fontSize: '16px' }} />
              <span>{win.title}</span>
            </button>
          );
        })}
      </nav>

      <div ref={sysPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        {ctxWin && (
          <>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeSysMenu();
                windowStore.focusWindow(ctxWin.id);
              }}
            >
              <i class="ri-window-line" /> Restore
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeSysMenu();
                windowStore.minimizeWindow(ctxWin.id);
              }}
            >
              <i class="ri-subtract-line" /> Minimize
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeSysMenu();
                windowStore.toggleMaximize(ctxWin.id);
              }}
            >
              <i class="ri-checkbox-blank-line" /> {ctxWin.maximized ? 'Unmaximize' : 'Maximize'}
            </button>
            <div class="os-menu-sep" />
            <button
              type="button"
              class="os-menu-item danger"
              onClick={() => {
                closeSysMenu();
                windowStore.closeWindow(ctxWin.id);
              }}
            >
              <i class="ri-close-line" /> Close
            </button>
          </>
        )}
      </div>
    </>
  );
}

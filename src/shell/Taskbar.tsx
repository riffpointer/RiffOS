import { useRef, useState } from 'preact/hooks';
import { StartMenu } from './StartMenu';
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
        <StartMenu />
        <button
          type="button"
          class="os-taskbar-search search-box"
          style={state.searchOpen ? { backgroundColor: 'rgba(255, 255, 255, 0.15)', color: '#fff' } : undefined}
          title="Search (Alt + S)"
          onClick={() => windowStore.setPartial({ searchOpen: !state.searchOpen })}
        >
          <i class="ri-search-line" /><span>Search RiffOS</span>
        </button>

        <div class="os-running-apps">
        {state.windows.map((win) => {
          const app = appRegistry.get(win.appId);
          const isActive = state.activeWindowId === win.id && !win.minimized;
          return (
            <button
              key={win.id} data-task={win.id}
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
        </div>
        <button class="os-taskbar-search" title="Action Centre" onClick={() => windowStore.setPartial({
          actionCentreOpen: !state.actionCentreOpen, searchOpen: false,
        })}><i class="ri-chat-1-line" /></button>
        <button class="os-show-desktop" title="Show desktop" onClick={() => {
          const apps = state.windows.filter(w => !w.closing && !w.noControls);
          if (apps.some(w => !w.minimized)) apps.filter(w => !w.minimized).forEach(w => windowStore.minimizeWindow(w.id));
          else apps.sort((a, b) => a.zIndex - b.zIndex).forEach(w => windowStore.focusWindow(w.id));
        }} />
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
            {!ctxWin.noControls && <>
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
            </>}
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

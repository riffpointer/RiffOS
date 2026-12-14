import { appRegistry } from '../core/appRegistry';
import { windowStore, useWindowStore } from '../core/windowStore';

export function Taskbar() {
  const state = useWindowStore();

  return (
    <nav class="os-taskbar" aria-label="Taskbar">
      <button
        type="button"
        class="os-taskbar-search"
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
            onContextMenu={(e) => {
              e.preventDefault();
              windowStore.closeWindow(win.id);
            }}
            title={`${win.title} (Right-click to close)`}
          >
            <i class={win.icon} style={{ color: app?.color, fontSize: '16px' }} />
            <span>{win.title}</span>
          </button>
        );
      })}
    </nav>
  );
}

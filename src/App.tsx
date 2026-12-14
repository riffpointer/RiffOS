import { useEffect } from 'preact/hooks';
import { appRegistry, registerBuiltinApps } from './core/appRegistry';
import { processManager } from './core/processManager';
import { registry } from './core/registry';
import { sysLog } from './core/sysLog';
import { windowStore, useWindowStore } from './core/windowStore';
import { ActionCentre } from './shell/ActionCentre';
import { Desktop } from './shell/Desktop';
import { Dialogs } from './shell/Dialogs';
import { LockScreen } from './shell/LockScreen';
import { MenuBar } from './shell/MenuBar';
import { SearchPanel } from './shell/SearchPanel';
import { Switcher } from './shell/Switcher';
import { Taskbar } from './shell/Taskbar';
import { Toasts } from './shell/Toasts';
import { Window } from './shell/Window';

let booted = false;

function bootSystem() {
  if (booted) return;
  booted = true;

  sysLog.info('RiffOS 2.0 booting...');
  registerBuiltinApps();

  const theme = registry.get<string>('Software.GlitterOS.Personalization.Theme', 'dark');
  if (theme === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', theme);

  const accent = registry.get<string>('Software.GlitterOS.Personalization.AccentColor', '#0078d7');
  document.documentElement.style.setProperty('--accent', accent);

  const restore = registry.get<boolean>('Software.GlitterOS.System.RestoreSession', true);
  const session = registry.get<Array<{
    appId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    minimized?: boolean;
    maximized?: boolean;
    args?: unknown;
  }>>('Software.GlitterOS.WindowManager.Session', []);

  if (restore && Array.isArray(session) && session.length > 0) {
    for (const s of session) {
      if (!appRegistry.get(s.appId)) continue;
      const id = processManager.launchApp(s.appId, s.args);
      if (id) {
        windowStore.updateWindowRect(id, {
          x: s.x,
          y: s.y,
          width: s.width,
          height: s.height,
          maximized: !!s.maximized,
        });
        if (s.minimized) windowStore.minimizeWindow(id);
      }
    }
  } else {
    processManager.launchApp('cmd');
  }

  // Unlock smoothly after initial boot
  setTimeout(() => {
    windowStore.setPartial({ locked: false });
  }, 150);

  sysLog.info('RiffOS 2.0 ready.');
}

export function App() {
  const state = useWindowStore();

  useEffect(() => {
    bootSystem();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        windowStore.setPartial({ searchOpen: !windowStore.getState().searchOpen });
      } else if (e.altKey && e.key === 'F4') {
        e.preventDefault();
        const activeId = windowStore.getState().activeWindowId;
        if (activeId) windowStore.closeWindow(activeId);
      } else if (e.shiftKey && e.key === 'Tab') {
        const st = windowStore.getState();
        if (st.windows.length > 0 && !st.switcherOpen) {
          e.preventDefault();
          windowStore.setPartial({ switcherOpen: true });
        }
      } else if (e.key === 'Escape') {
        windowStore.setPartial({
          searchOpen: false,
          actionCentreOpen: false,
          switcherOpen: false,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filters: string[] = [];
  if (state.brightness < 100) filters.push(`brightness(${state.brightness / 100})`);
  if (state.nightMode) filters.push('sepia(0.28)');

  return (
    <div
      class={`os-root ${state.switcherOpen ? 'switching' : ''}`}
      style={{ filter: filters.length > 0 ? filters.join(' ') : undefined }}
    >
      <MenuBar />
      <Desktop />

      {state.windows.map((win) => (
        <Window key={win.id} win={win} isActive={win.id === state.activeWindowId} />
      ))}

      <Taskbar />
      <ActionCentre />
      <SearchPanel />
      <Switcher />
      <Toasts />
      <Dialogs />
      <LockScreen />
    </div>
  );
}

import { useEffect, useState } from 'preact/hooks';
import { registry } from './registry';
import { sysLog } from './sysLog';

export type SnapSide = 'none' | 'left' | 'right' | 'max';

export interface WindowInstance {
  id: string;
  appId: string;
  title: string;
  icon: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  snap: SnapSide;
  args?: unknown;
  restoreRect?: { x: number; y: number; width: number; height: number };
}

export interface MessageBoxRequest {
  id: string;
  title: string;
  message: string;
  icon?: string;
  buttons?: 'ok' | 'yesno' | 'yesnocancel';
  resolve: (result: 'ok' | 'yes' | 'no' | 'cancel') => void;
}

export interface InputDialogRequest {
  id: string;
  title: string;
  prompt: string;
  defaultValue?: string;
  resolve: (result: string | null) => void;
}

export interface FileDialogRequest {
  id: string;
  mode: 'open' | 'save';
  title?: string;
  initialDir?: string;
  defaultFileName?: string;
  resolve: (path: string | null) => void;
}

export interface PropertiesDialogRequest {
  path: string;
}

export interface OpenWithDialogRequest {
  path: string;
}

export interface ShellState {
  windows: WindowInstance[];
  activeWindowId: string | null;
  locked: boolean;
  sleeping: boolean;
  actionCentreOpen: boolean;
  searchOpen: boolean;
  switcherOpen: boolean;
  aboutOpen: boolean;
  nightMode: boolean;
  batterySaver: boolean;
  brightness: number;
  volume: number;
  muted: boolean;
  wallpaper: string;
  lockWallpaper: string;
  messageBox: MessageBoxRequest | null;
  inputDialog: InputDialogRequest | null;
  fileDialog: FileDialogRequest | null;
  propertiesDialog: PropertiesDialogRequest | null;
  openWithDialog: OpenWithDialogRequest | null;
}

type Listener = () => void;

class WindowStore {
  private state: ShellState = {
    windows: [],
    activeWindowId: null,
    locked: true,
    sleeping: false,
    actionCentreOpen: false,
    searchOpen: false,
    switcherOpen: false,
    aboutOpen: false,
    nightMode: false,
    batterySaver: false,
    brightness: 100,
    volume: 75,
    muted: false,
    wallpaper: registry.get('Software.GlitterOS.Personalization.Wallpaper', 'res/wallpaper.svg'),
    lockWallpaper: registry.get('Software.GlitterOS.Personalization.LockScreenWallpaper', ''),
    messageBox: null,
    inputDialog: null,
    fileDialog: null,
    propertiesDialog: null,
    openWithDialog: null,
  };

  private listeners = new Set<Listener>();
  private nextZ = 100;
  private nextWinId = 1;

  getState(): ShellState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(saveSession = false): void {
    this.state = { ...this.state };
    if (saveSession) this.persistSession();
    for (const fn of this.listeners) fn();
  }

  private persistSession(): void {
    if (!registry.get('Software.GlitterOS.System.RestoreSession', true)) return;
    const session = this.state.windows.map((w) => ({
      appId: w.appId,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height,
      zIndex: w.zIndex,
      minimized: w.minimized,
      maximized: w.maximized,
      args: w.args,
    }));
    registry.set('Software.GlitterOS.WindowManager.Session', session);
  }

  setPartial(patch: Partial<ShellState>): void {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  openWindow(opts: {
    appId: string;
    title: string;
    icon: string;
    width?: number;
    height?: number;
    args?: unknown;
  }): string {
    const id = `win-${this.nextWinId++}`;
    const count = this.state.windows.length;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    const w = Math.min(opts.width ?? 760, vw - 24);
    const h = Math.min(opts.height ?? 520, vh - 96);
    const x = Math.max(12, Math.round((vw - w) / 2 + (count % 5) * 24 - 48));
    const y = Math.max(44, Math.round((vh - h) / 2 + (count % 5) * 20 - 30));

    const win: WindowInstance = {
      id,
      appId: opts.appId,
      title: opts.title,
      icon: opts.icon,
      x,
      y,
      width: w,
      height: h,
      zIndex: ++this.nextZ,
      minimized: false,
      maximized: false,
      snap: 'none',
      args: opts.args,
    };

    this.state.windows = [...this.state.windows, win];
    this.state.activeWindowId = id;
    this.state.searchOpen = false;
    this.state.actionCentreOpen = false;
    sysLog.info(`WindowManager: Opened ${opts.title} (${id})`);
    this.emit(true);
    return id;
  }

  focusWindow(id: string): void {
    const win = this.state.windows.find((w) => w.id === id);
    if (!win) return;
    this.state.windows = this.state.windows.map((w) =>
      w.id === id ? { ...w, minimized: false, zIndex: ++this.nextZ } : w
    );
    this.state.activeWindowId = id;
    this.emit(true);
  }

  minimizeWindow(id: string): void {
    this.state.windows = this.state.windows.map((w) =>
      w.id === id ? { ...w, minimized: true } : w
    );
    if (this.state.activeWindowId === id) {
      const visible = this.state.windows
        .filter((w) => !w.minimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      this.state.activeWindowId = visible[0]?.id ?? null;
    }
    this.emit(true);
  }

  toggleMaximize(id: string): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.state.windows = this.state.windows.map((w) => {
      if (w.id !== id) return w;
      if (w.maximized || w.snap !== 'none') {
        const r = w.restoreRect ?? { x: 80, y: 60, width: 760, height: 520 };
        return { ...w, ...r, maximized: false, snap: 'none', restoreRect: undefined };
      }
      return {
        ...w,
        restoreRect: { x: w.x, y: w.y, width: w.width, height: w.height },
        x: 0,
        y: 36,
        width: vw,
        height: vh - 36 - 40,
        maximized: true,
        snap: 'max',
      };
    });
    this.focusWindow(id);
  }

  snapWindow(id: string, side: SnapSide): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (side === 'max') {
      this.toggleMaximize(id);
      return;
    }
    this.state.windows = this.state.windows.map((w) => {
      if (w.id !== id) return w;
      if (side === 'none') {
        const r = w.restoreRect ?? { x: w.x, y: w.y, width: w.width, height: w.height };
        return { ...w, ...r, maximized: false, snap: 'none', restoreRect: undefined };
      }
      const restoreRect = w.restoreRect ?? { x: w.x, y: w.y, width: w.width, height: w.height };
      return {
        ...w,
        restoreRect,
        x: side === 'left' ? 0 : Math.floor(vw / 2),
        y: 36,
        width: Math.floor(vw / 2),
        height: vh - 36 - 40,
        maximized: false,
        snap: side,
      };
    });
    this.emit(true);
  }

  updateWindowRect(id: string, rect: Partial<Pick<WindowInstance, 'x' | 'y' | 'width' | 'height' | 'maximized' | 'snap' | 'restoreRect'>>): void {
    this.state.windows = this.state.windows.map((w) => (w.id === id ? { ...w, ...rect } : w));
    this.emit(true);
  }

  setWindowTitle(id: string, title: string): void {
    this.state.windows = this.state.windows.map((w) => (w.id === id ? { ...w, title } : w));
    this.emit(false);
  }

  closeWindow(id: string): void {
    this.state.windows = this.state.windows.filter((w) => w.id !== id);
    if (this.state.activeWindowId === id) {
      const visible = this.state.windows
        .filter((w) => !w.minimized)
        .sort((a, b) => b.zIndex - a.zIndex);
      this.state.activeWindowId = visible[0]?.id ?? null;
    }
    this.emit(true);
  }

  closeAllForApp(appId: string): void {
    this.state.windows = this.state.windows.filter((w) => w.appId !== appId);
    const visible = this.state.windows
      .filter((w) => !w.minimized)
      .sort((a, b) => b.zIndex - a.zIndex);
    this.state.activeWindowId = visible[0]?.id ?? null;
    this.emit(true);
  }

  messageBox(
    title: string,
    message: string,
    opts?: { icon?: string; buttons?: 'ok' | 'yesno' | 'yesnocancel' }
  ): Promise<'ok' | 'yes' | 'no' | 'cancel'> {
    return new Promise((resolve) => {
      this.state.messageBox = {
        id: `msg-${Date.now()}`,
        title,
        message,
        icon: opts?.icon,
        buttons: opts?.buttons ?? 'ok',
        resolve: (res) => {
          this.state.messageBox = null;
          this.emit(false);
          resolve(res);
        },
      };
      this.emit(false);
    });
  }

  inputDialog(title: string, prompt: string, defaultValue = ''): Promise<string | null> {
    return new Promise((resolve) => {
      this.state.inputDialog = {
        id: `inp-${Date.now()}`,
        title,
        prompt,
        defaultValue,
        resolve: (val) => {
          this.state.inputDialog = null;
          this.emit(false);
          resolve(val);
        },
      };
      this.emit(false);
    });
  }

  showFileDialog(opts: {
    mode: 'open' | 'save';
    title?: string;
    initialDir?: string;
    defaultFileName?: string;
  }): Promise<string | null> {
    return new Promise((resolve) => {
      this.state.fileDialog = {
        id: `fd-${Date.now()}`,
        ...opts,
        resolve: (path) => {
          this.state.fileDialog = null;
          this.emit(false);
          resolve(path);
        },
      };
      this.emit(false);
    });
  }

  showProperties(path: string): void {
    this.state.propertiesDialog = { path };
    this.emit(false);
  }

  closeProperties(): void {
    this.state.propertiesDialog = null;
    this.emit(false);
  }

  showOpenWith(path: string): void {
    this.state.openWithDialog = { path };
    this.emit(false);
  }

  closeOpenWith(): void {
    this.state.openWithDialog = null;
    this.emit(false);
  }

  setWallpaper(url: string, target: 'home' | 'lock' = 'home'): void {
    if (target === 'lock') {
      registry.set('Software.GlitterOS.Personalization.LockScreenWallpaper', url);
      this.state.lockWallpaper = url;
    } else {
      registry.set('Software.GlitterOS.Personalization.Wallpaper', url);
      this.state.wallpaper = url;
    }
    this.emit(false);
  }
}

export const windowStore = new WindowStore();

export function useWindowStore(): ShellState {
  const [state, setState] = useState<ShellState>(() => windowStore.getState());
  useEffect(() => windowStore.subscribe(() => setState(windowStore.getState())), []);
  return state;
}

import { useEffect, useState } from 'preact/hooks';
import { registry } from './registry';
import { sysLog } from './sysLog';

import desktopImage from '../../res/wall.webp';
import alternateImage from '../../res/wall.png';

export function wallpaperUrl(value: string) {
  if (!value || value === 'res/wall.webp') return desktopImage;
  return value === 'res/wall.png' ? alternateImage : value;
}

export type SnapSide = 'none' | 'left' | 'right' | 'max';

export interface WindowOptions {
  noControls?: boolean;
  noResize?: boolean;
  parentId?: string;
  modal?: boolean;
  content?: HTMLElement;
  footer?: string;
  onClose?: (() => boolean | void) | null;
  appMenu?: {label: string; action: () => void}[];
  preferencesProvider?: () => void;
}

export interface WindowInstance extends WindowOptions {
  closing?: boolean;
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
  searchText?: string;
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

function fitWindow(win: WindowInstance): WindowInstance {
  const vw = innerWidth, available = Math.max(0, innerHeight - 76);
  const full = win.maximized || win.snap === 'max';
  const half = !full && win.snap !== 'none';
  const width = full ? vw : half ? Math.floor(vw / 2) : Math.min(vw, Math.max(200, win.width));
  const height = full || half ? available : Math.min(available, Math.max(100, win.height));
  const x = full || half ? (win.snap === 'right' ? vw - width : 0) : Math.max(0, Math.min(win.x, vw - width));
  const y = full || half ? 36 : Math.max(36, Math.min(win.y, available + 36 - height));
  return { ...win, x, y, width, height };
}

class WindowStore {
  constructor() {
    window.addEventListener('resize', () => this.emit());
  }

  configure(id: string, options: WindowOptions): void {
    this.state.windows = this.state.windows.map(w => w.id === id ? {...w, ...options} : w);
    this.emit();
  }

  private blocked(id: string): boolean {
    const child = this.state.windows.find(w => w.modal && w.parentId === id && !w.closing);
    if (!child) return false;
    this.focusWindow(child.id);
    const el = document.getElementById(child.id);
    el?.classList.add('modal-flash');
    setTimeout(() => el?.classList.remove('modal-flash'), 150);
    return true;
  }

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
    wallpaper: registry.get('Software.GlitterOS.Personalization.Wallpaper', 'res/wall.webp'),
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
    this.state = { ...this.state, windows: this.state.windows.map(fitWindow) };
    if (saveSession) this.persistSession();
    if (saveSession) requestAnimationFrame(() => window.dispatchEvent(new Event('gos-window-changed')));
    for (const fn of this.listeners) fn();
  }

  persistSession(): void {
    if (!registry.get('Software.GlitterOS.System.RestoreSession', true)) return;
    const session = this.state.windows.filter(w => !w.content && !w.closing).map((w) => ({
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

  openWindow(opts: WindowOptions & {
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
    const x = opts.parentId ? (vw - w) / 2 : 100 + (count % 8) * 20;
    const y = opts.parentId ? (vh - h) / 2 : 50 + (count % 8) * 20;

    const win: WindowInstance = {
      ...opts,
      id,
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
    if (!win || win.closing || this.blocked(id)) return;
    this.state.windows = this.state.windows.map((w) =>
      w.id === id ? { ...w, minimized: false, zIndex: ++this.nextZ } : w
    );
    this.state.activeWindowId = id;
    this.emit(true);
  }

  minimizeWindow(id: string): void {
    if (this.blocked(id) || this.state.windows.find(w => w.id === id)?.noControls) return;
    this.state.windows = this.state.windows.map((w) =>
      w.id === id ? { ...w, minimized: true } : w
    );
    if (this.state.activeWindowId === id) {
      const visible = this.state.windows
        .filter((w) => !w.minimized && !w.closing)
        .sort((a, b) => b.zIndex - a.zIndex);
      this.state.activeWindowId = visible[0]?.id ?? null;
    }
    this.emit(true);
  }

  toggleMaximize(id: string): void {
    if (this.blocked(id) || this.state.windows.find(w => w.id === id)?.noControls) return;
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
    if (this.blocked(id) || this.state.windows.find(w => w.id === id)?.noControls) return;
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
    this.emit();
  }

  setWindowTitle(id: string, title: string): void {
    this.state.windows = this.state.windows.map((w) => (w.id === id ? { ...w, title } : w));
    this.emit(false);
  }

  closeWindow(id: string): void {
    const win = this.state.windows.find(w => w.id === id);
    if (!win || win.closing || this.blocked(id) || win.onClose?.() === false) return;
    this.state.windows = this.state.windows.map(w => w.id === id ? {...w, closing: true} : w);
    this.emit(true);
    setTimeout(() => this.finishClose(id), 200);
  }

  private finishClose(id: string): void {
    this.state.windows = this.state.windows.filter((w) => w.id !== id);
    if (this.state.activeWindowId === id) {
      const visible = this.state.windows
        .filter((w) => !w.minimized && !w.closing)
        .sort((a, b) => b.zIndex - a.zIndex);
      this.state.activeWindowId = visible[0]?.id ?? null;
    }
    this.emit(true);
  }

  closeAllForApp(appId: string): void {
    for (const w of this.state.windows.slice().reverse()) {
      if (w.appId === appId) this.closeWindow(w.id);
    }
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

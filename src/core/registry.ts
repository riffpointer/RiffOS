import { eventBus } from './eventBus';
import { sysLog } from './sysLog';

const STORAGE_KEY = 'gos_registry';

type RegistryTree = Record<string, unknown>;

const DEFAULT_REGISTRY: RegistryTree = {
  Software: {
    GlitterOS: {
      Personalization: {
        Wallpaper: 'res/wall.webp',
        LockScreenWallpaper: '',
        ShowSplash: false,
        Theme: 'dark',
        AccentColor: '#0078d7',
      },
      System: {
        RestoreSession: true,
      },
      WindowManager: {
        WindowSnapping: true,
        Session: [],
      },
      Cmd: {
        CurrentDirectory: 'C:\\Users\\User',
        History: [],
        Aliases: {},
      },
      Explorer: {
        QuickAccess: [
          'C:\\Users',
          'C:\\Users\\User\\Desktop',
          'C:\\Users\\User\\Documents',
          'C:\\Users\\User\\Downloads',
          'C:\\Users\\User\\Pictures',
          'C:\\Recycle Bin',
        ],
        Defaults: {
          Extensions: {
            txt: 'notepad',
            md: 'notepad',
            smc: 'cmd',
            html: 'edit',
            json: 'notepad',
            log: 'syslog',
          },
        },
      },
      Assistant: {
        Model: 'gemini-2.5-flash',
      },
    },
  },
};

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function isPlainObject(val: unknown): val is RegistryTree {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

class RegistryService {
  private data: RegistryTree;

  constructor() {
    this.data = this.load();
  }

  private load(): RegistryTree {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isPlainObject(parsed)) {
          const merged = this.mergeDefaults(parsed, deepClone(DEFAULT_REGISTRY));
          const p = (merged.Software as RegistryTree)?.GlitterOS as RegistryTree | undefined;
          const pers = p?.Personalization as RegistryTree | undefined;
          if (pers?.Wallpaper === 'res/default.svg' || pers?.Wallpaper === 'res/wallpaper.svg') {
            pers.Wallpaper = 'res/wall.webp';
          }
          return merged;
        }
      }
    } catch (err) {
      sysLog.warn(`Registry: Failed to parse stored registry, resetting defaults. ${String(err)}`);
    }
    const fresh = deepClone(DEFAULT_REGISTRY);
    this.save(fresh);
    return fresh;
  }

  private mergeDefaults(target: RegistryTree, defaults: RegistryTree): RegistryTree {
    for (const key of Object.keys(defaults)) {
      if (!(key in target)) {
        target[key] = defaults[key];
      } else if (isPlainObject(target[key]) && isPlainObject(defaults[key])) {
        this.mergeDefaults(target[key] as RegistryTree, defaults[key] as RegistryTree);
      }
    }
    return target;
  }

  private save(tree: RegistryTree = this.data): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tree));
    } catch (err) {
      sysLog.error(`Registry: Save failed: ${String(err)}`);
    }
  }

  get<T = unknown>(path: string, defaultVal?: T): T {
    const parts = path.split('.').filter(Boolean);
    let curr: unknown = this.data;
    for (const part of parts) {
      if (!isPlainObject(curr) || !(part in curr)) {
        return defaultVal as T;
      }
      curr = curr[part];
    }
    return (curr === undefined ? defaultVal : curr) as T;
  }

  set(path: string, value: unknown): void {
    const parts = path.split('.').filter(Boolean);
    if (parts.length === 0) return;

    let curr: RegistryTree = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!isPlainObject(curr[part])) {
        curr[part] = {};
      }
      curr = curr[part] as RegistryTree;
    }
    curr[parts[parts.length - 1]] = value;
    this.save();
    eventBus.publish('registry:set', { path, value });
  }

  delete(path: string): boolean {
    const parts = path.split('.').filter(Boolean);
    if (parts.length === 0) return false;

    let curr: unknown = this.data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!isPlainObject(curr)) return false;
      curr = curr[parts[i]];
    }
    if (!isPlainObject(curr)) return false;
    const leaf = parts[parts.length - 1];
    if (!(leaf in curr)) return false;
    delete curr[leaf];
    this.save();
    eventBus.publish('registry:delete', { path });
    return true;
  }

  getAll(): RegistryTree {
    return this.data;
  }
}

export const registry = new RegistryService();

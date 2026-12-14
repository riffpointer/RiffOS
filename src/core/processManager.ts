import { appRegistry } from './appRegistry';
import { fs, VirtualFileSystem } from './fileSystem';
import { registry } from './registry';
import { sysLog } from './sysLog';
import { windowStore } from './windowStore';

class ProcessManager {
  launchApp(appId: string, args?: unknown): string | null {
    const app = appRegistry.get(appId);
    if (!app) {
      sysLog.error(`ProcessManager: App "${appId}" not found.`);
      return windowStore.openWindow({
        appId, title: 'App unavailable', icon: 'hgi-stroke hgi-grid-view', width: 440, height: 320,
      });
    }
    return windowStore.openWindow({
      appId: app.id,
      title: app.name,
      icon: app.icon,
      width: app.defaultWidth,
      height: app.defaultHeight,
      args,
    });
  }

  run(path: string, args?: unknown): string | null {
    const norm = fs.normalizePath(path);
    const stat = fs.stat(norm);
    if (!stat) {
      sysLog.warn(`ProcessManager: File not found: ${norm}`);
      return null;
    }

    if (stat.type === 'dir') {
      return this.launchApp('filemanager', { path: norm });
    }

    const appIdAttr = fs.getattr(norm, 'appId');
    if (typeof appIdAttr === 'string') {
      return this.launchApp(appIdAttr, args);
    }

    const ext = VirtualFileSystem.extName(norm);
    if (ext) {
      const defaultAppId = registry.get<string>(`Software.GlitterOS.Explorer.Defaults.Extensions.${ext}`);
      if (defaultAppId && appRegistry.get(defaultAppId)) {
        return this.launchApp(defaultAppId, { filePath: norm, ...(typeof args === 'object' && args ? args : {}) });
      }
      const candidates = appRegistry.getAppsForExt(ext);
      if (candidates.length > 0) {
        return this.launchApp(candidates[0].id, { filePath: norm });
      }
    }

    return this.launchApp('notepad', { filePath: norm });
  }

  showOpenWith(path: string): void {
    windowStore.showOpenWith(path);
  }
}

export const processManager = new ProcessManager();

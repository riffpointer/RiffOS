import { appRegistry, type AppDefinition } from './appRegistry';
import { processManager } from './processManager';
import { serviceManager, type ServiceRecord } from './serviceManager';
import { windowStore } from './windowStore';

function executable(app: AppDefinition) {
  return {
    ...app,
    supportedExtensions: app.extensions ?? [],
    launch: (filePath?: string) => processManager.launchApp(app.id, filePath ? { filePath } : undefined),
  };
}

export const AppRegistry = {
  get(id: string) {
    const app = appRegistry.get(id);
    return app && executable(app);
  },
  getAll: () => appRegistry.getAll().map(executable),
  getAppsForExt: (ext: string) => appRegistry.getAppsForExt(ext).map(executable),
  unregister(id: string) {
    if (!appRegistry.unregister(id)) return false;
    windowStore.setPartial({});
    return true;
  },
};

function service(svc: ServiceRecord) {
  return { ...svc, pid: 'service-' + svc.id, running: svc.status === 'running' };
}

export const ServiceManager = {
  list: () => serviceManager.list().map(service),
  get(id: string) {
    const svc = serviceManager.get(id);
    return svc && service(svc);
  },
  start: (id: string) => serviceManager.start(id),
  restart: (id: string) => serviceManager.restart(id),
  kill: (id: string) => serviceManager.stop(id),
};

export const SystemExec = {
  run(path: string, args?: string) {
    return processManager.run(path, args) ? { ok: true } : { error: 'App not installed' };
  },
};

export const launchCommandPrompt = (cmd: string) => processManager.launchApp('cmd', cmd);
export const launchFileManager = (path: string) => processManager.launchApp('filemanager', { path });
export const launchNotepad = (filePath: string) => processManager.launchApp('notepad', { filePath });
export const launchPropertiesDialog = (path: string) => windowStore.showProperties(path);
export const showOpenWithDialog = (path: string) => windowStore.showOpenWith(path);
export const setWallpaper = (url: string, target: 'home' | 'lock' = 'home') => windowStore.setWallpaper(url, target);
export const systemSleep = () => windowStore.setPartial({ sleeping: true });
export const lockScreen = () => windowStore.setPartial({ locked: true });
export const aboutGlitterOS = () => windowStore.setPartial({ aboutOpen: true });
export const getFullIcon = (name = 'hgi-stroke hgi-browser') => /^(bi|ri)-/.test(name) ? name : 'bi-' + name;
export const truncateFilename = (name: string, limit: number) =>
  name.length > limit ? name.slice(0, limit - 3) + '...' : name;

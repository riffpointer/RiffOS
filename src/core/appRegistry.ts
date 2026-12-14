import type { ComponentType } from 'preact';
import { fs } from './fileSystem';
import { sysLog } from './sysLog';

export interface AppProps {
  winId: string;
  args?: unknown;
}

export interface AppDefinition {
  id: string;
  name: string;
  exe: string;
  icon: string;
  color: string;
  description: string;
  desktopShortcut: boolean;
  extensions?: string[];
  defaultWidth?: number;
  defaultHeight?: number;
  loader: () => Promise<{ default: ComponentType<AppProps> }>;
}

class AppRegistryService {
  private apps = new Map<string, AppDefinition>();
  private uninstalled = new Set<string>();

  register(app: AppDefinition): void {
    this.apps.set(app.id, app);
    this.uninstalled.delete(app.id);
    const exePath = `C:\\RiffOS\\System\\${app.exe}`;
    if (!fs.exists(exePath)) {
      fs.write(exePath, '[RiffOS System Executable]');
      fs.setattr(exePath, 'appId', app.id);
    }
    sysLog.debug(`AppRegistry: Registered "${app.name}" (${app.id})`);
  }

  unregister(id: string): boolean {
    const app = this.apps.get(id);
    if (!app) return false;
    this.apps.delete(id);
    this.uninstalled.add(id);
    return true;
  }

  get(id: string): AppDefinition | undefined {
    return this.apps.get(id);
  }

  getAll(): AppDefinition[] {
    return Array.from(this.apps.values());
  }

  getDesktopApps(): AppDefinition[] {
    return this.getAll().filter((a) => a.desktopShortcut);
  }

  getAppsForExt(ext: string): AppDefinition[] {
    const clean = ext.replace(/^\./, '').toLowerCase();
    return this.getAll().filter((a) => a.extensions?.includes(clean));
  }
}

export const appRegistry = new AppRegistryService();

export function registerBuiltinApps(): void {
  const defs: AppDefinition[] = [
    {
      id: 'cmd',
      name: 'Command Prompt',
      exe: 'cmd.exe',
      icon: 'ri-terminal-box-line',
      color: '#ffffff',
      description: 'Terminal with DOS commands and SMC script execution.',
      desktopShortcut: true,
      extensions: ['smc'],
      defaultWidth: 740,
      defaultHeight: 480,
      loader: () => import('../apps/CmdApp'),
    },
    {
      id: 'filemanager',
      name: 'File Explorer',
      exe: 'explorer.exe',
      icon: 'ri-folder-open-line',
      color: '#ffffff',
      description: 'Browse files, folders, and Quick Access.',
      desktopShortcut: true,
      defaultWidth: 820,
      defaultHeight: 500,
      loader: () => import('../apps/FileManagerApp'),
    },
    {
      id: 'notepad',
      name: 'Notepad',
      exe: 'notepad.exe',
      icon: 'ri-file-text-line',
      color: '#ffffff',
      description: 'Lightweight text & code editor with syntax highlighting.',
      desktopShortcut: true,
      extensions: ['txt', 'md', 'json', 'smc', 'html', 'log'],
      defaultWidth: 700,
      defaultHeight: 480,
      loader: () => import('../apps/NotepadApp'),
    },
    {
      id: 'edit',
      name: 'Editor',
      exe: 'edit.exe',
      icon: 'ri-edit-box-line',
      color: '#ffffff',
      description: 'Classic blue-screen MS-DOS style text editor.',
      desktopShortcut: false,
      extensions: ['txt', 'smc', 'html', 'md'],
      defaultWidth: 760,
      defaultHeight: 500,
      loader: () => import('../apps/EditApp'),
    },
    {
      id: 'widgetgallery',
      name: 'Widget Gallery',
      exe: 'widgetgallery.exe',
      icon: 'ri-magic-line',
      color: '#ffffff',
      description: 'Interactive showcase of RiffOS UI controls.',
      desktopShortcut: true,
      defaultWidth: 520,
      defaultHeight: 520,
      loader: () => import('../apps/WelcomeApp'),
    },
    {
      id: 'controlpanel',
      name: 'Control Panel',
      exe: 'control.exe',
      icon: 'ri-settings-3-line',
      color: '#ffffff',
      description: 'Personalization, system settings, and default apps.',
      desktopShortcut: true,
      defaultWidth: 820,
      defaultHeight: 520,
      loader: () => import('../apps/ControlPanelApp'),
    },
    {
      id: 'taskmanager',
      name: 'Task Manager',
      exe: 'taskmgr.exe',
      icon: 'ri-dashboard-line',
      color: '#ffffff',
      description: 'Monitor running windows, services, and performance.',
      desktopShortcut: true,
      defaultWidth: 720,
      defaultHeight: 460,
      loader: () => import('../apps/TaskManagerApp'),
    },
    {
      id: 'regedit',
      name: 'Registry Editor',
      exe: 'regedit.exe',
      icon: 'ri-database-2-line',
      color: '#ffffff',
      description: 'Inspect and edit RiffOS registry keys and values.',
      desktopShortcut: true,
      defaultWidth: 800,
      defaultHeight: 500,
      loader: () => import('../apps/RegeditApp'),
    },
    {
      id: 'assistant',
      name: 'Assistant',
      exe: 'assistant.exe',
      icon: 'ri-sparkling-fill',
      color: '#ffffff',
      description: 'Gemini-powered AI companion with OS control.',
      desktopShortcut: true,
      defaultWidth: 780,
      defaultHeight: 560,
      loader: () => import('../apps/AssistantApp'),
    },
    {
      id: 'syslog',
      name: 'System Log',
      exe: 'syslog.exe',
      icon: 'ri-file-code-line',
      color: '#ffffff',
      description: 'Real-time kernel and service event log viewer.',
      desktopShortcut: true,
      extensions: ['log'],
      defaultWidth: 700,
      defaultHeight: 450,
      loader: () => import('../apps/SyslogApp'),
    },
  ];

  for (const def of defs) appRegistry.register(def);
}

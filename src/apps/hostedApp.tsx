import { useLayoutEffect, useRef } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { windowStore, type WindowOptions, type MessageBoxRequest } from '../core/windowStore';

type DialogOptions = Pick<MessageBoxRequest, 'buttons' | 'icon'> & {
  onYes?: () => void;
  onNo?: () => void;
  onOk?: () => void;
  onCancel?: () => void;
};

function handle(id: string, element: HTMLElement) {
  const current = () => windowStore.getState().windows.find(w => w.id === id);
  return {
    id, element,
    get title() { return current()?.title; },
    get onClose() { return current()?.onClose; },
    set onClose(onClose: WindowOptions['onClose']) { windowStore.configure(id, { onClose }); },
    set appMenu(appMenu: WindowOptions['appMenu']) { windowStore.configure(id, { appMenu }); },
    set preferencesProvider(preferencesProvider: WindowOptions['preferencesProvider']) {
      windowStore.configure(id, { preferencesProvider });
    },
  };
}

// Each lazy component owns one DOM subtree. Subsequent window requests belong to that instance.
function createHost(winId: string, mount: HTMLElement) {
  let mounted = false;
  return {
    get windows() {
      return windowStore.getState().windows.flatMap(w => {
        const element = document.getElementById(w.id);
        return element && !w.closing ? [handle(w.id, element)] : [];
      });
    },
    createWindow(title: string, content: HTMLElement, options: WindowOptions & {
      icon?: string; width?: number; height?: number;
    }) {
      if (!mounted) {
        mounted = true;
        mount.replaceChildren(content);
        windowStore.configure(winId, {
          onClose: options.onClose, noResize: options.noResize, noControls: options.noControls,
          footer: options.footer,
        });
        windowStore.setWindowTitle(winId, title);
        return handle(winId, mount.closest<HTMLElement>('.os-window')!);
      }
      const id = windowStore.openWindow({
        ...options, appId: 'dialog', title, content, parentId: winId,
        icon: options.icon ?? 'hgi-stroke hgi-browser',
      });
      return handle(id, content);
    },
    async messageBox(title: string, message: string, opts: DialogOptions = {}) {
      const answer = await windowStore.messageBox(title, message, opts);
      ({ yes: opts.onYes, no: opts.onNo, ok: opts.onOk, cancel: opts.onCancel })[answer]?.();
      return answer;
    },
    closeWindow: (id: string) => windowStore.closeWindow(id),
    focusWindow: (id: string) => windowStore.focusWindow(id),
    saveSession: () => windowStore.persistSession(),
  };
}

type Host = ReturnType<typeof createHost>;

export function hostedApp(start: (host: Host, args: unknown) => void) {
  return function HostedApp({ winId, args }: AppProps) {
    const mount = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
      const root = mount.current!;
      start(createHost(winId, root), args);
      return () => {
        root.querySelectorAll<HTMLElement & { _cleanup?: () => void }>('.gos-app-menubar')
          .forEach(bar => bar._cleanup?.());
        root.replaceChildren();
      };
    }, [winId]);
    return <div ref={mount} class="os-app-host" />;
  };
}

export function appPath(args: unknown) {
  if (typeof args === 'string') return args;
  const opts = args as { path?: string; filePath?: string } | undefined;
  return opts?.filePath ?? opts?.path;
}

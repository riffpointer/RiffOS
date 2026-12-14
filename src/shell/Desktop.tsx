import { useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { processManager } from '../core/processManager';
import { windowStore, useWindowStore } from '../core/windowStore';

export function Desktop() {
  const state = useWindowStore();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const ctxPopRef = useRef<HTMLDivElement>(null);
  const [ctxAppId, setCtxAppId] = useState<string | null>(null);
  const desktopApps = appRegistry.getDesktopApps();

  const onDesktopPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('.os-desktop-icon')) return;
    if (e.button !== 0) return;

    setSelected(new Set());
    const startX = e.clientX;
    const startY = e.clientY;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      const x = Math.min(startX, ev.clientX);
      const y = Math.min(startY, ev.clientY);
      const w = Math.abs(ev.clientX - startX);
      const h = Math.abs(ev.clientY - startY);
      if (w > 4 || h > 4) {
        setMarquee({ x, y, w, h });
        const next = new Set<string>();
        target.querySelectorAll<HTMLElement>('.os-desktop-icon').forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.right >= x && r.left <= x + w && r.bottom >= y && r.top <= y + h) {
            const id = el.dataset.appid;
            if (id) next.add(id);
          }
        });
        setSelected(next);
      }
    };

    const onUp = () => {
      setMarquee(null);
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const openContextMenu = (e: MouseEvent, appId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxAppId(appId);
    const pop = ctxPopRef.current;
    if (!pop) return;
    pop.style.left = `${Math.min(e.clientX, window.innerWidth - 220)}px`;
    pop.style.top = `${Math.min(e.clientY, window.innerHeight - 180)}px`;
    if (!pop.matches(':popover-open')) pop.showPopover();
  };

  const closeCtx = () => {
    if (ctxPopRef.current?.matches(':popover-open')) ctxPopRef.current.hidePopover();
  };

  return (
    <>
      <div
        class="os-wallpaper"
        style={{ backgroundImage: `url("${state.wallpaper || 'res/default.svg'}")` }}
      />

      <main
        class="os-desktop"
        onPointerDown={onDesktopPointerDown}
        onContextMenu={(e) => openContextMenu(e, null)}
      >
        {desktopApps.map((app) => {
          const isSel = selected.has(app.id);
          return (
            <button
              key={app.id}
              type="button"
              data-appid={app.id}
              class={`os-desktop-icon ${isSel ? 'selected' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                if (e.ctrlKey || e.metaKey) {
                  const next = new Set(selected);
                  if (next.has(app.id)) next.delete(app.id);
                  else next.add(app.id);
                  setSelected(next);
                } else {
                  setSelected(new Set([app.id]));
                }
              }}
              onDblClick={() => processManager.launchApp(app.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') processManager.launchApp(app.id);
              }}
              onContextMenu={(e) => {
                setSelected(new Set([app.id]));
                openContextMenu(e, app.id);
              }}
            >
              <i class={app.icon} style={{ color: app.color }} />
              <span>{app.name}</span>
            </button>
          );
        })}

        {marquee && (
          <div
            class="os-marquee"
            style={{
              left: `${marquee.x}px`,
              top: `${marquee.y}px`,
              width: `${marquee.w}px`,
              height: `${marquee.h}px`,
            }}
          />
        )}
      </main>

      <div ref={ctxPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        {ctxAppId ? (
          <>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                processManager.launchApp(ctxAppId);
              }}
            >
              <i class="ri-play-line" /> Open
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                const app = appRegistry.get(ctxAppId);
                closeCtx();
                if (app) windowStore.showProperties(`C:\\RiffOS\\System\\${app.exe}`);
              }}
            >
              <i class="ri-information-line" /> Properties
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                processManager.launchApp('cmd');
              }}
            >
              <i class="ri-terminal-box-line" /> Open Terminal
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                processManager.launchApp('filemanager');
              }}
            >
              <i class="ri-folder-3-line" /> Open File Explorer
            </button>
            <div class="os-menu-sep" />
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                processManager.launchApp('controlpanel', { section: 'background' });
              }}
            >
              <i class="ri-palette-line" /> Personalize
            </button>
          </>
        )}
      </div>
    </>
  );
}

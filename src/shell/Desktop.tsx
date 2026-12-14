import { useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { fs } from '../core/fileSystem';
import { processManager } from '../core/processManager';
import { wallpaperUrl, windowStore, useWindowStore } from '../core/windowStore';

export function Desktop() {
  const state = useWindowStore();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [sortByName, setSortByName] = useState<boolean | null>(null);
  const [iconSize, setIconSize] = useState<'normal' | 'large'>('normal');
  const [, setRefreshTick] = useState(0);
  const ctxPopRef = useRef<HTMLDivElement>(null);
  const [ctxAppId, setCtxAppId] = useState<string | null>(null);

  const rawApps = appRegistry.getDesktopApps();
  const desktopApps =
    sortByName === null
      ? rawApps
      : [...rawApps].sort((a, b) => (sortByName ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));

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
    pop.style.top = `${Math.min(e.clientY, window.innerHeight - 260)}px`;
    if (!pop.matches(':popover-open')) pop.showPopover();
  };

  const closeCtx = () => {
    if (ctxPopRef.current?.matches(':popover-open')) ctxPopRef.current.hidePopover();
  };

  const onDesktopKeyDown = (e: KeyboardEvent) => {
    if (desktopApps.length === 0) return;
    const ids = desktopApps.map((a) => a.id);
    const currentId = [...selected][0];
    const idx = currentId ? ids.indexOf(currentId) : -1;

    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIdx = idx < 0 ? 0 : Math.min(ids.length - 1, idx + 1);
      if (e.shiftKey) {
        const next = new Set(selected);
        next.add(ids[nextIdx]);
        setSelected(next);
      } else {
        setSelected(new Set([ids[nextIdx]]));
      }
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx = idx < 0 ? 0 : Math.max(0, idx - 1);
      if (e.shiftKey) {
        const next = new Set(selected);
        next.add(ids[nextIdx]);
        setSelected(next);
      } else {
        setSelected(new Set([ids[nextIdx]]));
      }
    } else if (e.key === 'Enter' && selected.size > 0) {
      e.preventDefault();
      [...selected].forEach((id, i) => {
        setTimeout(() => processManager.launchApp(id), i * 100);
      });
    }
  };

  return (
    <>
      <div
        class="os-wallpaper"
        style={{ backgroundImage: `url("${wallpaperUrl(state.wallpaper)}")` }}
      />

      <main
        class="os-desktop"
        tabIndex={0}
        onKeyDown={onDesktopKeyDown}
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
              style={iconSize === 'large' ? { width: '96px' } : undefined}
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
              onContextMenu={(e) => {
                if (!selected.has(app.id)) setSelected(new Set([app.id]));
                openContextMenu(e, app.id);
              }}
            >
              <i
                class={app.icon.replace(/-line$/, '-fill')}
                style={{
                  color: app.color,
                  fontSize: iconSize === 'large' ? '2.2rem' : '1.85rem',
                }}
              />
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
                const toOpen = selected.size > 1 ? [...selected] : [ctxAppId];
                closeCtx();
                toOpen.forEach((id, i) => setTimeout(() => processManager.launchApp(id), i * 100));
              }}
            >
              <i class="ri-play-line" /> {selected.size > 1 ? `Open (${selected.size} items)` : 'Open'}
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
            <div class="os-menu-sep" />
            <button
              type="button"
              class="os-menu-item danger"
              onClick={async () => {
                const app = appRegistry.get(ctxAppId);
                closeCtx();
                if (!app) return;
                const res = await windowStore.messageBox(
                  'Uninstall Application',
                  `Are you sure you want to uninstall ${app.name}?`,
                  { buttons: 'yesno', icon: 'ri-delete-bin-line' }
                );
                if (res === 'yes') {
                  appRegistry.unregister(app.id);
                  setRefreshTick((t) => t + 1);
                }
              }}
            >
              <i class="ri-delete-bin-line" /> Uninstall
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                setIconSize(iconSize === 'normal' ? 'large' : 'normal');
              }}
            >
              <i class="ri-layout-grid-line" /> View: {iconSize === 'normal' ? 'Large Icons' : 'Medium Icons'}
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                setSortByName(sortByName === true ? false : true);
              }}
            >
              <i class="ri-sort-asc" /> Sort by Name ({sortByName ? 'Z-A' : 'A-Z'})
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                setRefreshTick((t) => t + 1);
              }}
            >
              <i class="ri-refresh-line" /> Refresh
            </button>
            <div class="os-menu-sep" />
            <button
              type="button"
              class="os-menu-item"
              onClick={async () => {
                closeCtx();
                const name = await windowStore.inputDialog('New Folder', 'Folder name on Desktop:', 'New Folder');
                if (name) fs.mkdir(`C:\\Users\\User\\Desktop\\${name}`, true);
              }}
            >
              <i class="ri-folder-add-line" /> New Folder
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={async () => {
                closeCtx();
                const name = await windowStore.inputDialog('New Text Document', 'File name on Desktop:', 'New Text Document.txt');
                if (name) fs.write(`C:\\Users\\User\\Desktop\\${name}`, '');
              }}
            >
              <i class="ri-file-add-line" /> New Text Document
            </button>
            <div class="os-menu-sep" />
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                processManager.launchApp('controlpanel', { section: 'system' });
              }}
            >
              <i class="ri-computer-line" /> Display settings
            </button>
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

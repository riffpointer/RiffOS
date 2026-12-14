import { useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { fs } from '../core/fileSystem';
import { processManager } from '../core/processManager';
import { wallpaperUrl, windowStore, useWindowStore } from '../core/windowStore';

type IconSize = 'large' | 'medium' | 'small';

const ICON_SIZE_METRICS: Record<IconSize, { cellW: string; cellH: string; fontSize: string }> = {
  large: { cellW: '96px', cellH: '102px', fontSize: '2.35rem' },
  medium: { cellW: '82px', cellH: '88px', fontSize: '1.85rem' },
  small: { cellW: '72px', cellH: '74px', fontSize: '1.35rem' },
};

export function Desktop() {
  const state = useWindowStore();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [sortByName, setSortByName] = useState<boolean | null>(null);
  const [iconSize, setIconSize] = useState<IconSize>('medium');
  const [autoArrange, setAutoArrange] = useState(true);
  const [alignToGrid, setAlignToGrid] = useState(true);
  const [showDesktopIcons, setShowDesktopIcons] = useState(true);
  const [viewSubmenuOpen, setViewSubmenuOpen] = useState(false);
  const [submenuFlipLeft, setSubmenuFlipLeft] = useState(false);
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
    setViewSubmenuOpen(false);
    const pop = ctxPopRef.current;
    if (!pop) return;
    const left = Math.min(e.clientX, window.innerWidth - 220);
    setSubmenuFlipLeft(left + 200 + 210 > window.innerWidth);
    pop.style.left = `${left}px`;
    pop.style.top = `${Math.min(e.clientY, window.innerHeight - 260)}px`;
    if (!pop.matches(':popover-open')) pop.showPopover();
  };

  const closeCtx = () => {
    setViewSubmenuOpen(false);
    if (ctxPopRef.current?.matches(':popover-open')) ctxPopRef.current.hidePopover();
  };

  const onDesktopKeyDown = (e: KeyboardEvent) => {
    if (!showDesktopIcons || desktopApps.length === 0) return;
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
        style={
          {
            '--desktop-cell-w': ICON_SIZE_METRICS[iconSize].cellW,
            '--desktop-cell-h': ICON_SIZE_METRICS[iconSize].cellH,
          } as Record<string, string>
        }
        onKeyDown={onDesktopKeyDown}
        onPointerDown={onDesktopPointerDown}
        onContextMenu={(e) => openContextMenu(e, null)}
      >
        {showDesktopIcons &&
          desktopApps.map((app) => {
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
                onContextMenu={(e) => {
                  if (!selected.has(app.id)) setSelected(new Set([app.id]));
                  openContextMenu(e, app.id);
                }}
              >
                <i
                  class={app.icon.replace(/-line$/, '-fill')}
                  style={{
                    color: app.color,
                    fontSize: ICON_SIZE_METRICS[iconSize].fontSize,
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
              <i class="hgi-stroke hgi-play" /> {selected.size > 1 ? `Open (${selected.size} items)` : 'Open'}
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
              <i class="hgi-stroke hgi-information-circle" /> Properties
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
                  { buttons: 'yesno', icon: 'hgi-stroke hgi-delete-02' }
                );
                if (res === 'yes') {
                  appRegistry.unregister(app.id);
                  setRefreshTick((t) => t + 1);
                }
              }}
            >
              <i class="hgi-stroke hgi-delete-02" /> Uninstall
            </button>
          </>
        ) : (
          <>
            <div
              class="os-menu-parent"
              onMouseEnter={() => setViewSubmenuOpen(true)}
              onMouseLeave={() => setViewSubmenuOpen(false)}
            >
              <button
                type="button"
                class={`os-menu-item ${viewSubmenuOpen ? 'active' : ''}`}
                aria-haspopup="menu"
                aria-expanded={viewSubmenuOpen}
                onClick={() => setViewSubmenuOpen((v) => !v)}
              >
                <i class="hgi-stroke hgi-grid-view" />
                <span>View</span>
                <i class="hgi-stroke hgi-arrow-right-01 os-menu-arrow" />
              </button>
              {viewSubmenuOpen && (
                <div class={`os-submenu ${submenuFlipLeft ? 'flip-left' : ''}`} role="menu">
                  {(['large', 'medium', 'small'] as const).map((size) => (
                    <button
                      key={size}
                      type="button"
                      role="menuitemradio"
                      aria-checked={iconSize === size}
                      class="os-menu-item"
                      onClick={() => {
                        setIconSize(size);
                        closeCtx();
                      }}
                    >
                      <span class="os-menu-check-slot">
                        {iconSize === size && <span class="os-menu-radio-dot" />}
                      </span>
                      <span>
                        {size === 'large' ? 'Large icons' : size === 'medium' ? 'Medium icons' : 'Small icons'}
                      </span>
                    </button>
                  ))}
                  <div class="os-menu-sep" />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={autoArrange}
                    class="os-menu-item"
                    onClick={() => {
                      setAutoArrange((v) => !v);
                      closeCtx();
                    }}
                  >
                    <span class="os-menu-check-slot">
                      {autoArrange && <i class="hgi-stroke hgi-tick-01" />}
                    </span>
                    <span>Auto arrange icons</span>
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={alignToGrid}
                    class="os-menu-item"
                    onClick={() => {
                      setAlignToGrid((v) => !v);
                      closeCtx();
                    }}
                  >
                    <span class="os-menu-check-slot">
                      {alignToGrid && <i class="hgi-stroke hgi-tick-01" />}
                    </span>
                    <span>Align icons to grid</span>
                  </button>
                  <div class="os-menu-sep" />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showDesktopIcons}
                    class="os-menu-item"
                    onClick={() => {
                      setShowDesktopIcons((v) => !v);
                      closeCtx();
                    }}
                  >
                    <span class="os-menu-check-slot">
                      {showDesktopIcons && <i class="hgi-stroke hgi-tick-01" />}
                    </span>
                    <span>Show desktop icons</span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                setSortByName(sortByName === true ? false : true);
              }}
            >
              <i class="hgi-stroke hgi-sorting-a-z-01" /> Sort by Name ({sortByName ? 'Z-A' : 'A-Z'})
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                setRefreshTick((t) => t + 1);
              }}
            >
              <i class="hgi-stroke hgi-refresh" /> Refresh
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
              <i class="hgi-stroke hgi-folder-add" /> New Folder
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
              <i class="hgi-stroke hgi-file-add" /> New Text Document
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
              <i class="hgi-stroke hgi-computer" /> Display settings
            </button>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                processManager.launchApp('controlpanel', { section: 'background' });
              }}
            >
              <i class="hgi-stroke hgi-paint-board" /> Personalize
            </button>
          </>
        )}
      </div>
    </>
  );
}

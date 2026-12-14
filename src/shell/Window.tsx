import { Suspense, lazy } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { registry } from '../core/registry';
import { windowStore, type SnapSide, type WindowInstance } from '../core/windowStore';

interface WindowProps {
  win: WindowInstance;
  isActive: boolean;
}

export function Window({ win, isActive }: WindowProps) {
  const [snapPreview, setSnapPreview] = useState<SnapSide>('none');
  const [showSplash, setShowSplash] = useState(() =>
    registry.get('Software.GlitterOS.Personalization.ShowSplash', false)
  );
  const sysPopRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const appDef = appRegistry.get(win.appId);
  const LazyApp = useMemo(() => {
    if (!appDef) return null;
    return lazy(appDef.loader);
  }, [win.appId]);

  useEffect(() => {
    if (!showSplash) return;
    const t = setTimeout(() => setShowSplash(false), 600);
    return () => clearTimeout(t);
  }, [showSplash]);

  const openSysMenu = (x: number, y: number) => {
    const pop = sysPopRef.current;
    if (!pop) return;
    pop.style.left = `${Math.min(x, window.innerWidth - 200)}px`;
    pop.style.top = `${Math.min(y, window.innerHeight - 160)}px`;
    if (!pop.matches(':popover-open')) pop.showPopover();
  };

  const closeSysMenu = () => {
    if (sysPopRef.current?.matches(':popover-open')) sysPopRef.current.hidePopover();
  };

  const onTitlePointerDown = (e: PointerEvent) => {
    if (e.button === 2) return;
    if ((e.target as HTMLElement).closest('button')) return;
    windowStore.focusWindow(win.id);
    if (window.innerWidth <= 720) return;

    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);

    let startWinX = win.x;
    let startWinY = win.y;
    let startWinW = win.width;

    if (win.maximized || win.snap !== 'none') {
      const r = win.restoreRect ?? { x: e.clientX - 200, y: 40, width: 760, height: 520 };
      startWinX = Math.max(0, Math.min(window.innerWidth - r.width, e.clientX - r.width / 2));
      startWinY = Math.max(36, e.clientY - 18);
      startWinW = r.width;
      windowStore.updateWindowRect(win.id, {
        x: startWinX,
        y: startWinY,
        width: r.width,
        height: r.height,
        maximized: false,
        snap: 'none',
        restoreRect: undefined,
      });
    }

    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: startWinX,
      origY: startWinY,
      origW: startWinW,
      origH: win.height,
    };

    const snappingEnabled =
      registry.get('Software.GlitterOS.System.WindowSnapping', true) &&
      registry.get('Software.GlitterOS.WindowManager.WindowSnapping', true);
    let currentSnap: SnapSide = 'none';

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const nextX = dragRef.current.origX + dx;
      const nextY = Math.max(36, dragRef.current.origY + dy);
      windowStore.updateWindowRect(win.id, { x: nextX, y: nextY });

      if (snappingEnabled) {
        if (ev.clientY <= 44) currentSnap = 'max';
        else if (ev.clientX <= 16) currentSnap = 'left';
        else if (ev.clientX >= window.innerWidth - 16) currentSnap = 'right';
        else currentSnap = 'none';
        setSnapPreview(currentSnap);
      }
    };

    const onUp = () => {
      dragRef.current = null;
      setSnapPreview('none');
      if (currentSnap !== 'none') {
        windowStore.snapWindow(win.id, currentSnap);
      }
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const startResize = (dir: 'r' | 'b' | 'rb') => (e: PointerEvent) => {
    e.stopPropagation();
    windowStore.focusWindow(win.id);
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startY = e.clientY;
    const origW = win.width;
    const origH = win.height;

    const onMove = (ev: PointerEvent) => {
      const nextW = dir.includes('r') ? Math.max(320, origW + (ev.clientX - startX)) : origW;
      const nextH = dir.includes('b') ? Math.max(220, origH + (ev.clientY - startY)) : origH;
      windowStore.updateWindowRect(win.id, { width: nextW, height: nextH });
    };

    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  const snapStyle =
    snapPreview === 'max'
      ? { left: '0px', top: '36px', width: '100vw', height: 'calc(100vh - 76px)' }
      : snapPreview === 'left'
      ? { left: '0px', top: '36px', width: '50vw', height: 'calc(100vh - 76px)' }
      : snapPreview === 'right'
      ? { left: '50vw', top: '36px', width: '50vw', height: 'calc(100vh - 76px)' }
      : null;

  return (
    <>
      {snapStyle && <div class="os-snap-preview" style={snapStyle} />}
      <div
        class={`os-window ${isActive ? 'active' : ''} ${win.minimized ? 'minimized' : ''} ${win.maximized ? 'maximized' : ''} ${
          win.snap !== 'none' ? 'snapped' : ''
        }`}
        style={{
          left: `${win.x}px`,
          top: `${win.y}px`,
          width: `${win.width}px`,
          height: `${win.height}px`,
          zIndex: win.zIndex,
        }}
        onPointerDown={() => {
          if (!isActive) windowStore.focusWindow(win.id);
        }}
      >
        <div
          class="os-window-titlebar"
          onPointerDown={onTitlePointerDown}
          onDblClick={() => windowStore.toggleMaximize(win.id)}
          onContextMenu={(e) => {
            e.preventDefault();
            openSysMenu(e.clientX, e.clientY);
          }}
        >
          <div class="os-window-title">
            <button
              type="button"
              style={{ background: 'none', border: 'none', padding: '0 4px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
              title="Window Menu"
              onClick={(e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                openSysMenu(r.left, r.bottom + 2);
              }}
            >
              <i class={win.icon} style={{ color: appDef?.color }} />
            </button>
            <span>{win.title}</span>
          </div>
          <div class="os-window-controls">
            <button
              type="button"
              class="os-win-ctrl"
              title="Minimize"
              onClick={() => windowStore.minimizeWindow(win.id)}
            >
              <i class="ri-subtract-line" />
            </button>
            <button
              type="button"
              class="os-win-ctrl"
              title={win.maximized ? 'Restore' : 'Maximize'}
              onClick={() => windowStore.toggleMaximize(win.id)}
            >
              <i class={win.maximized ? 'ri-checkbox-multiple-blank-line' : 'ri-checkbox-blank-line'} />
            </button>
            <button
              type="button"
              class="os-win-ctrl close"
              title="Close"
              onClick={() => windowStore.closeWindow(win.id)}
            >
              <i class="ri-close-line" />
            </button>
          </div>
        </div>

        <div class="os-window-body" style={{ position: 'relative' }}>
          {showSplash && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 20,
                background: appDef?.color || 'var(--accent)',
                display: 'grid',
                placeItems: 'center',
                color: '#fff',
              }}
            >
              <i class={win.icon} style={{ fontSize: '48px' }} />
            </div>
          )}
          {LazyApp ? (
            <Suspense
              fallback={
                <div style={{ padding: '24px', color: 'var(--text-muted)', fontSize: '13px' }}>
                  Loading {win.title}...
                </div>
              }
            >
              <LazyApp winId={win.id} args={win.args} />
            </Suspense>
          ) : (
            <div style={{ padding: '20px' }}>Unknown app: {win.appId}</div>
          )}
        </div>

        <div class="os-resize-r" onPointerDown={startResize('r')} />
        <div class="os-resize-b" onPointerDown={startResize('b')} />
        <div class="os-resize-rb" onPointerDown={startResize('rb')} />
      </div>

      <div ref={sysPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeSysMenu();
            if (win.maximized || win.snap !== 'none') windowStore.toggleMaximize(win.id);
            else windowStore.focusWindow(win.id);
          }}
        >
          <i class="ri-window-line" /> Restore
        </button>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeSysMenu();
            windowStore.minimizeWindow(win.id);
          }}
        >
          <i class="ri-subtract-line" /> Minimize
        </button>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeSysMenu();
            windowStore.toggleMaximize(win.id);
          }}
        >
          <i class="ri-checkbox-blank-line" /> Maximize
        </button>
        <div class="os-menu-sep" />
        <button
          type="button"
          class="os-menu-item danger"
          onClick={() => {
            closeSysMenu();
            windowStore.closeWindow(win.id);
          }}
        >
          <i class="ri-close-line" /> Close (Alt+F4)
        </button>
      </div>
    </>
  );
}

import { Suspense, lazy } from 'preact/compat';
import { AppLoading, AppUnavailable } from './AppState';
import { useEffect, useErrorBoundary, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { toHugeIcon } from '../core/hugeIcons';
import { registry } from '../core/registry';
import { windowStore, type SnapSide, type WindowInstance } from '../core/windowStore';

interface WindowProps {
  win: WindowInstance;
  isActive: boolean;
}

export function Window({ win, isActive }: WindowProps) {
  const root = useRef<HTMLDivElement>(null);
  const lastRect = useRef(win);
  const dragging = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  const blocked = windowStore.getState().windows.some(w => w.modal && w.parentId === win.id && !w.closing);
  useLayoutEffect(() => {
    if (win.content) content.current?.append(win.content);
  }, [win.content]);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !win.minimized) return;
    const target = document.querySelector(`[data-task="${win.id}"]`)?.getBoundingClientRect();
    if (!target) return;
    const dx = target.x + target.width / 2 - el.offsetLeft - el.offsetWidth / 2;
    const dy = target.y + target.height / 2 - el.offsetTop - el.offsetHeight / 2;
    el.style.setProperty('--min-transform', `translate(${dx}px,${dy}px) scale(0.01)`);
  }, [win.minimized]);
  useLayoutEffect(() => {
    const prev = lastRect.current;
    lastRect.current = win;
    const el = root.current;
    if (!el || dragging.current || win.minimized || win.closing || innerWidth <= 720) return;
    if (prev.snap === win.snap && prev.maximized === win.maximized) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dx = prev.x - win.x + (prev.width - win.width) / 2;
    const dy = prev.y - win.y + (prev.height - win.height) / 2;
    const animation = el.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${prev.width / win.width}, ${prev.height / win.height})` },
      { transform: 'none' },
    ], { duration: 240, easing: 'cubic-bezier(.2,.72,.25,1)' });
    return () => animation.cancel();
  }, [win.snap, win.maximized, win.minimized, win.closing, win.x, win.y, win.width, win.height]);

  const [snapPreview, setSnapPreview] = useState<SnapSide>('none');
  const [showSplash, setShowSplash] = useState(() =>
    registry.get('Software.GlitterOS.Personalization.ShowSplash', false)
  );
  const sysPopRef = useRef<HTMLDivElement>(null);
  const appDef = appRegistry.get(win.appId);
  const [failure, resetFailure] = useErrorBoundary();
  const [attempt, setAttempt] = useState(0);
  const LazyApp = useMemo(() => {
    if (!appDef) return null;
    return lazy(appDef.loader);
  }, [appDef, attempt]);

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

    let originX = win.x;
    let originY = win.y;
    let restore = win.maximized || win.snap !== 'none';

    const snappingEnabled =
      registry.get('Software.GlitterOS.System.WindowSnapping', true) &&
      registry.get('Software.GlitterOS.WindowManager.WindowSnapping', true);
    let currentSnap: SnapSide = 'none';

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - e.clientX;
      const dy = ev.clientY - e.clientY;
      dragging.current = true;
      if (restore) {
        if (Math.abs(dx) + Math.abs(dy) < 4) return;
        const r = win.restoreRect ?? { width: 760, height: 520 };
        originX = e.clientX - r.width * (e.clientX - win.x) / win.width;
        originY = e.clientY - 16;
        windowStore.updateWindowRect(win.id, {
          width: r.width, height: r.height, maximized: false, snap: 'none', restoreRect: undefined,
        });
        restore = false;
      }
      windowStore.updateWindowRect(win.id, { x: originX + dx, y: originY + dy });

      if (snappingEnabled && !win.noControls && !win.noResize) {
        if (ev.clientY <= 44) currentSnap = 'max';
        else if (ev.clientX <= 16) currentSnap = 'left';
        else if (ev.clientX >= window.innerWidth - 16) currentSnap = 'right';
        else currentSnap = 'none';
        setSnapPreview(currentSnap);
      }
    };

    const onUp = () => {
      dragging.current = false;
      setSnapPreview('none');
      if (currentSnap !== 'none') {
        windowStore.snapWindow(win.id, currentSnap);
      }
      windowStore.persistSession();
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
      windowStore.persistSession();
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  return (
    <>
      {snapPreview !== 'none' && (
        <div key={snapPreview} class={`os-snap-preview ${snapPreview}`} style={{ zIndex: win.zIndex - 1 }} />
      )}
      <div
        ref={root} id={win.id}
        class={`os-window gos-window ${win.closing ? 'closing' : ''} ${isActive ? 'active' : ''} ${win.minimized ? 'minimized' : ''} ${win.maximized ? 'maximized' : ''} ${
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
          onDblClick={e => {
            if (innerWidth > 720 && !(e.target as HTMLElement).closest('button')) windowStore.toggleMaximize(win.id);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            openSysMenu(e.clientX, e.clientY);
          }}
        >
          <div class="os-window-title">
            <button
              type="button"
              style={{ background: 'none', border: 'none', flexShrink: 0, padding: '0 4px', cursor: 'var(--cursor-pointer)', display: 'inline-flex', alignItems: 'center' }}
              class="gos-win-icon" title="Window Menu"
              onClick={(e) => {
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                openSysMenu(r.left, r.bottom + 2);
              }}
            >
              <i class={toHugeIcon(win.icon)} style={{ color: appDef?.color }} />
            </button>
            <span class="gos-win-title">{win.title}</span>
          </div>
          <div class="os-window-controls">
            {!win.noControls && <>
            <button
              type="button"
              class="os-win-ctrl gos-win-btn"
              title="Minimize"
              aria-label="Minimize"
              onClick={() => windowStore.minimizeWindow(win.id)}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M0 5h10" stroke="currentColor" stroke-width="1" />
              </svg>
            </button>
            <button
              type="button"
              class="os-win-ctrl gos-win-btn"
              title={win.maximized ? 'Restore' : 'Maximize'}
              aria-label={win.maximized ? 'Restore' : 'Maximize'}
              onClick={() => windowStore.toggleMaximize(win.id)}
            >
              {win.maximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M2.5 2.5V0.5h7v7h-2M0.5 2.5h7v7h-7z" fill="none" stroke="currentColor" stroke-width="1" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <rect x="0.5" y="0.5" width="9" height="9" fill="none" stroke="currentColor" stroke-width="1" />
                </svg>
              )}
            </button>
            </>}
            <button
              type="button"
              class="os-win-ctrl gos-win-btn close gos-win-btn-close"
              title="Close"
              aria-label="Close"
              onClick={() => windowStore.closeWindow(win.id)}
            >
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" stroke="currentColor" stroke-width="1.1" />
              </svg>
            </button>
          </div>
        </div>

        <div ref={content} class="os-window-body gos-win-body" style={{ position: 'relative' }}>
          {win.content ? null : failure ? (
            <AppUnavailable win={win} retry={() => {
              setAttempt(n => n + 1);
              resetFailure();
            }} />
          ) : LazyApp ? (
            <>
              {showSplash && <AppLoading win={win} />}
              <Suspense fallback={showSplash ? null : <AppLoading win={win} />}>
                <LazyApp winId={win.id} args={win.args} />
              </Suspense>
            </>
          ) : <AppUnavailable win={win} />}
        </div>

        {win.footer && <div class="gos-win-footer">{win.footer}</div>}
        {blocked && <div class="gos-modal-shim" onPointerDown={e => { e.stopPropagation(); windowStore.focusWindow(win.id); }} />}
        {!win.noResize && !win.maximized && win.snap === 'none' && <>
        <div class="os-resize-r" onPointerDown={startResize('r')} />
        <div class="os-resize-b" onPointerDown={startResize('b')} />
        <div class="os-resize-rb" onPointerDown={startResize('rb')} />
        </>}
      </div>

      <div ref={sysPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        {!win.noControls && <>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeSysMenu();
            if (win.maximized || win.snap !== 'none') windowStore.toggleMaximize(win.id);
            else windowStore.focusWindow(win.id);
          }}
        >
          <i class="hgi-stroke hgi-browser" /> Restore
        </button>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeSysMenu();
            windowStore.minimizeWindow(win.id);
          }}
        >
          <i class="hgi-stroke hgi-minus-sign" /> Minimize
        </button>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeSysMenu();
            windowStore.toggleMaximize(win.id);
          }}
        >
          <i class="hgi-stroke hgi-square" /> Maximize
        </button>
        <div class="os-menu-sep" /></>}
        <button
          type="button"
          class="os-menu-item danger"
          onClick={() => {
            closeSysMenu();
            windowStore.closeWindow(win.id);
          }}
        >
          <i class="hgi-stroke hgi-cancel-01" /> Close (Alt+F4)
        </button>
      </div>
    </>
  );
}

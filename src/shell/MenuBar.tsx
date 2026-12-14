import { useEffect, useRef, useState } from 'preact/hooks';
import { processManager } from '../core/processManager';
import { tileHandlers } from '../core/tileEffect';
import { windowStore, useWindowStore } from '../core/windowStore';

function showAnchoredPopover(popoverEl: HTMLElement | null, triggerEl: HTMLElement | null) {
  if (!popoverEl || !triggerEl) return;
  const rect = triggerEl.getBoundingClientRect();
  popoverEl.style.top = '36px';
  if (rect.left > window.innerWidth / 2) {
    popoverEl.style.left = 'auto';
    popoverEl.style.right = `${Math.max(0, window.innerWidth - rect.right)}px`;
  } else {
    popoverEl.style.right = 'auto';
    popoverEl.style.left = `${Math.max(0, rect.left)}px`;
  }
  if (!popoverEl.matches(':popover-open')) popoverEl.showPopover();
}

export function MenuBar() {
  const state = useWindowStore();
  const [now, setNow] = useState(() => new Date());
  const [calDate, setCalDate] = useState(() => new Date());

  const sysMenuRef = useRef<HTMLDivElement>(null);
  const appMenuRef = useRef<HTMLDivElement>(null);
  const calPopRef = useRef<HTMLDivElement>(null);
  const clkPopRef = useRef<HTMLDivElement>(null);
  const suppressClickRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastSec = -1;
    const tick = () => {
      const d = new Date();
      if (state.batterySaver) {
        if (d.getSeconds() !== lastSec) {
          lastSec = d.getSeconds();
          setNow(d);
        }
      } else if (clkPopRef.current?.matches(':popover-open') || d.getSeconds() !== lastSec) {
        lastSec = d.getSeconds();
        setNow(d);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [state.batterySaver]);

  const activeWin = state.windows.find((w) => w.id === state.activeWindowId);
  const activeName = activeWin?.title ?? 'Desktop';

  const dateLabel = now.toDateString();
  const timeLabel = now
    .toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
    .toUpperCase();

  const ms = state.batterySaver ? 0 : now.getMilliseconds();
  const secDeg = (now.getSeconds() + ms / 1000) * 6;
  const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hrDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;

  const tzOffsetMin = -now.getTimezoneOffset();
  const tzSign = tzOffsetMin >= 0 ? '+' : '-';
  const tzHrs = Math.abs(tzOffsetMin) / 60;
  const tzString = `${Intl.DateTimeFormat().resolvedOptions().timeZone} (UTC${tzSign}${tzHrs})`;

  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const allRefs = [sysMenuRef, appMenuRef, calPopRef, clkPopRef];
  const anyOpen = () => allRefs.some((r) => r.current?.matches(':popover-open'));

  const closeAllPopovers = () => {
    allRefs.forEach((r) => {
      if (r.current?.matches(':popover-open')) r.current.hidePopover();
    });
  };

  const notePointerDown = (ref: { current: HTMLDivElement | null }) => {
    suppressClickRef.current = ref.current?.matches(':popover-open') ? ref.current : null;
  };

  const toggleMenu = (ref: { current: HTMLDivElement | null }, trigger: HTMLElement) => {
    if (suppressClickRef.current && suppressClickRef.current === ref.current) {
      suppressClickRef.current = null;
      return;
    }
    suppressClickRef.current = null;
    if (ref.current?.matches(':popover-open')) {
      ref.current.hidePopover();
    } else {
      closeAllPopovers();
      showAnchoredPopover(ref.current, trigger);
    }
  };

  const hoverMenu = (ref: { current: HTMLDivElement | null }, trigger: HTMLElement) => {
    if (anyOpen() && !ref.current?.matches(':popover-open')) {
      closeAllPopovers();
      showAnchoredPopover(ref.current, trigger);
    }
  };

  return (
    <header class="os-menubar">
      <div class="os-menubar-group">
        <button
          type="button"
          class="os-mbar-btn"
          title="System Menu"
          onPointerDown={() => notePointerDown(sysMenuRef)}
          onClick={(e) => toggleMenu(sysMenuRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(sysMenuRef, e.currentTarget)}
        >
          <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path fill-rule="evenodd" d="M8 0a5 5 0 0 0-5 5c0 2.64 1.65 5.68 4 6.22V12l-.7.7a.5.5 0 0 0 .35.85h2.7a.5.5 0 0 0 .35-.85L9 12v-.78c2.35-.54 4-3.58 4-6.22a5 5 0 0 0-5-5m0 12.75c.6 1.3-.3 2.5-1.1 3.25h-.7c.9-.7 1.7-1.8 1.2-3.25z" />
          </svg>
        </button>

        <div ref={sysMenuRef} class="os-popover-menu" style={{ minWidth: '180px' }} {...({ popover: 'auto' } as Record<string, unknown>)}>
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              windowStore.setPartial({ aboutOpen: true });
            }}
          >
            About RiffOS
          </button>
          <div class="os-menu-sep" />
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              processManager.launchApp('controlpanel');
            }}
          >
            Control Panel
          </button>
          <div class="os-menu-sep" />
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              windowStore.setPartial({ sleeping: true });
            }}
          >
            Sleep
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              windowStore.setPartial({ locked: true });
            }}
          >
            Lock
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={async () => {
              closeAllPopovers();
              const res = await windowStore.messageBox('Restart', 'Are you sure you want to restart RiffOS?', {
                buttons: 'yesno',
                icon: 'hgi-stroke hgi-reload',
              });
              if (res === 'yes') location.reload();
            }}
          >
            Restart
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={async (e) => {
              closeAllPopovers();
              const res = await windowStore.messageBox('Shut Down', 'Are you sure you want to shut down RiffOS?', {
                buttons: 'yesno',
                icon: 'hgi-stroke hgi-shut-down',
              });
              if (res === 'yes') {
                if (e.ctrlKey) {
                  document.body.style.transition = 'transform 0.6s ease-out, opacity 0.6s ease-out';
                  document.body.style.transform = 'scale(3)';
                  document.body.style.opacity = '0';
                  setTimeout(() => location.reload(), 700);
                } else {
                  document.body.style.transition = 'opacity 1.5s';
                  document.body.style.opacity = '0';
                  setTimeout(() => location.reload(), 1800);
                }
              }
            }}
          >
            Power off...
          </button>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          onPointerDown={() => notePointerDown(appMenuRef)}
          onClick={(e) => toggleMenu(appMenuRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(appMenuRef, e.currentTarget)}
        >
          <span>{activeName}</span>
        </button>

        <div ref={appMenuRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
          {activeWin ? (
            <>
              {activeWin.appMenu?.map(item => <button key={item.label} class="os-menu-item" onClick={() => {
                closeAllPopovers();
                item.action();
              }}>{item.label}</button>)}
              {activeWin.preferencesProvider && <button class="os-menu-item" onClick={() => {
                closeAllPopovers();
                activeWin.preferencesProvider?.();
              }}>Preferences</button>}
              {!activeWin.noControls && <>
              <button
                type="button"
                class="os-menu-item"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.minimizeWindow(activeWin.id);
                }}
              >
                Minimize {activeWin.title}
              </button>
              <button
                type="button"
                class="os-menu-item"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.toggleMaximize(activeWin.id);
                }}
              >
                {activeWin.maximized ? 'Restore' : 'Maximize'}
              </button>
              </>}
              <div class="os-menu-sep" />
              <button
                type="button"
                class="os-menu-item danger"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.closeWindow(activeWin.id);
                }}
              >
                Close Application
              </button>
            </>
          ) : (
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeAllPopovers();
                processManager.launchApp('controlpanel', { section: 'background' });
              }}
            >
              Personalize Desktop
            </button>
          )}
        </div>
      </div>

      <div class="os-menubar-group">
        <button
          type="button"
          class="os-mbar-btn"
          title="Calendar"
          onPointerDown={() => notePointerDown(calPopRef)}
          onClick={(e) => toggleMenu(calPopRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(calPopRef, e.currentTarget)}
        >
          <span>{dateLabel}</span>
        </button>

        <div
          ref={calPopRef}
          class="os-popover-menu"
          style={{ width: '272px', padding: '12px' }}
          {...({ popover: 'auto' } as Record<string, unknown>)}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <button
              type="button"
              class="os-btn win10-tile"
              style={{ padding: '4px 10px' }}
              {...tileHandlers()}
              onClick={() => setCalDate(new Date(year, month - 1, 1))}
            >
              <i class="hgi-stroke hgi-arrow-left-01" />
            </button>
            <span style={{ fontSize: '14px', fontWeight: 500 }}>
              {calDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
            </span>
            <button
              type="button"
              class="os-btn win10-tile"
              style={{ padding: '4px 10px' }}
              {...tileHandlers()}
              onClick={() => setCalDate(new Date(year, month + 1, 1))}
            >
              <i class="hgi-stroke hgi-arrow-right-01" />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center', fontSize: '12px' }}>
            {['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].map((d) => (
              <div key={d} style={{ color: '#888', padding: '4px 0', fontSize: '11px' }}>{d}</div>
            ))}
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`e-${idx}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const isToday = isCurrentMonth && today.getDate() === day;
              return (
                <div
                  key={day}
                  class="win10-tile"
                  {...tileHandlers()}
                  style={{
                    padding: '6px 0',
                    border: isToday ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.06)',
                    background: isToday ? 'var(--accent)' : 'rgba(255,255,255,0.02)',
                    color: isToday ? '#fff' : '#eee',
                    fontWeight: isToday ? 700 : 400,
                    cursor: 'var(--cursor-default)',
                  }}
                >
                  <span>{day}</span>
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          title="Clock"
          onPointerDown={() => notePointerDown(clkPopRef)}
          onClick={(e) => toggleMenu(clkPopRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(clkPopRef, e.currentTarget)}
        >
          <span>{timeLabel}</span>
        </button>

        <div
          ref={clkPopRef}
          class="os-popover-menu"
          style={{ width: '230px', padding: '16px', alignItems: 'center' }}
          {...({ popover: 'auto' } as Record<string, unknown>)}
        >
          <svg viewBox="0 0 100 100" width="130" height="130">
            <circle cx="50" cy="50" r="45" fill="none" stroke="#ffffff" stroke-width="2" />
            {Array.from({ length: 12 }).map((_, i) => (
              <line
                key={i}
                x1="50"
                y1="9"
                x2="50"
                y2="14"
                stroke="#999"
                stroke-width="1.5"
                transform={`rotate(${i * 30} 50 50)`}
              />
            ))}
            <line x1="50" y1="50" x2="50" y2="27" stroke="#ffffff" stroke-width="3" stroke-linecap="round" transform={`rotate(${hrDeg} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="17" stroke="#ffffff" stroke-width="2" stroke-linecap="round" transform={`rotate(${minDeg} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="13" stroke="#e81123" stroke-width="1.2" stroke-linecap="round" transform={`rotate(${secDeg} 50 50)`} />
            <circle cx="50" cy="50" r="2.5" fill="#ffffff" />
          </svg>
          <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '10px', color: '#fff' }}>
            {timeLabel}
          </div>
          <div style={{ fontSize: '11px', color: '#999', textAlign: 'center', marginTop: '2px' }}>
            {tzString}
          </div>
        </div>

      </div>
    </header>
  );
}

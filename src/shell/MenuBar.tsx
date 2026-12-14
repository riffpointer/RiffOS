import { useEffect, useRef, useState } from 'preact/hooks';
import { processManager } from '../core/processManager';
import { windowStore, useWindowStore } from '../core/windowStore';

function showAnchoredPopover(popoverEl: HTMLElement | null, triggerEl: HTMLElement | null) {
  if (!popoverEl || !triggerEl) return;
  const rect = triggerEl.getBoundingClientRect();
  popoverEl.style.top = `${rect.bottom + 2}px`;
  if (rect.left > window.innerWidth / 2) {
    popoverEl.style.left = 'auto';
    popoverEl.style.right = `${Math.max(4, window.innerWidth - rect.right)}px`;
  } else {
    popoverEl.style.right = 'auto';
    popoverEl.style.left = `${Math.max(4, rect.left)}px`;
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
      } else {
        setNow(d);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [state.batterySaver]);

  const activeWin = state.windows.find((w) => w.id === state.activeWindowId);
  const activeName = activeWin?.title ?? 'Desktop';

  const dateLabel = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const ms = state.batterySaver ? 0 : now.getMilliseconds();
  const secDeg = (now.getSeconds() + ms / 1000) * 6;
  const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hrDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;

  const tzOffsetMin = -now.getTimezoneOffset();
  const tzSign = tzOffsetMin >= 0 ? '+' : '-';
  const tzH = String(Math.floor(Math.abs(tzOffsetMin) / 60)).padStart(2, '0');
  const tzM = String(Math.abs(tzOffsetMin) % 60).padStart(2, '0');
  const tzString = `${Intl.DateTimeFormat().resolvedOptions().timeZone} (UTC${tzSign}${tzH}:${tzM})`;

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

  const toggleMenu = (ref: { current: HTMLDivElement | null }, trigger: HTMLElement) => {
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
          onClick={(e) => toggleMenu(sysMenuRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(sysMenuRef, e.currentTarget)}
        >
          <i class="ri-sparkling-fill" style={{ color: 'var(--accent)', fontSize: '15px' }} />
          <strong>RiffOS</strong>
        </button>

        <div ref={sysMenuRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              windowStore.setPartial({ aboutOpen: true });
            }}
          >
            <i class="ri-information-line" /> About RiffOS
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
            <i class="ri-settings-3-line" /> Control Panel
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              processManager.launchApp('taskmanager');
            }}
          >
            <i class="ri-pulse-line" /> Task Manager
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
            <i class="ri-moon-line" /> Sleep
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={() => {
              closeAllPopovers();
              windowStore.setPartial({ locked: true });
            }}
          >
            <i class="ri-lock-line" /> Lock
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={async () => {
              closeAllPopovers();
              const res = await windowStore.messageBox('Restart', 'Are you sure you want to restart RiffOS?', {
                buttons: 'yesno',
                icon: 'ri-restart-line',
              });
              if (res === 'yes') location.reload();
            }}
          >
            <i class="ri-restart-line" /> Restart
          </button>
          <button
            type="button"
            class="os-menu-item danger"
            onClick={async () => {
              closeAllPopovers();
              const res = await windowStore.messageBox('Shut Down', 'Are you sure you want to shut down RiffOS?', {
                buttons: 'yesno',
                icon: 'ri-shut-down-line',
              });
              if (res === 'yes') {
                document.body.style.transition = 'opacity 1.5s';
                document.body.style.opacity = '0';
                setTimeout(() => location.reload(), 1800);
              }
            }}
          >
            <i class="ri-shut-down-line" /> Power off...
          </button>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          onClick={(e) => toggleMenu(appMenuRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(appMenuRef, e.currentTarget)}
        >
          <span>{activeName}</span>
        </button>

        <div ref={appMenuRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
          {activeWin ? (
            <>
              <button
                type="button"
                class="os-menu-item"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.minimizeWindow(activeWin.id);
                }}
              >
                <i class="ri-subtract-line" /> Minimize {activeWin.title}
              </button>
              <button
                type="button"
                class="os-menu-item"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.toggleMaximize(activeWin.id);
                }}
              >
                <i class="ri-checkbox-blank-line" /> {activeWin.maximized ? 'Restore' : 'Maximize'}
              </button>
              <div class="os-menu-sep" />
              <button
                type="button"
                class="os-menu-item danger"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.closeWindow(activeWin.id);
                }}
              >
                <i class="ri-close-line" /> Quit {activeWin.title}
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
              <i class="ri-palette-line" /> Personalize Desktop
            </button>
          )}
        </div>
      </div>

      <div class="os-menubar-group">
        <button
          type="button"
          class="os-mbar-btn"
          title="Calendar"
          onClick={(e) => toggleMenu(calPopRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(calPopRef, e.currentTarget)}
        >
          <span>{dateLabel}</span>
        </button>

        <div
          ref={calPopRef}
          class="os-popover-menu"
          style={{ width: '260px', padding: '12px' }}
          {...({ popover: 'auto' } as Record<string, unknown>)}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <button
              type="button"
              class="os-btn"
              style={{ padding: '2px 8px' }}
              onClick={() => setCalDate(new Date(year, month - 1, 1))}
            >
              <i class="ri-arrow-left-s-line" />
            </button>
            <strong style={{ fontSize: '13px' }}>
              {calDate.toLocaleDateString([], { month: 'long', year: 'numeric' })}
            </strong>
            <button
              type="button"
              class="os-btn"
              style={{ padding: '2px 8px' }}
              onClick={() => setCalDate(new Date(year, month + 1, 1))}
            >
              <i class="ri-arrow-right-s-line" />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '2px', textAlign: 'center', fontSize: '12px' }}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <div key={d} style={{ color: 'var(--text-muted)', padding: '3px 0' }}>{d}</div>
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
                  style={{
                    padding: '4px 0',
                    background: isToday ? 'var(--accent)' : undefined,
                    color: isToday ? '#fff' : undefined,
                    fontWeight: isToday ? 700 : undefined,
                  }}
                >
                  {day}
                </div>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          title="Clock"
          onClick={(e) => toggleMenu(clkPopRef, e.currentTarget)}
          onMouseEnter={(e) => hoverMenu(clkPopRef, e.currentTarget)}
        >
          <span>{timeLabel}</span>
        </button>

        <div
          ref={clkPopRef}
          class="os-popover-menu"
          style={{ width: '220px', padding: '14px', alignItems: 'center' }}
          {...({ popover: 'auto' } as Record<string, unknown>)}
        >
          <svg viewBox="0 0 100 100" width="130" height="130">
            <circle cx="50" cy="50" r="45" fill="none" stroke="var(--border-color)" stroke-width="2" />
            {Array.from({ length: 12 }).map((_, i) => (
              <line
                key={i}
                x1="50"
                y1="9"
                x2="50"
                y2="14"
                stroke="#888"
                stroke-width="1.5"
                transform={`rotate(${i * 30} 50 50)`}
              />
            ))}
            <line x1="50" y1="50" x2="50" y2="27" stroke="currentColor" stroke-width="3" stroke-linecap="round" transform={`rotate(${hrDeg} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="17" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform={`rotate(${minDeg} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="13" stroke="var(--accent)" stroke-width="1.2" stroke-linecap="round" transform={`rotate(${secDeg} 50 50)`} />
            <circle cx="50" cy="50" r="2.5" fill="var(--accent)" />
          </svg>
          <div style={{ fontSize: '17px', fontWeight: 700, marginTop: '8px' }}>
            {now.toLocaleTimeString()}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', marginTop: '2px' }}>
            {tzString}
          </div>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          style={state.actionCentreOpen ? { background: 'rgba(255, 255, 255, 0.14)', color: '#fff' } : undefined}
          title="Action Centre"
          onClick={() => windowStore.setPartial({ actionCentreOpen: !state.actionCentreOpen })}
        >
          <i class="ri-side-bar-line" />
        </button>
      </div>
    </header>
  );
}

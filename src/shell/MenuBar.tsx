import { useEffect, useRef, useState } from 'preact/hooks';
import { processManager } from '../core/processManager';
import { windowStore, useWindowStore } from '../core/windowStore';

function togglePopoverAnchored(popoverEl: HTMLElement | null, triggerEl: HTMLElement | null) {
  if (!popoverEl || !triggerEl) return;
  if (popoverEl.matches(':popover-open')) {
    popoverEl.hidePopover();
    return;
  }
  const rect = triggerEl.getBoundingClientRect();
  popoverEl.style.top = `${rect.bottom + 6}px`;
  if (rect.left > window.innerWidth / 2) {
    popoverEl.style.left = 'auto';
    popoverEl.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
  } else {
    popoverEl.style.right = 'auto';
    popoverEl.style.left = `${Math.max(8, rect.left)}px`;
  }
  popoverEl.showPopover();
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
    const interval = state.batterySaver ? 1000 : 250;
    const timer = setInterval(() => setNow(new Date()), interval);
    return () => clearInterval(timer);
  }, [state.batterySaver]);

  const activeWin = state.windows.find((w) => w.id === state.activeWindowId);
  const activeName = activeWin?.title ?? 'Desktop';

  const dateLabel = now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  const timeLabel = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const secDeg = now.getSeconds() * 6;
  const minDeg = now.getMinutes() * 6 + now.getSeconds() * 0.1;
  const hrDeg = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5;

  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const closeAllPopovers = () => {
    [sysMenuRef, appMenuRef, calPopRef, clkPopRef].forEach((r) => {
      if (r.current?.matches(':popover-open')) r.current.hidePopover();
    });
  };

  return (
    <header class="os-menubar">
      <div class="os-menubar-group">
        <button
          type="button"
          class="os-mbar-btn"
          title="RiffOS Menu"
          onClick={(e) => togglePopoverAnchored(sysMenuRef.current, e.currentTarget)}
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
            <i class="ri-lock-line" /> Lock Screen
          </button>
          <button
            type="button"
            class="os-menu-item"
            onClick={async () => {
              closeAllPopovers();
              const res = await windowStore.messageBox('Restart', 'Restart RiffOS now?', {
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
                document.body.style.transition = 'opacity 0.8s';
                document.body.style.opacity = '0';
                setTimeout(() => location.reload(), 1000);
              }
            }}
          >
            <i class="ri-shut-down-line" /> Power Off
          </button>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          onClick={(e) => togglePopoverAnchored(appMenuRef.current, e.currentTarget)}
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
                class="os-menu-item danger"
                onClick={() => {
                  closeAllPopovers();
                  windowStore.closeWindow(activeWin.id);
                }}
              >
                <i class="ri-close-line" /> Close {activeWin.title}
              </button>
            </>
          ) : (
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeAllPopovers();
                processManager.launchApp('controlpanel');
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
          onClick={(e) => togglePopoverAnchored(calPopRef.current, e.currentTarget)}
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
                    borderRadius: '6px',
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
          onClick={(e) => togglePopoverAnchored(clkPopRef.current, e.currentTarget)}
        >
          <span>{timeLabel}</span>
        </button>

        <div
          ref={clkPopRef}
          class="os-popover-menu"
          style={{ width: '210px', padding: '14px', alignItems: 'center' }}
          {...({ popover: 'auto' } as Record<string, unknown>)}
        >
          <svg viewBox="0 0 100 100" width="120" height="120">
            <circle cx="50" cy="50" r="45" fill="none" stroke="var(--border-color)" stroke-width="2.5" />
            <line x1="50" y1="50" x2="50" y2="26" stroke="currentColor" stroke-width="3" stroke-linecap="round" transform={`rotate(${hrDeg} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="16" stroke="currentColor" stroke-width="2" stroke-linecap="round" transform={`rotate(${minDeg} 50 50)`} />
            <line x1="50" y1="50" x2="50" y2="12" stroke="var(--accent)" stroke-width="1.2" stroke-linecap="round" transform={`rotate(${secDeg} 50 50)`} />
            <circle cx="50" cy="50" r="2.5" fill="var(--accent)" />
          </svg>
          <div style={{ fontSize: '18px', fontWeight: 700, marginTop: '8px' }}>
            {now.toLocaleTimeString()}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {Intl.DateTimeFormat().resolvedOptions().timeZone}
          </div>
        </div>

        <button
          type="button"
          class="os-mbar-btn"
          title="Action Centre"
          onClick={() => windowStore.setPartial({ actionCentreOpen: !state.actionCentreOpen })}
        >
          <i class="ri-side-bar-line" />
        </button>
      </div>
    </header>
  );
}

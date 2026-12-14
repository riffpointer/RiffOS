import { AppState } from './AppState';
import { useEffect, useState } from 'preact/hooks';
import { eventBus } from '../core/eventBus';
import { notificationService, type NotificationItem } from '../core/notificationService';
import { serviceManager } from '../core/serviceManager';
import { tileHandlers } from '../core/tileEffect';
import { windowStore, useWindowStore } from '../core/windowStore';

function formatNotifTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ActionCentre() {
  const state = useWindowStore();
  const [items, setItems] = useState<readonly NotificationItem[]>(() => notificationService.list());
  const [svcEnabled, setSvcEnabled] = useState(() => notificationService.isEnabled());
  const [wifi, setWifi] = useState(true);
  const [bt, setBt] = useState(true);
  const [airplane, setAirplane] = useState(false);

  useEffect(() => {
    const u1 = eventBus.subscribe('notifications:updated', () => {
      setItems([...notificationService.list()]);
    });
    const u2 = eventBus.subscribe('service:changed', () => {
      setSvcEnabled(notificationService.isEnabled());
    });
    return () => {
      u1();
      u2();
    };
  }, []);

  const volVal = state.muted ? 0 : state.volume;

  return (
    <>
      {state.actionCentreOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 2999 }}
          onClick={() => windowStore.setPartial({ actionCentreOpen: false })}
        />
      )}
      <aside class={`os-action-centre ${state.actionCentreOpen ? 'open' : ''}`} aria-label="Action Centre">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: '12px', borderBottom: '1px solid #3a3a3a' }}>
          <span style={{ fontSize: '1rem', fontWeight: 600, color: '#fff' }}>Action Centre</span>
          <button
            type="button"
            style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: '0.78rem', cursor: 'var(--cursor-pointer)', padding: 0 }}
            disabled={!items.length}
            onClick={async e => {
              const cards = Array.from(e.currentTarget.closest('aside')!.querySelectorAll('[data-notification]')).reverse();
              const snapshot = [...items];
              await Promise.allSettled(cards.map((card, index) => card.animate(
                [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(110%)', opacity: 0 }],
                { duration: 250, delay: index * 10, fill: 'forwards', easing: 'ease-in' }
              ).finished));
              notificationService.clearAll(snapshot.map(item => item.id));
            }}
          >
            Clear all
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {!svcEnabled && (
            <div
              style={{
                padding: '10px',
                background: 'rgba(245, 158, 11, 0.16)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                fontSize: '12px',
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: '4px' }}>
                <i class="hgi-stroke hgi-alert-02" /> NotificationService is disabled
              </div>
              <button
                type="button"
                class="os-btn primary"
                style={{ fontSize: '12px', padding: '4px 10px' }}
                onClick={() => serviceManager.start('NotificationService')}
              >
                Restart Service
              </button>
            </div>
          )}

          {items.length === 0 ? (
            <AppState icon="hgi-stroke hgi-notification-03" title="No new notifications"
              detail={svcEnabled ? 'Updates from your apps will appear here.' : 'Restart the notification service to receive updates.'} />
          ) : (
            items.map((n) => (
              <div
                key={n.id} data-notification={n.id}
                style={{
                  padding: '10px 12px',
                  background: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  fontSize: '13px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <strong>{n.title}</strong>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '11px', color: '#888' }}>{formatNotifTime(n.timestamp)}</span>
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', cursor: 'var(--cursor-pointer)', color: '#aaa', padding: 0 }}
                      onClick={() => notificationService.dismiss(n.id)}
                    >
                      <i class="hgi-stroke hgi-cancel-01" />
                    </button>
                  </div>
                </div>
                <div style={{ color: '#ccc', fontSize: '12px' }}>{n.message}</div>
                {n.actions && n.actions.length > 0 && (
                  <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                    {n.actions.slice(0, 3).map((act, idx) => (
                      <button
                        key={idx}
                        type="button"
                        class="os-btn"
                        style={{ padding: '3px 8px', fontSize: '11px' }}
                        onClick={() => act.onClick?.()}
                      >
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div style={{ marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid rgba(255, 255, 255, 0.08)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div class="os-ac-tiles">
            <button type="button" class={`os-ac-tile win10-tile ${wifi && !airplane ? 'active' : ''}`} {...tileHandlers()} onClick={() => setWifi(!wifi)}>
              <i class="hgi-stroke hgi-wifi-01" style={{ fontSize: '1.2rem' }} />
              <span>Wi-Fi</span>
            </button>
            <button type="button" class={`os-ac-tile win10-tile ${bt && !airplane ? 'active' : ''}`} {...tileHandlers()} onClick={() => setBt(!bt)}>
              <i class="hgi-stroke hgi-bluetooth" style={{ fontSize: '1.2rem' }} />
              <span>Bluetooth</span>
            </button>
            <button type="button" class={`os-ac-tile win10-tile ${airplane ? 'active' : ''}`} {...tileHandlers()} onClick={() => setAirplane(!airplane)}>
              <i class="hgi-stroke hgi-airplane-01" style={{ fontSize: '1.2rem' }} />
              <span>Airplane</span>
            </button>
            <button
              type="button"
              class={`os-ac-tile win10-tile ${state.nightMode ? 'active' : ''}`}
              {...tileHandlers()}
              onClick={() => windowStore.setPartial({ nightMode: !state.nightMode })}
            >
              <i class="hgi-stroke hgi-moon-02" style={{ fontSize: '1.2rem' }} />
              <span>Night Mode</span>
            </button>
            <button
              type="button"
              class={`os-ac-tile win10-tile ${state.batterySaver ? 'active' : ''}`}
              {...tileHandlers()}
              onClick={() => windowStore.setPartial({ batterySaver: !state.batterySaver })}
            >
              <i class="hgi-stroke hgi-battery-charging-01" style={{ fontSize: '1.2rem' }} />
              <span>Battery Saver</span>
            </button>
            <button
              type="button"
              class={`os-ac-tile win10-tile ${state.brightness > 50 ? 'active' : ''}`}
              {...tileHandlers()}
              onClick={() => windowStore.setPartial({ brightness: state.brightness > 50 ? 45 : 100 })}
            >
              <i class="hgi-stroke hgi-sun-01" style={{ fontSize: '1.2rem' }} />
              <span>Brightness</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                class={`os-ac-icon-tile win10-tile ${state.muted ? 'active' : ''}`}
                title="Mute/Unmute"
                {...tileHandlers()}
                onClick={() => windowStore.setPartial({ muted: !state.muted })}
              >
                <i class={state.muted || state.volume === 0 ? 'hgi-stroke hgi-volume-off' : 'hgi-stroke hgi-volume-high'} />
              </button>
              <input
                type="range"
                class="os-ac-slider"
                min={0}
                max={100}
                value={volVal}
                style={{ '--slider-fill': `${volVal}%` } as Record<string, string>}
                onInput={(e) => windowStore.setPartial({ volume: Number((e.target as HTMLInputElement).value), muted: false })}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                class={`os-ac-icon-tile win10-tile ${state.brightness < 100 ? 'active' : ''}`}
                title="Toggle Brightness"
                {...tileHandlers()}
                onClick={() => windowStore.setPartial({ brightness: state.brightness > 40 ? 35 : 100 })}
              >
                <i class="hgi-stroke hgi-sun-01" />
              </button>
              <input
                type="range"
                class="os-ac-slider"
                min={25}
                max={100}
                value={state.brightness}
                style={{ '--slider-fill': `${((state.brightness - 25) / 75) * 100}%` } as Record<string, string>}
                onInput={(e) => windowStore.setPartial({ brightness: Number((e.target as HTMLInputElement).value) })}
              />
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}

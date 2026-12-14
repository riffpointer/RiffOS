import { useEffect, useState } from 'preact/hooks';
import { eventBus } from '../core/eventBus';
import { notificationService, type NotificationItem } from '../core/notificationService';

export function Toasts() {
  const [toasts, setToasts] = useState<readonly NotificationItem[]>(() => notificationService.listToasts());

  useEffect(() => {
    return eventBus.subscribe('notifications:updated', () => {
      setToasts([...notificationService.listToasts()]);
    });
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div class="os-toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} class="os-toast">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '13px' }}>{t.title}</strong>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: '#888' }}>
                {new Date(t.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#aaa', padding: 0 }}
                onClick={() => notificationService.dismissToast(t.id)}
              >
                <i class="ri-close-line" />
              </button>
            </div>
          </div>
          <div style={{ fontSize: '12px', color: '#ccc' }}>{t.message}</div>
          {t.actions && t.actions.length > 0 && (
            <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
              {t.actions.slice(0, 3).map((act, idx) => (
                <button
                  key={idx}
                  type="button"
                  class="os-btn"
                  style={{ padding: '2px 8px', fontSize: '11px' }}
                  onClick={() => act.onClick?.()}
                >
                  {act.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

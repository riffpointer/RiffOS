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
            <button
              type="button"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              onClick={() => notificationService.dismissToast(t.id)}
            >
              <i class="ri-close-line" />
            </button>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{t.message}</div>
        </div>
      ))}
    </div>
  );
}

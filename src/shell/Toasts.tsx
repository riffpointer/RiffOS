import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { eventBus } from '../core/eventBus';
import { notificationService, type NotificationItem } from '../core/notificationService';

export function Toasts() {
  const [toasts, setToasts] = useState<readonly NotificationItem[]>(() => notificationService.listToasts());

  useEffect(() => {
    return eventBus.subscribe('notifications:updated', () => {
      setToasts([...notificationService.listToasts()]);
    });
  }, []);

  const stack = useRef<HTMLDivElement>(null);
  const previous = useRef(new Map<HTMLElement, number>());
  useLayoutEffect(() => {
    const root = stack.current;
    if (!root) { previous.current.clear(); return; }
    const layout = () => {
      const cards = Array.from(root.children) as HTMLElement[];
      const height = root.clientHeight;
      let used = 0;
      const overflow = cards.findIndex(card => {
        used += card.offsetHeight + 8;
        return used - 8 > height;
      });
      const shift = Math.min(32, height / 2 / (cards.length - overflow));
      const positions = new Map<HTMLElement, number>();
      cards.forEach((card, index) => {
        const stacked = overflow >= 0 && index >= overflow;
        const depth = stacked ? cards.length - index - 1 : 0;
        Object.assign(card.style, {
          position: stacked ? 'absolute' : 'relative',
          width: '100%', bottom: stacked ? depth * shift + 'px' : '',
          zIndex: stacked ? String(2000 - depth) : '',
          visibility: depth > 20 ? 'hidden' : '',
        });
      });
      for (const card of cards) {
        const top = card.offsetTop;
        positions.set(card, top);
        const last = previous.current.get(card);
        if (last !== undefined && last !== top) {
          card.animate([{ transform: `translateY(${last - top}px)` }, { transform: 'none' }],
            { duration: 350, easing: 'cubic-bezier(.1,.9,.2,1)' });
        }
      }
      previous.current = positions;
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(root);
    return () => observer.disconnect();
  }, [toasts]);

  if (toasts.length === 0) return null;

  return (
    <div ref={stack} class="os-toast-stack" aria-live="polite">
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
                style={{ background: 'none', border: 'none', cursor: 'var(--cursor-pointer)', color: '#aaa', padding: 0 }}
                onClick={() => notificationService.dismissToast(t.id)}
              >
                <i class="hgi-stroke hgi-cancel-01" />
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

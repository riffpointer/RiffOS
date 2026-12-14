import { useEffect, useState } from 'preact/hooks';
import { wallpaperUrl, windowStore, useWindowStore } from '../core/windowStore';

export function LockScreen() {
  const state = useWindowStore();
  const [now, setNow] = useState(() => new Date());
  const [dragY, setDragY] = useState(0);

  useEffect(() => {
    if (!state.locked && !state.sleeping) return;
    setDragY(0);
    const t = setInterval(() => setNow(new Date()), 1000);
    const unlock = () => {
      if (state.sleeping) windowStore.setPartial({ sleeping: false });
      else if (state.locked) windowStore.setPartial({ locked: false });
    };
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      clearInterval(t);
      window.removeEventListener('keydown', unlock);
    };
  }, [state.locked, state.sleeping]);

  if (state.sleeping) {
    return (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9500,
          background: '#000',
          display: 'grid',
          placeItems: 'center',
          color: '#64748b',
          fontSize: '13px',
          cursor: 'var(--cursor-pointer)',
        }}
        onClick={() => windowStore.setPartial({ sleeping: false })}
      >
        Sleeping — Click or press any key to wake
      </div>
    );
  }

  if (!state.locked) return null;

  const wp = wallpaperUrl(state.lockWallpaper || state.wallpaper);

  const onPointerDown = (e: PointerEvent) => {
    const startY = e.clientY;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const delta = startY - ev.clientY;
      if (delta > 4) {
        moved = true;
        setDragY(delta);
      }
    };

    const onUp = (ev: PointerEvent) => {
      const delta = startY - ev.clientY;
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
      target.removeEventListener('pointercancel', onUp);
      if (!moved || delta > window.innerHeight * 0.22) {
        windowStore.setPartial({ locked: false });
      } else {
        setDragY(0);
      }
    };

    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
    target.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      class="os-lockscreen"
      style={{
        backgroundImage: `url("${wp}")`,
        transform: dragY > 0 ? `translateY(-${dragY}px)` : undefined,
        transition: dragY > 0 ? 'none' : 'transform 0.3s ease',
        touchAction: 'none',
      }}
      onPointerDown={onPointerDown}
    >
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: '72px', fontWeight: 700, letterSpacing: '-2px', lineHeight: 1 }}>
          {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}
        </div>
        <div style={{ fontSize: '20px', marginTop: '8px', opacity: 0.9 }}>
          {now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', opacity: 0.85 }}>
        <i class="hgi-stroke hgi-arrow-up-01" style={{ fontSize: '24px' }} />
        <span style={{ fontSize: '13px' }}>Press any key, click, or swipe up to unlock</span>
      </div>
    </div>
  );
}

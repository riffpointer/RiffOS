import { useEffect, useState } from 'preact/hooks';
import { windowStore, useWindowStore } from '../core/windowStore';

export function LockScreen() {
  const state = useWindowStore();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!state.locked && !state.sleeping) return;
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
          cursor: 'pointer',
        }}
        onClick={() => windowStore.setPartial({ sleeping: false })}
      >
        Sleeping — Click or press any key to wake
      </div>
    );
  }

  if (!state.locked) return null;

  const wp = state.lockWallpaper || state.wallpaper || 'res/default.svg';

  return (
    <div
      class="os-lockscreen"
      style={{ backgroundImage: `url("${wp}")` }}
      onClick={() => windowStore.setPartial({ locked: false })}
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
        <i class="ri-arrow-up-s-line" style={{ fontSize: '24px' }} />
        <span style={{ fontSize: '13px' }}>Click or press any key to unlock RiffOS</span>
      </div>
    </div>
  );
}

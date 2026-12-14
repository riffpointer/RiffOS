function applyTiltPress(el: HTMLElement, clientX: number, clientY: number) {
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const relX = clamp01((clientX - rect.left) / rect.width);
  const relY = clamp01((clientY - rect.top) / rect.height);
  const rotY = (relX - 0.5) * 24;
  const rotX = -(relY - 0.5) * 24;
  el.style.transform = `perspective(500px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(0.93)`;
}

function spawnRipple(el: HTMLElement, clientX: number, clientY: number) {
  const rect = el.getBoundingClientRect();
  const ripple = document.createElement('div');
  ripple.className = 'win10-tile-ripple';
  ripple.style.left = `${clientX - rect.left}px`;
  ripple.style.top = `${clientY - rect.top}px`;
  el.appendChild(ripple);
  ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
}

export function tileHandlers(opts: { tilt?: boolean; ripple?: boolean; glow?: boolean } = { tilt: true, ripple: true, glow: true }) {
  const tilt = opts.tilt ?? true;
  const ripple = opts.ripple ?? true;
  const glow = opts.glow ?? true;
  let pressing = false;

  return {
    onPointerDown: (e: PointerEvent) => {
      pressing = true;
      const el = e.currentTarget as HTMLElement;
      if (tilt) applyTiltPress(el, e.clientX, e.clientY);
      if (ripple) spawnRipple(el, e.clientX, e.clientY);
    },
    onPointerMove: (e: PointerEvent) => {
      const el = e.currentTarget as HTMLElement;
      if (glow) {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--glow-x', `${e.clientX - r.left}px`);
        el.style.setProperty('--glow-y', `${e.clientY - r.top}px`);
      }
      if (pressing && tilt) applyTiltPress(el, e.clientX, e.clientY);
    },
    onPointerUp: (e: PointerEvent) => {
      pressing = false;
      if (tilt) (e.currentTarget as HTMLElement).style.transform = '';
    },
    onPointerLeave: (e: PointerEvent) => {
      pressing = false;
      if (tilt) (e.currentTarget as HTMLElement).style.transform = '';
    },
  };
}

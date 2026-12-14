function trackPointer(event: PointerEvent) {
  const el = event.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  el.style.setProperty('--glow-x', event.clientX - rect.left + 'px');
  el.style.setProperty('--glow-y', event.clientY - rect.top + 'px');
}

export function tileHandlers() {
  return { onPointerMove: trackPointer, onPointerDown: trackPointer };
}

export function registerTileEffect(el: HTMLElement) {
  el.classList.add('win10-tile');
  el.addEventListener('pointermove', trackPointer);
  el.addEventListener('pointerdown', trackPointer);
}

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { windowStore, useWindowStore } from '../core/windowStore';
import { toHugeIcon } from '../core/hugeIcons';

function Preview({ id }: { id: string }) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const source = document.getElementById(id);
    if (!source) return;
    let frame = 0;
    const refresh = () => {
      frame = 0;
      const width = source.offsetWidth, height = source.offsetHeight;
      if (!width || !height) return;
      const scale = Math.min(178 / width, 108 / height);
      const clone = source.cloneNode(true) as HTMLElement;
      clone.removeAttribute('id');
      clone.inert = true;
      clone.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
      clone.classList.remove('minimized', 'closing', 'modal-flash');
      clone.querySelector('.os-window-controls')?.remove();
      Object.assign(clone.style, {
        position: 'absolute', left: (178 - width * scale) / 2 + 'px', top: (108 - height * scale) / 2 + 'px',
        width: width + 'px', height: height + 'px', transform: 'scale(' + scale + ')',
        transition: 'none', opacity: '1', zIndex: 'auto',
      });
      viewport.current?.replaceChildren(clone);
    };
    refresh();
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(refresh);
    });
    observer.observe(source, { attributes: true, childList: true, characterData: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [id]);
  return <div ref={viewport} class="gos-switcher-preview" aria-hidden="true" />;
}

export function Switcher() {
  const state = useWindowStore();
  const [idx, setIdx] = useState(0);

  const windows = state.windows.filter(w => !w.closing).sort((a, b) => b.zIndex - a.zIndex);

  useEffect(() => {
    if (!state.switcherOpen) return;
    setIdx(windows.length > 1 ? 1 : 0);
  }, [state.switcherOpen]);

  useEffect(() => {
    if (!state.switcherOpen) return;
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        const chosen = windows[idx];
        windowStore.setPartial({ switcherOpen: false });
        if (chosen) windowStore.focusWindow(chosen.id);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && e.shiftKey) {
        e.preventDefault();
        setIdx((i) => (windows.length ? (i + 1) % windows.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = windows[idx];
        windowStore.setPartial({ switcherOpen: false });
        if (chosen) windowStore.focusWindow(chosen.id);
      } else if (e.key === 'Escape') {
        windowStore.setPartial({ switcherOpen: false });
      }
    };
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [state.switcherOpen, idx, windows.length]);

  const visible = state.switcherOpen && windows.length > 0;
  return (
    <>
      <div class={`gos-switcher-overlay ${visible ? 'active' : ''}`} />
      <div class={`gos-switcher ${visible ? 'active' : ''}`}
        onClick={() => windowStore.setPartial({ switcherOpen: false })}>
        {visible && windows.map((win, i) => (
          <button key={win.id} type="button"
            class={`gos-switcher-thumb ${i === idx ? 'selected' : ''}`}
            style={{ animationDelay: i * 30 + 'ms' }}
            onClick={() => windowStore.focusWindow(win.id)}>
            <Preview id={win.id} />
            <span class="gos-switcher-label"><i class={toHugeIcon(win.icon)} />{win.title}</span>
          </button>
        ))}
      </div>
    </>
  );
}

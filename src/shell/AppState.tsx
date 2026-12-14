import { render, type ComponentChildren } from 'preact';
import { windowStore, type WindowInstance } from '../core/windowStore';
import { toHugeIcon } from '../core/hugeIcons';

interface StateProps {
  icon: string;
  title: string;
  detail: string;
  error?: boolean;
  children?: ComponentChildren;
}

export function AppState({ icon, title, detail, error, children }: StateProps) {
  return (
    <div class={`os-state ${error ? 'is-error' : ''}`} role={error ? 'alert' : 'status'}>
      <i class={icon} aria-hidden="true" />
      <strong>{title}</strong>
      <p>{detail}</p>
      {children && <div class="os-state-actions">{children}</div>}
    </div>
  );
}

export function stateElement(props: StateProps) {
  const wrap = document.createElement('div');
  wrap.className = 'os-state-wrap';
  render(<AppState {...props} />, wrap);
  return wrap;
}

export function AppUnavailable({ win, retry }: { win: WindowInstance; retry?: () => void }) {
  return (
    <AppState icon={retry ? 'hgi-stroke hgi-alert-circle' : 'hgi-stroke hgi-grid-view'} error
      title={retry ? 'Couldn’t open ' + win.title : 'App unavailable'}
      detail={retry ? 'Try opening the app again. If the problem continues, close this window and reopen RiffOS.'
        : 'RiffOS couldn’t find “' + win.appId + '”. Search your installed apps for another way to continue.'}>
      <button class="os-btn primary" onClick={retry ?? (() => {
        windowStore.closeWindow(win.id);
        windowStore.setPartial({ searchOpen: true });
      })}>
        <i class={retry ? 'hgi-stroke hgi-refresh' : 'hgi-stroke hgi-search-01'} />{retry ? 'Try again' : 'Find an app'}
      </button>
      <button class="os-btn" onClick={() => windowStore.closeWindow(win.id)}>Close</button>
    </AppState>
  );
}

export function AppLoading({ win }: { win: WindowInstance }) {
  return (
    <div class="os-loading" role="status" aria-busy="true">
      <i class={toHugeIcon(win.icon)} aria-hidden="true" />
      <span>Opening {win.title}…</span>
      <div class="os-shimmer" />
    </div>
  );
}

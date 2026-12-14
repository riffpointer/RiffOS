import { useRef } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { processManager } from '../core/processManager';
import { tileHandlers } from '../core/tileEffect';
import { windowStore } from '../core/windowStore';

const groups = [
  { title: 'Productivity', ids: ['filemanager', 'notepad', 'assistant'] },
  { title: 'System tools', ids: ['controlpanel', 'taskmanager', 'cmd'] },
];

export function StartMenu() {
  const panel = useRef<HTMLDivElement>(null);
  const apps = appRegistry.getAll().sort((a, b) => a.name.localeCompare(b.name));
  const close = () => panel.current?.hidePopover();
  const launch = (id: string) => {
    close();
    processManager.launchApp(id);
  };

  return (
    <>
      <button type="button" class="os-taskbar-search os-start-button" title="RiffOS apps"
        {...{ popovertarget: 'start-panel' }}
        onClick={() => windowStore.setPartial({ searchOpen: false, actionCentreOpen: false })}>
        <i class="ri-pulse-fill" />
      </button>
      <div ref={panel} tabIndex={-1} onToggle={e => { if (e.currentTarget.matches(':popover-open')) e.currentTarget.focus(); }} id="start-panel" class="os-start" {...{ popover: 'auto' }}
        onKeyDown={e => {
          if (e.key.length !== 1 || e.ctrlKey || e.altKey || e.metaKey || !e.key.trim()) return;
          e.preventDefault();
          close();
          windowStore.setPartial({ searchOpen: true, searchText: e.key });
        }}>
        <div class="os-start-rail">
          <button title="Lock" onClick={() => { close(); windowStore.setPartial({ locked: true }); }}><i class="ri-user-line" /></button>
          <button title="Sleep" onClick={() => { close(); windowStore.setPartial({ sleeping: true }); }}><i class="ri-shut-down-line" /></button>
        </div>
        <div class="os-start-list">
          {apps.map((app, i) => (
            <div key={app.id}>
              {app.name[0] !== apps[i - 1]?.name[0] && <div class="os-start-letter">{app.name[0]}</div>}
              <button onClick={() => launch(app.id)}>
                <i class={app.icon} style={{ color: app.color }} />{app.name}
              </button>
            </div>
          ))}
        </div>
        <div class="os-start-groups">
          {groups.map(group => (
            <section key={group.title}>
              <h2>{group.title}</h2>
              {group.ids.map(id => {
                const app = appRegistry.get(id);
                return app && <button key={id} class="win10-tile" {...tileHandlers()} onClick={() => launch(id)}>
                  <i class={app.icon} /><span>{app.name}</span>
                </button>;
              })}
            </section>
          ))}
        </div>
      </div>
    </>
  );
}

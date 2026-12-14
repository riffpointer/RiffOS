import { useState } from 'preact/hooks';
import { appRegistry, type AppProps } from '../core/appRegistry';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
import { windowStore, useWindowStore } from '../core/windowStore';

type Section = 'background' | 'appearance' | 'windows' | 'apps' | 'system';

const STOCK_WALLPAPERS = [
  { name: 'RiffOS Default', url: 'res/default.svg' },
  { name: 'Midnight Mesh', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1600&q=80' },
  { name: 'Aurora Peaks', url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?w=1600&q=80' },
  { name: 'Deep Ocean', url: 'https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=1600&q=80' },
];

export default function ControlPanelApp({ args }: AppProps) {
  const initialSec = (args as { section?: Section } | undefined)?.section ?? 'background';
  const [section, setSection] = useState<Section>(initialSec);
  const state = useWindowStore();

  const [theme, setTheme] = useState<string>(() =>
    registry.get('Software.GlitterOS.Personalization.Theme', 'dark')
  );
  const [accent, setAccent] = useState<string>(() =>
    registry.get('Software.GlitterOS.Personalization.AccentColor', '#3b82f6')
  );
  const [snapping, setSnapping] = useState<boolean>(() =>
    registry.get('Software.GlitterOS.WindowManager.WindowSnapping', true)
  );
  const [restoreSession, setRestoreSession] = useState<boolean>(() =>
    registry.get('Software.GlitterOS.System.RestoreSession', true)
  );
  const [extMap, setExtMap] = useState<Record<string, string>>(() =>
    registry.get('Software.GlitterOS.Explorer.Defaults.Extensions', {})
  );

  const applyTheme = (next: string) => {
    setTheme(next);
    registry.set('Software.GlitterOS.Personalization.Theme', next);
    if (next === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', next);
  };

  const applyAccent = (color: string) => {
    setAccent(color);
    registry.set('Software.GlitterOS.Personalization.AccentColor', color);
    document.documentElement.style.setProperty('--accent', color);
  };

  const uploadWallpaper = (target: 'home' | 'lock') => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const maxW = 1920;
          const scale = Math.min(1, maxW / img.width);
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          windowStore.setWallpaper(dataUrl, target);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const apps = appRegistry.getAll();

  return (
    <div class="app-split">
      <aside class="app-sidebar">
        {(
          [
            ['background', 'ri-image-line', 'Background'],
            ['appearance', 'ri-palette-line', 'Appearance'],
            ['windows', 'ri-window-line', 'Windows'],
            ['apps', 'ri-apps-line', 'Applications'],
            ['system', 'ri-computer-line', 'System'],
          ] as const
        ).map(([id, icon, label]) => (
          <button
            key={id}
            type="button"
            class={`app-sidebar-item ${section === id ? 'active' : ''}`}
            onClick={() => setSection(id)}
          >
            <i class={icon} />
            <span>{label}</span>
          </button>
        ))}
      </aside>

      <div class="app-main" style={{ padding: '20px' }}>
        {section === 'background' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 style={{ margin: 0, fontSize: '18px' }}>Background & Wallpapers</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '12px' }}>
              {STOCK_WALLPAPERS.map((wp) => (
                <div
                  key={wp.url}
                  style={{
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                    border: state.wallpaper === wp.url ? '2px solid var(--accent)' : '1px solid var(--border-color)',
                    background: 'var(--bg-subtle)',
                  }}
                >
                  <div
                    style={{
                      height: '96px',
                      backgroundImage: `url("${wp.url}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      cursor: 'pointer',
                    }}
                    onClick={() => windowStore.setWallpaper(wp.url, 'home')}
                  />
                  <div style={{ padding: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
                    <span>{wp.name}</span>
                    <button
                      type="button"
                      class="os-btn"
                      style={{ padding: '2px 6px', fontSize: '11px' }}
                      onClick={() => windowStore.setWallpaper(wp.url, 'lock')}
                    >
                      Set Lock
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '10px' }}>
              <button type="button" class="os-btn primary" onClick={() => uploadWallpaper('home')}>
                <i class="ri-upload-2-line" /> Upload Desktop Wallpaper
              </button>
              <button type="button" class="os-btn" onClick={() => uploadWallpaper('lock')}>
                <i class="ri-lock-line" /> Upload Lock Wallpaper
              </button>
            </div>
          </div>
        )}

        {section === 'appearance' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '420px' }}>
            <h2 style={{ margin: 0, fontSize: '18px' }}>Appearance</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
              <span>Color Theme</span>
              <select class="os-input" value={theme} onChange={(e) => applyTheme((e.target as HTMLSelectElement).value)}>
                <option value="system">System Default</option>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px' }}>
              <span>Accent Color</span>
              <input type="color" value={accent} onInput={(e) => applyAccent((e.target as HTMLInputElement).value)} />
            </label>
          </div>
        )}

        {section === 'windows' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <h2 style={{ margin: 0, fontSize: '18px' }}>Window Management</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={snapping}
                onChange={(e) => {
                  const v = (e.target as HTMLInputElement).checked;
                  setSnapping(v);
                  registry.set('Software.GlitterOS.WindowManager.WindowSnapping', v);
                }}
              />
              <span>Enable edge window snapping (drag to top, left, or right edge)</span>
            </label>
          </div>
        )}

        {section === 'apps' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <h2 style={{ margin: 0, fontSize: '18px' }}>Installed Applications</h2>
            <table class="os-table">
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Executable</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <i class={app.icon} style={{ color: app.color, marginRight: '8px' }} />
                      {app.name}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{app.exe}</td>
                    <td>
                      <button
                        type="button"
                        class="os-btn"
                        style={{ padding: '3px 10px', fontSize: '12px' }}
                        onClick={() => processManager.launchApp(app.id)}
                      >
                        Launch
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 style={{ margin: '8px 0 0', fontSize: '15px' }}>Default Extension Associations</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
              {Object.entries(extMap).map(([ext, appId]) => (
                <label key={ext} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                  <span style={{ width: '52px', fontFamily: 'var(--font-mono)' }}>.{ext}</span>
                  <select
                    class="os-input"
                    value={appId}
                    onChange={(e) => {
                      const val = (e.target as HTMLSelectElement).value;
                      const next = { ...extMap, [ext]: val };
                      setExtMap(next);
                      registry.set(`Software.GlitterOS.Explorer.Defaults.Extensions.${ext}`, val);
                    }}
                  >
                    {apps.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}

        {section === 'system' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
            <h2 style={{ margin: 0, fontSize: '18px' }}>System</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={restoreSession}
                onChange={(e) => {
                  const v = (e.target as HTMLInputElement).checked;
                  setRestoreSession(v);
                  registry.set('Software.GlitterOS.System.RestoreSession', v);
                }}
              />
              <span>Restore open windows on startup</span>
            </label>
            <div style={{ padding: '12px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div><strong>OS:</strong> RiffOS 2.0 (Preact + TypeScript)</div>
              <div><strong>Platform:</strong> {navigator.platform}</div>
              <div><strong>Logical Cores:</strong> {navigator.hardwareConcurrency || 'N/A'}</div>
              <div><strong>User Agent:</strong> {navigator.userAgent}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

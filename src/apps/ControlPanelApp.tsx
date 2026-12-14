import { useState } from 'preact/hooks';
import { appRegistry, type AppProps } from '../core/appRegistry';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
import { tileHandlers } from '../core/tileEffect';
import { windowStore, useWindowStore } from '../core/windowStore';

type Section = 'background' | 'appearance' | 'windows' | 'system' | 'apps' | 'privacy';

const STOCK_WALLPAPERS = [
  { name: 'Mountain Lake', url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1600&q=80' },
  { name: 'Starry Night', url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1600&q=80' },
  { name: 'Cyberpunk City', url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1600&q=80' },
  { name: 'Abstract Flow', url: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=1600&q=80' },
  { name: 'Foggy Forest', url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?w=1600&q=80' },
  { name: 'Desert Dunes', url: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?w=1600&q=80' },
  { name: 'RiffOS Default', url: 'res/wall.webp' },
];

const DEFAULT_EXTENSIONS = ['txt', 'md', 'smc', 'html', 'js', 'css', 'json', 'bat', 'jpg', 'png', 'mp3', 'mp4', 'log'];

export default function ControlPanelApp({ args }: AppProps) {
  const initialSec = (args as { section?: Section } | undefined)?.section ?? 'background';
  const [section, setSection] = useState<Section>(initialSec);
  const [wpSource, setWpSource] = useState<'unsplash' | 'custom'>('unsplash');
  const [appsTab, setAppsTab] = useState<'installed' | 'defaults'>('installed');
  const [, setTick] = useState(0);
  const state = useWindowStore();

  const [theme, setTheme] = useState<string>(() =>
    registry.get('Software.GlitterOS.Personalization.Theme', 'dark')
  );
  const [accent, setAccent] = useState<string>(() =>
    registry.get('Software.GlitterOS.Personalization.AccentColor', '#0078d7')
  );
  const [showSplash, setShowSplash] = useState<boolean>(() =>
    registry.get('Software.GlitterOS.Personalization.ShowSplash', false)
  );
  const [snapping, setSnapping] = useState<boolean>(() =>
    registry.get('Software.GlitterOS.System.WindowSnapping', true)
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

  const chooseWallpaperTarget = async (url: string, name: string) => {
    const res = await windowStore.messageBox(
      'Set Wallpaper',
      `Set "${name}" as your Home screen wallpaper? (Choose No for Lock screen)`,
      { buttons: 'yesnocancel', icon: 'ri-image-line' }
    );
    if (res === 'yes') windowStore.setWallpaper(url, 'home');
    else if (res === 'no') windowStore.setWallpaper(url, 'lock');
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
  const isCustomWp = state.wallpaper.startsWith('data:');

  return (
    <div class="app-split" style={{ background: '#1c1c1c' }}>
      <aside class="app-sidebar" style={{ width: '215px', background: '#222222', borderRight: '1px solid #333', padding: '8px 0' }}>
        {(
          [
            ['background', 'ri-image-line', 'Background'],
            ['appearance', 'ri-palette-line', 'Appearance'],
            ['windows', 'ri-window-line', 'Window Management'],
            ['system', 'ri-computer-line', 'System'],
            ['apps', 'ri-apps-line', 'Applications'],
            ['privacy', 'ri-shield-keyhole-line', 'Privacy & Security'],
          ] as const
        ).map(([id, icon, label]) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              class="win10-tile"
              {...tileHandlers()}
              onClick={() => setSection(id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                width: '100%',
                padding: '11px 16px',
                border: 'none',
                borderLeft: active ? '3px solid var(--accent)' : '3px solid transparent',
                background: active ? 'var(--accent-soft)' : 'transparent',
                color: '#fff',
                fontSize: '13px',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <i class={icon} style={{ fontSize: '16px', opacity: 0.9 }} />
              <span>{label}</span>
            </button>
          );
        })}
      </aside>

      <div class="app-main" style={{ padding: '24px 28px', background: '#1c1c1c' }}>
        {section === 'background' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 300 }}>Background</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
              <span style={{ fontSize: '13px', color: '#ccc', width: '90px' }}>Wallpaper Source</span>
              <select
                class="os-input"
                style={{ flex: 1, background: '#2b2b2b' }}
                value={wpSource}
                onChange={(e) => setWpSource((e.target as HTMLSelectElement).value as 'unsplash' | 'custom')}
              >
                <option value="unsplash">Unsplash</option>
                <option value="custom">Upload My Own</option>
              </select>
            </div>

            {wpSource === 'unsplash' ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px' }}>
                {STOCK_WALLPAPERS.map((wp) => (
                  <div
                    key={wp.url}
                    class="win10-tile"
                    {...tileHandlers({ tilt: true, ripple: true, glow: false })}
                    title={wp.name}
                    style={{
                      aspectRatio: '16 / 9',
                      backgroundImage: `url("${wp.url}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      border: state.wallpaper === wp.url ? '2px solid var(--accent)' : '1px solid #333',
                      cursor: 'pointer',
                    }}
                    onClick={() => void chooseWallpaperTarget(wp.url, wp.name)}
                  />
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {isCustomWp && (
                  <div
                    style={{
                      height: '160px',
                      backgroundImage: `url("${state.wallpaper}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                      border: '1px solid #444',
                    }}
                  />
                )}
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button type="button" class="os-btn primary" onClick={() => uploadWallpaper('home')}>
                    <i class="ri-upload-2-line" /> Upload Desktop Wallpaper
                  </button>
                  <button type="button" class="os-btn" onClick={() => uploadWallpaper('lock')}>
                    <i class="ri-lock-line" /> Upload Lock Wallpaper
                  </button>
                  {isCustomWp && (
                    <button
                      type="button"
                      class="os-btn danger"
                      onClick={() => windowStore.setWallpaper('res/wall.webp', 'home')}
                    >
                      Remove custom wallpaper
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {section === 'appearance' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxWidth: '420px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 300 }}>Appearance</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showSplash}
                onChange={(e) => {
                  const v = (e.target as HTMLInputElement).checked;
                  setShowSplash(v);
                  registry.set('Software.GlitterOS.Personalization.ShowSplash', v);
                }}
              />
              <span>Show application splash screens</span>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
              <span>Color Theme</span>
              <select class="os-input" value={theme} onChange={(e) => applyTheme((e.target as HTMLSelectElement).value)}>
                <option value="dark">Dark (Windows 10 Default)</option>
                <option value="light">Light</option>
                <option value="system">System Preference</option>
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
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 300 }}>Window Management</h2>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '13px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={snapping}
                onChange={(e) => {
                  const v = (e.target as HTMLInputElement).checked;
                  setSnapping(v);
                  registry.set('Software.GlitterOS.System.WindowSnapping', v);
                  registry.set('Software.GlitterOS.WindowManager.WindowSnapping', v);
                }}
              />
              <span>Enable edge window snapping (drag to top, left, or right edge)</span>
            </label>
          </div>
        )}

        {section === 'apps' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 300 }}>Applications</h2>
            <div style={{ display: 'flex', gap: '16px', borderBottom: '1px solid #333' }}>
              <button
                type="button"
                style={{
                  background: 'none',
                  border: 'none',
                  borderBottom: appsTab === 'installed' ? '2px solid var(--accent)' : '2px solid transparent',
                  padding: '8px 4px',
                  fontSize: '13px',
                  cursor: 'pointer',
                  color: appsTab === 'installed' ? '#fff' : '#999',
                }}
                onClick={() => setAppsTab('installed')}
              >
                Installed Apps
              </button>
              <button
                type="button"
                style={{
                  background: 'none',
                  border: 'none',
                  borderBottom: appsTab === 'defaults' ? '2px solid var(--accent)' : '2px solid transparent',
                  padding: '8px 4px',
                  fontSize: '13px',
                  cursor: 'pointer',
                  color: appsTab === 'defaults' ? '#fff' : '#999',
                }}
                onClick={() => setAppsTab('defaults')}
              >
                Default Apps
              </button>
            </div>

            {appsTab === 'installed' ? (
              <table class="os-table">
                <thead>
                  <tr>
                    <th>Application</th>
                    <th>Executable</th>
                    <th>Type</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map((app) => (
                    <tr key={app.id} onDblClick={() => processManager.launchApp(app.id)}>
                      <td>
                        <i class={app.icon} style={{ marginRight: '8px' }} />
                        {app.name}
                      </td>
                      <td style={{ color: '#999' }}>{app.exe}</td>
                      <td style={{ color: '#999' }}>System App</td>
                      <td style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" class="os-btn" style={{ padding: '2px 8px', fontSize: '12px' }} onClick={() => processManager.launchApp(app.id)}>
                          Open
                        </button>
                        <button
                          type="button"
                          class="os-btn danger"
                          style={{ padding: '2px 8px', fontSize: '12px' }}
                          onClick={async () => {
                            const res = await windowStore.messageBox('Uninstall', `Uninstall ${app.name}?`, { buttons: 'yesno', icon: 'ri-delete-bin-line' });
                            if (res === 'yes') {
                              appRegistry.unregister(app.id);
                              setTick((t) => t + 1);
                            }
                          }}
                        >
                          Uninstall
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}>
                {DEFAULT_EXTENSIONS.map((ext) => (
                  <label key={ext} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                    <span style={{ width: '56px', fontFamily: 'var(--font-mono)' }}>.{ext}</span>
                    <select
                      class="os-input"
                      value={extMap[ext] ?? 'notepad'}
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
            )}
          </div>
        )}

        {section === 'system' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '13px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 300 }}>System</h2>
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
            <div style={{ padding: '14px', background: '#252526', border: '1px solid #333', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div><strong>Device Name:</strong> RiffOS-PC</div>
              <div><strong>OS:</strong> RiffOS 2.0</div>
              <div><strong>Platform:</strong> {navigator.platform}</div>
              <div><strong>Logical Cores:</strong> {navigator.hardwareConcurrency || 'N/A'}</div>
              <div><strong>Device Memory:</strong> {(navigator as unknown as { deviceMemory?: number }).deviceMemory ? `${(navigator as unknown as { deviceMemory?: number }).deviceMemory} GB` : 'N/A'}</div>
              <div><strong>Screen:</strong> {window.screen.width} × {window.screen.height} ({window.screen.colorDepth}-bit)</div>
              <div><strong>Language:</strong> {navigator.language}</div>
              <div><strong>Timezone:</strong> {Intl.DateTimeFormat().resolvedOptions().timeZone}</div>
              <div><strong>Online:</strong> {navigator.onLine ? 'Yes' : 'No'}</div>
            </div>
          </div>
        )}

        {section === 'privacy' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '240px', color: '#999', gap: '10px' }}>
            <i class="ri-shield-keyhole-line" style={{ fontSize: '42px', color: 'var(--accent)' }} />
            <div style={{ fontSize: '15px', fontWeight: 600, color: '#fff' }}>Privacy & Security</div>
            <div style={{ fontSize: '13px' }}>All RiffOS data is stored locally in your browser.</div>
          </div>
        )}
      </div>
    </div>
  );
}

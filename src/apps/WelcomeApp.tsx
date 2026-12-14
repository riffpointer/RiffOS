import { useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { notificationService } from '../core/notificationService';

export default function WelcomeApp(_props: AppProps) {
  const [checked, setChecked] = useState(true);
  const [radio, setRadio] = useState('b');
  const [progress, setProgress] = useState(65);
  const [text, setText] = useState('RiffOS 2.0');

  return (
    <div class="app-main" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div>
        <h2 style={{ margin: '0 0 4px', fontSize: '18px' }}>RiffOS Widget Gallery</h2>
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
          Clean, native-first Preact controls with zero Bootstrap overhead.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px' }}>
        <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <strong style={{ fontSize: '13px' }}>Buttons & Notifications</strong>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              class="os-btn primary"
              onClick={() => notificationService.notify({ title: 'Widget Gallery', message: 'Hello from RiffOS!' })}
            >
              Send Toast
            </button>
            <button type="button" class="os-btn" onClick={() => setProgress((p) => (p + 15) % 105)}>
              Advance Progress
            </button>
          </div>
        </div>

        <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
          <strong>Checkboxes & Radios</strong>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={checked} onChange={(e) => setChecked((e.target as HTMLInputElement).checked)} />
            <span>Hardware Acceleration ({checked ? 'On' : 'Off'})</span>
          </label>
          <div style={{ display: 'flex', gap: '12px' }}>
            {(['a', 'b', 'c'] as const).map((opt) => (
              <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                <input type="radio" name="wg-radio" checked={radio === opt} onChange={() => setRadio(opt)} />
                <span>Option {opt.toUpperCase()}</span>
              </label>
            ))}
          </div>
        </div>

        <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
          <strong>Progress & Slider ({progress}%)</strong>
          <progress value={progress} max={100} style={{ width: '100%' }} />
          <input type="range" min={0} max={100} value={progress} onInput={(e) => setProgress(Number((e.target as HTMLInputElement).value))} />
        </div>

        <div style={{ padding: '14px', borderRadius: 'var(--radius-md)', background: 'var(--bg-subtle)', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
          <strong>Text Input</strong>
          <input type="text" class="os-input" value={text} onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        </div>
      </div>
    </div>
  );
}

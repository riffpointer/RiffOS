import { useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { notificationService } from '../core/notificationService';

const LIST_ITEMS = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'];

export default function WelcomeApp(_props: AppProps) {
  const [checked, setChecked] = useState(true);
  const [radio, setRadio] = useState('A');
  const [progress, setProgress] = useState(45);
  const [selectedItem, setSelectedItem] = useState('Alpha');
  const [configKey, setConfigKey] = useState('GLTR-1234-X99');

  return (
    <div class="app-main" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '16px', fontSize: '13px' }}>
      <fieldset style={{ border: '1px solid var(--border-color)', padding: '12px', margin: 0 }}>
        <legend style={{ padding: '0 6px', color: 'var(--text-muted)', fontSize: '12px' }}>Basic Controls</legend>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <button type="button" class="os-btn" onClick={() => setProgress((p) => (p + 15) % 105)}>
            Command 1
          </button>
          <button
            type="button"
            class="os-btn"
            onClick={() => notificationService.notify({ title: 'Widget Gallery', message: 'Command 2 executed.' })}
          >
            Command 2
          </button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '8px' }}>
          <input type="checkbox" checked={checked} onChange={(e) => setChecked((e.target as HTMLInputElement).checked)} />
          <span>Enable Advanced Features</span>
        </label>
        <div style={{ display: 'flex', gap: '16px' }}>
          {(['A', 'B'] as const).map((opt) => (
            <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="radio" name="w32-radio" checked={radio === opt} onChange={() => setRadio(opt)} />
              <span>Option {opt}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset style={{ border: '1px solid #3c3c3c', padding: '12px', margin: 0 }}>
        <legend style={{ padding: '0 6px', color: '#999', fontSize: '12px' }}>Progress & Feedback</legend>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ width: '100%', height: '16px', background: '#111111', border: '1px solid #3c3c3c' }}>
            <div style={{ width: `${progress}%`, height: '100%', background: 'var(--accent)', transition: 'width 0.2s ease' }} />
          </div>
          <span style={{ color: '#999', fontSize: '12px' }}>System processing: {progress}%</span>
        </div>
      </fieldset>

      <fieldset style={{ border: '1px solid var(--border-color)', padding: '12px', margin: 0 }}>
        <legend style={{ padding: '0 6px', color: 'var(--text-muted)', fontSize: '12px' }}>Selection & Configuration</legend>
        <div style={{ border: '1px solid #3c3c3c', marginBottom: '10px', background: '#111111' }}>
          {LIST_ITEMS.map((item) => (
            <div
              key={item}
              onClick={() => setSelectedItem(item)}
              style={{
                padding: '5px 10px',
                cursor: 'pointer',
                background: selectedItem === item ? 'var(--accent)' : 'transparent',
                color: selectedItem === item ? '#fff' : undefined,
              }}
            >
              {item}
            </div>
          ))}
        </div>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <span>Configuration Key:</span>
          <input
            type="text"
            class="os-input"
            value={configKey}
            onInput={(e) => setConfigKey((e.target as HTMLInputElement).value)}
          />
        </label>
      </fieldset>
    </div>
  );
}

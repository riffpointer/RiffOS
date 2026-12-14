import { useEffect, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { eventBus } from '../core/eventBus';
import { registry } from '../core/registry';
import { windowStore } from '../core/windowStore';

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export default function RegeditApp(_props: AppProps) {
  const [selectedPath, setSelectedPath] = useState('Software.GlitterOS');
  const [, setTick] = useState(0);

  useEffect(() => {
    const u1 = eventBus.subscribe('registry:set', () => setTick((t) => t + 1));
    const u2 = eventBus.subscribe('registry:delete', () => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const root = registry.getAll();
  const currentNode = registry.get<Record<string, unknown>>(selectedPath, {});

  const renderTree = (obj: Record<string, unknown>, prefix = '', depth = 0) => {
    return Object.entries(obj)
      .filter(([, val]) => isPlainObj(val))
      .map(([key, val]) => {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        const active = selectedPath === fullPath;
        return (
          <div key={fullPath}>
            <button
              type="button"
              class={`app-sidebar-item ${active ? 'active' : ''}`}
              style={{ width: '100%', paddingLeft: `${8 + depth * 14}px` }}
              onClick={() => setSelectedPath(fullPath)}
            >
              <i class="ri-folder-2-line" />
              <span>{key}</span>
            </button>
            {renderTree(val as Record<string, unknown>, fullPath, depth + 1)}
          </div>
        );
      });
  };

  const entries = isPlainObj(currentNode)
    ? Object.entries(currentNode).filter(([, v]) => !isPlainObj(v))
    : [];

  const addValue = async () => {
    const key = await windowStore.inputDialog('New Registry Value', 'Value name:');
    if (!key) return;
    const raw = await windowStore.inputDialog('Value Data', `Data for ${key}:`, '');
    if (raw === null) return;
    let parsed: unknown = raw;
    if (raw === 'true') parsed = true;
    else if (raw === 'false') parsed = false;
    else if (raw !== '' && !Number.isNaN(Number(raw))) parsed = Number(raw);
    registry.set(`${selectedPath}.${key}`, parsed);
  };

  const addKey = async () => {
    const key = await windowStore.inputDialog('New Subkey', 'Key name:');
    if (!key) return;
    registry.set(`${selectedPath}.${key}`, {});
    setSelectedPath(`${selectedPath}.${key}`);
  };

  return (
    <div class="app-shell">
      <div class="app-toolbar">
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', flex: 1 }}>{selectedPath}</span>
        <button type="button" class="os-btn" onClick={() => void addKey()}>
          <i class="ri-folder-add-line" /> New Key
        </button>
        <button type="button" class="os-btn primary" onClick={() => void addValue()}>
          <i class="ri-add-line" /> New Value
        </button>
      </div>

      <div class="app-split">
        <aside class="app-sidebar" style={{ width: '240px' }}>
          {renderTree(root)}
        </aside>
        <div class="app-main">
          <table class="os-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Data</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {entries.map(([k, v]) => (
                <tr key={k}>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{k}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{typeof v === 'number' ? 'REG_DWORD' : 'REG_SZ'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', maxWidth: '260px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                  </td>
                  <td style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      class="os-btn"
                      style={{ padding: '2px 8px', fontSize: '12px' }}
                      onClick={async () => {
                        const next = await windowStore.inputDialog('Edit Value', k, typeof v === 'object' ? JSON.stringify(v) : String(v));
                        if (next === null) return;
                        try {
                          registry.set(`${selectedPath}.${k}`, JSON.parse(next));
                        } catch {
                          registry.set(`${selectedPath}.${k}`, next);
                        }
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      class="os-btn danger"
                      style={{ padding: '2px 8px', fontSize: '12px' }}
                      onClick={() => registry.delete(`${selectedPath}.${k}`)}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

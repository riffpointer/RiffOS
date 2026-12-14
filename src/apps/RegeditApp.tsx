import { useEffect, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { eventBus } from '../core/eventBus';
import { registry } from '../core/registry';
import { windowStore } from '../core/windowStore';

function isPlainObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function getRegType(v: unknown): string {
  if (typeof v === 'number' || typeof v === 'boolean') return 'REG_DWORD';
  if (Array.isArray(v)) return 'REG_MULTI_SZ';
  if (v === null || v === undefined) return 'REG_NONE';
  return 'REG_SZ';
}

export default function RegeditApp({ winId }: AppProps) {
  const [selectedPath, setSelectedPath] = useState('Software.GlitterOS');
  const [addrBar, setAddrBar] = useState('Computer\\Software\\GlitterOS');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [, setTick] = useState(0);

  useEffect(() => {
    setAddrBar(selectedPath ? `Computer\\${selectedPath.replace(/\./g, '\\')}` : 'Computer');
  }, [selectedPath]);

  useEffect(() => {
    const u1 = eventBus.subscribe('registry:set', () => setTick((t) => t + 1));
    const u2 = eventBus.subscribe('registry:delete', () => setTick((t) => t + 1));
    return () => {
      u1();
      u2();
    };
  }, []);

  const root = registry.getAll();
  const currentNode = selectedPath ? registry.get<Record<string, unknown>>(selectedPath, {}) : root;

  const toggleCollapse = (path: string) => {
    const next = new Set(collapsed);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setCollapsed(next);
  };

  const renderTree = (obj: Record<string, unknown>, prefix = '', depth = 1) => {
    return Object.entries(obj)
      .filter(([, val]) => isPlainObj(val))
      .map(([key, val]) => {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        const active = selectedPath === fullPath;
        const isCollapsed = collapsed.has(fullPath);
        const hasSub = Object.values(val as Record<string, unknown>).some(isPlainObj);
        return (
          <div key={fullPath}>
            <div style={{ display: 'flex', alignItems: 'center', paddingLeft: `${depth * 12}px` }}>
              {hasSub ? (
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', fontSize: '11px' }}
                  onClick={() => toggleCollapse(fullPath)}
                >
                  <i class={isCollapsed ? 'ri-arrow-right-s-fill' : 'ri-arrow-down-s-fill'} />
                </button>
              ) : (
                <span style={{ width: '15px' }} />
              )}
              <button
                type="button"
                class={`app-sidebar-item ${active ? 'active' : ''}`}
                style={{ flex: 1, padding: '4px 6px' }}
                onClick={() => setSelectedPath(fullPath)}
              >
                <i class="ri-folder-2-line" />
                <span>{key}</span>
              </button>
            </div>
            {!isCollapsed && renderTree(val as Record<string, unknown>, fullPath, depth + 1)}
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
    registry.set(selectedPath ? `${selectedPath}.${key}` : key, parsed);
  };

  const addKey = async () => {
    const key = await windowStore.inputDialog('New Subkey', 'Key name:');
    if (!key) return;
    const nextPath = selectedPath ? `${selectedPath}.${key}` : key;
    registry.set(nextPath, {});
    setSelectedPath(nextPath);
  };

  const deleteKey = async () => {
    if (!selectedPath) return;
    const res = await windowStore.messageBox('Confirm Key Delete', `Delete key "${selectedPath}" and all subkeys?`, {
      buttons: 'yesno',
      icon: 'ri-alert-line',
    });
    if (res !== 'yes') return;
    registry.delete(selectedPath);
    const parts = selectedPath.split('.');
    parts.pop();
    setSelectedPath(parts.join('.'));
  };

  return (
    <div class="app-shell">
      <div class="app-toolbar" style={{ gap: '6px' }}>
        <button type="button" class="os-btn" onClick={() => setTick((t) => t + 1)} title="Refresh">
          <i class="ri-refresh-line" />
        </button>
        <input
          type="text"
          class="os-input"
          style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: '12px' }}
          value={addrBar}
          onInput={(e) => setAddrBar((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const clean = addrBar.replace(/^Computer\\?/i, '').replace(/\\/g, '.');
              if (!clean || registry.get(clean) !== undefined) setSelectedPath(clean);
            }
          }}
        />
        <button type="button" class="os-btn" onClick={() => void addKey()}>
          <i class="ri-folder-add-line" /> New Key
        </button>
        <button type="button" class="os-btn primary" onClick={() => void addValue()}>
          <i class="ri-add-line" /> New Value
        </button>
        {selectedPath && (
          <button type="button" class="os-btn danger" onClick={() => void deleteKey()} title="Delete Current Key">
            <i class="ri-delete-bin-line" />
          </button>
        )}
        <button type="button" class="os-btn" onClick={() => windowStore.closeWindow(winId)} title="Exit">
          Exit
        </button>
      </div>

      <div class="app-split">
        <aside class="app-sidebar" style={{ width: '250px' }}>
          <button
            type="button"
            class={`app-sidebar-item ${selectedPath === '' ? 'active' : ''}`}
            onClick={() => setSelectedPath('')}
          >
            <i class="ri-computer-line" />
            <span>Computer</span>
          </button>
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
              {entries.map(([k, v]) => {
                const fullKey = selectedPath ? `${selectedPath}.${k}` : k;
                return (
                  <tr key={k}>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{k}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{getRegType(v)}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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
                            registry.set(fullKey, JSON.parse(next));
                          } catch {
                            registry.set(fullKey, next);
                          }
                        }}
                      >
                        Modify
                      </button>
                      <button
                        type="button"
                        class="os-btn danger"
                        style={{ padding: '2px 8px', fontSize: '12px' }}
                        onClick={async () => {
                          const ok = await windowStore.messageBox('Delete Value', `Delete "${k}"?`, { buttons: 'yesno' });
                          if (ok === 'yes') registry.delete(fullKey);
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div class="app-statusbar">
        <span>{addrBar}</span>
        <span>{entries.length} value(s)</span>
      </div>
    </div>
  );
}

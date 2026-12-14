import { useEffect, useRef, useState } from 'preact/hooks';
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
  const [selectedPath, setSelectedPath] = useState('');
  const [addrBar, setAddrBar] = useState('Computer');
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [, setTick] = useState(0);

  const filePopRef = useRef<HTMLDivElement>(null);
  const editPopRef = useRef<HTMLDivElement>(null);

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

  const closeMenus = () => {
    [filePopRef, editPopRef].forEach((r) => {
      if (r.current?.matches(':popover-open')) r.current.hidePopover();
    });
  };

  const openMenu = (ref: { current: HTMLDivElement | null }, btn: HTMLElement) => {
    const isOpen = ref.current?.matches(':popover-open');
    closeMenus();
    if (!isOpen && ref.current) {
      const r = btn.getBoundingClientRect();
      ref.current.style.left = `${r.left}px`;
      ref.current.style.top = `${r.bottom + 2}px`;
      ref.current.showPopover();
    }
  };

  const root = registry.getAll();
  const currentNode = selectedPath ? registry.get<Record<string, unknown>>(selectedPath, {}) : null;

  const toggleExpand = (path: string) => {
    const next = new Set(expanded);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    setExpanded(next);
  };

  const renderTree = (obj: Record<string, unknown>, prefix = '', depth = 1) => {
    return Object.entries(obj)
      .filter(([, val]) => isPlainObj(val))
      .map(([key, val]) => {
        const fullPath = prefix ? `${prefix}.${key}` : key;
        const active = selectedPath === fullPath;
        const isExpanded = expanded.has(fullPath);
        const hasSub = Object.values(val as Record<string, unknown>).some(isPlainObj);
        return (
          <div key={fullPath}>
            <div style={{ display: 'flex', alignItems: 'center', paddingLeft: `${depth * 12}px` }}>
              {hasSub ? (
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px', fontSize: '11px', color: '#aaa' }}
                  onClick={() => toggleExpand(fullPath)}
                >
                  <i class={isExpanded ? 'ri-arrow-down-s-fill' : 'ri-arrow-right-s-fill'} />
                </button>
              ) : (
                <span style={{ width: '15px' }} />
              )}
              <button
                type="button"
                class={`app-sidebar-item ${active ? 'active' : ''}`}
                style={{ flex: 1, padding: '4px 6px', borderRadius: 0 }}
                onClick={() => setSelectedPath(fullPath)}
                onDblClick={() => hasSub && toggleExpand(fullPath)}
              >
                <i class="ri-folder-2-fill" style={{ color: '#f4c430' }} />
                <span>{key}</span>
              </button>
            </div>
            {isExpanded && renderTree(val as Record<string, unknown>, fullPath, depth + 1)}
          </div>
        );
      });
  };

  const entries = currentNode && isPlainObj(currentNode)
    ? Object.entries(currentNode).filter(([, v]) => !isPlainObj(v))
    : [];

  const addValue = async () => {
    if (!selectedPath) {
      await windowStore.messageBox('Registry Editor', 'Select a key first.', { icon: 'ri-information-line' });
      return;
    }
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
    const nextPath = selectedPath ? `${selectedPath}.${key}` : key;
    registry.set(nextPath, {});
    if (selectedPath) setExpanded((prev) => new Set([...prev, selectedPath]));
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
    <div class="app-shell" style={{ background: '#181818' }}>
      <div class="app-toolbar" style={{ padding: '2px 8px', gap: '2px', background: '#252526', borderBottom: '1px solid #333' }}>
        <button type="button" class="os-btn" style={{ border: 'none', background: 'transparent' }} onClick={(e) => openMenu(filePopRef, e.currentTarget)}>
          File
        </button>
        <button type="button" class="os-btn" style={{ border: 'none', background: 'transparent' }} onClick={(e) => openMenu(editPopRef, e.currentTarget)}>
          Edit
        </button>
      </div>

      <div ref={filePopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); setTick((t) => t + 1); }}>Refresh</button>
        <div class="os-menu-sep" />
        <button type="button" class="os-menu-item danger" onClick={() => { closeMenus(); windowStore.closeWindow(winId); }}>Exit</button>
      </div>

      <div ref={editPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void addKey(); }}>New Key</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void addValue(); }}>New Value</button>
        <div class="os-menu-sep" />
        <button type="button" class="os-menu-item danger" onClick={() => { closeMenus(); void deleteKey(); }}>Delete Key</button>
      </div>

      <div style={{ padding: '5px 8px', background: '#202020', borderBottom: '1px solid #333' }}>
        <input
          type="text"
          class="os-input"
          style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', background: '#181818', borderColor: '#3a3a3a' }}
          value={addrBar}
          onInput={(e) => setAddrBar((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const clean = addrBar.replace(/^Computer\\?/i, '').replace(/\\/g, '.');
              if (!clean || registry.get(clean) !== undefined) {
                setSelectedPath(clean);
                const parts = clean.split('.');
                const toExpand = new Set(expanded);
                for (let i = 1; i < parts.length; i++) toExpand.add(parts.slice(0, i).join('.'));
                setExpanded(toExpand);
              } else {
                void windowStore.messageBox('Registry Editor', `The key "${addrBar}" could not be found.`, { icon: 'ri-error-warning-line' });
              }
            }
          }}
        />
      </div>

      <div class="app-split">
        <aside class="app-sidebar" style={{ width: '245px', background: '#181818', borderRight: '1px solid #333' }}>
          <button
            type="button"
            class={`app-sidebar-item ${selectedPath === '' ? 'active' : ''}`}
            style={{ borderRadius: 0 }}
            onClick={() => setSelectedPath('')}
          >
            <i class="ri-computer-line" style={{ color: '#f4c430' }} />
            <span>Computer</span>
          </button>
          {renderTree(root)}
        </aside>
        <div class="app-main" style={{ background: '#181818' }}>
          {!selectedPath ? (
            <div style={{ color: '#777', fontSize: '13px', padding: '12px' }}>
              Select a key to view its values.
            </div>
          ) : (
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
                  const fullKey = `${selectedPath}.${k}`;
                  return (
                    <tr key={k}>
                      <td style={{ fontFamily: 'var(--font-mono)' }}>{k}</td>
                      <td style={{ color: '#999' }}>{getRegType(v)}</td>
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
          )}
        </div>
      </div>

      <div class="app-statusbar" style={{ background: '#202020', borderTop: '1px solid #333' }}>
        <span>{addrBar}</span>
        <span>{entries.length} value(s)</span>
      </div>
    </div>
  );
}

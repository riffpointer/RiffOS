import { useEffect, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { eventBus } from '../core/eventBus';
import { fs, VirtualFileSystem, type FSStat } from '../core/fileSystem';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
import { windowStore } from '../core/windowStore';

export default function FileManagerApp({ args }: AppProps) {
  const initial = (args as { path?: string } | undefined)?.path || 'C:\\Users\\User';
  const [history, setHistory] = useState<string[]>([fs.normalizePath(initial)]);
  const [histPos, setHistPos] = useState(0);
  const [addr, setAddr] = useState(() => fs.normalizePath(initial));
  const [view, setView] = useState<'grid' | 'details'>('grid');
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; paths: string[] } | null>(null);
  const [, setTick] = useState(0);

  const cwd = history[histPos] || 'C:\\Users\\User';

  useEffect(() => {
    setAddr(cwd);
    setSelected(new Set());
  }, [cwd]);

  useEffect(() => {
    return eventBus.subscribe('fs:changed', () => setTick((t) => t + 1));
  }, []);

  const navigate = (target: string) => {
    const norm = fs.normalizePath(target);
    if (!fs.exists(norm)) return;
    const next = history.slice(0, histPos + 1);
    next.push(norm);
    setHistory(next);
    setHistPos(next.length - 1);
  };

  const listing = fs.ls(cwd);
  const items: FSStat[] = listing.ok && listing.items ? listing.items : [];
  const quickAccess = registry.get<string[]>('Software.GlitterOS.Explorer.QuickAccess', [
    'C:\\Users\\User\\Desktop',
    'C:\\Users\\User\\Documents',
    'C:\\Users\\User\\Downloads',
  ]);

  const createFolder = async () => {
    const name = await windowStore.inputDialog('New Folder', 'Folder name:', 'New Folder');
    if (!name) return;
    const base = cwd.endsWith('\\') ? cwd : `${cwd}\\`;
    fs.mkdir(`${base}${name}`, true);
  };

  const createFile = async () => {
    const name = await windowStore.inputDialog('New File', 'File name:', 'untitled.txt');
    if (!name) return;
    const base = cwd.endsWith('\\') ? cwd : `${cwd}\\`;
    fs.write(`${base}${name}`, '');
  };

  const deleteSelected = async () => {
    if (selected.size === 0) return;
    const res = await windowStore.messageBox('Delete', `Delete ${selected.size} selected item(s)?`, {
      buttons: 'yesno',
      icon: 'ri-delete-bin-line',
    });
    if (res !== 'yes') return;
    for (const p of selected) {
      const st = fs.stat(p);
      if (st?.type === 'dir') fs.rmdir(p, true);
      else fs.rm(p);
    }
    setSelected(new Set());
  };

  const renameSelected = async () => {
    if (selected.size !== 1) return;
    const target = [...selected][0];
    const oldName = VirtualFileSystem.baseName(target);
    const nextName = await windowStore.inputDialog('Rename', 'New name:', oldName);
    if (!nextName || nextName === oldName) return;
    const parent = VirtualFileSystem.parentDir(target);
    const base = parent.endsWith('\\') ? parent : `${parent}\\`;
    fs.mv(target, `${base}${nextName}`);
  };

  const pasteItems = () => {
    if (!clipboard) return;
    for (const src of clipboard.paths) {
      if (clipboard.mode === 'copy') fs.cp(src, cwd);
      else fs.mv(src, cwd);
    }
    if (clipboard.mode === 'cut') setClipboard(null);
  };

  const onDropUpload = async (e: DragEvent) => {
    e.preventDefault();
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    const base = cwd.endsWith('\\') ? cwd : `${cwd}\\`;
    for (const f of Array.from(files)) {
      const text = await f.text();
      fs.write(`${base}${f.name}`, text);
    }
  };

  return (
    <div
      class="app-shell"
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDropUpload}
    >
      <div class="app-toolbar">
        <button
          type="button"
          class="os-btn"
          disabled={histPos <= 0}
          onClick={() => setHistPos((p) => Math.max(0, p - 1))}
          title="Back"
        >
          <i class="ri-arrow-left-line" />
        </button>
        <button
          type="button"
          class="os-btn"
          disabled={histPos >= history.length - 1}
          onClick={() => setHistPos((p) => Math.min(history.length - 1, p + 1))}
          title="Forward"
        >
          <i class="ri-arrow-right-line" />
        </button>
        <button
          type="button"
          class="os-btn"
          onClick={() => navigate(VirtualFileSystem.parentDir(cwd))}
          title="Up"
        >
          <i class="ri-arrow-up-line" />
        </button>

        <input
          type="text"
          class="os-input"
          style={{ flex: 1, minWidth: '160px' }}
          value={addr}
          onInput={(e) => setAddr((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') navigate(addr);
          }}
        />

        <button type="button" class="os-btn" onClick={createFolder} title="New Folder">
          <i class="ri-folder-add-line" />
        </button>
        <button type="button" class="os-btn" onClick={createFile} title="New File">
          <i class="ri-file-add-line" />
        </button>
        {selected.size > 0 && (
          <>
            <button
              type="button"
              class="os-btn"
              onClick={() => setClipboard({ mode: 'copy', paths: [...selected] })}
              title="Copy"
            >
              <i class="ri-file-copy-line" />
            </button>
            <button
              type="button"
              class="os-btn"
              onClick={() => setClipboard({ mode: 'cut', paths: [...selected] })}
              title="Cut"
            >
              <i class="ri-scissors-line" />
            </button>
            {selected.size === 1 && (
              <>
                <button type="button" class="os-btn" onClick={renameSelected} title="Rename">
                  <i class="ri-edit-line" />
                </button>
                <button
                  type="button"
                  class="os-btn"
                  onClick={() => windowStore.showProperties([...selected][0])}
                  title="Properties"
                >
                  <i class="ri-information-line" />
                </button>
              </>
            )}
            <button type="button" class="os-btn danger" onClick={deleteSelected} title="Delete">
              <i class="ri-delete-bin-line" />
            </button>
          </>
        )}
        {clipboard && (
          <button type="button" class="os-btn primary" onClick={pasteItems}>
            <i class="ri-clipboard-line" /> Paste
          </button>
        )}
        <button
          type="button"
          class="os-btn"
          onClick={() => setView(view === 'grid' ? 'details' : 'grid')}
          title="Toggle View"
        >
          <i class={view === 'grid' ? 'ri-list-check' : 'ri-grid-fill'} />
        </button>
      </div>

      <div class="app-split">
        <aside class="app-sidebar">
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', padding: '4px 8px' }}>
            Quick Access
          </div>
          {quickAccess.map((qa) => (
            <button
              key={qa}
              type="button"
              class={`app-sidebar-item ${cwd.toLowerCase() === qa.toLowerCase() ? 'active' : ''}`}
              onClick={() => navigate(qa)}
            >
              <i class="ri-folder-fill" style={{ color: '#f59e0b' }} />
              <span>{VirtualFileSystem.baseName(qa)}</span>
            </button>
          ))}
          <div class="os-menu-sep" />
          <button
            type="button"
            class={`app-sidebar-item ${cwd === 'C:\\' ? 'active' : ''}`}
            onClick={() => navigate('C:\\')}
          >
            <i class="ri-hard-drive-2-fill" style={{ color: 'var(--accent)' }} />
            <span>Local Disk (C:)</span>
          </button>
        </aside>

        <div class="app-main" onClick={() => setSelected(new Set())}>
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '48px 16px', fontSize: '13px' }}>
              This folder is empty
            </div>
          ) : view === 'grid' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '10px' }}>
              {items.map((item) => {
                const isSel = selected.has(item.path);
                return (
                  <button
                    key={item.path}
                    type="button"
                    style={{
                      padding: '10px 6px',
                      borderRadius: 'var(--radius-md)',
                      border: isSel ? '1px solid var(--accent)' : '1px solid transparent',
                      background: isSel ? 'var(--accent-soft)' : 'transparent',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '6px',
                      cursor: 'pointer',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.ctrlKey || e.metaKey) {
                        const next = new Set(selected);
                        if (next.has(item.path)) next.delete(item.path);
                        else next.add(item.path);
                        setSelected(next);
                      } else {
                        setSelected(new Set([item.path]));
                      }
                    }}
                    onDblClick={() => {
                      if (item.type === 'dir') navigate(item.path);
                      else processManager.run(item.path);
                    }}
                  >
                    <i
                      class={item.type === 'dir' ? 'ri-folder-fill' : 'ri-file-text-fill'}
                      style={{ fontSize: '32px', color: item.type === 'dir' ? '#f59e0b' : 'var(--accent)' }}
                    />
                    <span style={{ fontSize: '12px', textAlign: 'center', wordBreak: 'break-word' }}>
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <table class="os-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Size</th>
                  <th>Modified</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.path}
                    class={selected.has(item.path) ? 'selected' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelected(new Set([item.path]));
                    }}
                    onDblClick={() => {
                      if (item.type === 'dir') navigate(item.path);
                      else processManager.run(item.path);
                    }}
                  >
                    <td>
                      <i
                        class={item.type === 'dir' ? 'ri-folder-fill' : 'ri-file-text-line'}
                        style={{ color: item.type === 'dir' ? '#f59e0b' : 'var(--accent)', marginRight: '8px' }}
                      />
                      {item.name}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{item.type === 'dir' ? 'Folder' : 'File'}</td>
                    <td style={{ color: 'var(--text-muted)' }}>
                      {item.type === 'dir' ? `${item.size} items` : `${item.size} B`}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>
                      {new Date(item.updatedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div class="app-statusbar">
        <span>{items.length} item(s)</span>
        <span>{selected.size > 0 ? `${selected.size} selected` : cwd}</span>
      </div>
    </div>
  );
}

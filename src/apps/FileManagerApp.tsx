import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { eventBus } from '../core/eventBus';
import { fs, VirtualFileSystem, type FSStat } from '../core/fileSystem';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
import { windowStore } from '../core/windowStore';

function getFileIcon(item: FSStat): { icon: string; color: string } {
  if (item.type === 'dir') return { icon: 'ri-folder-fill', color: '#f4c430' };
  const ext = VirtualFileSystem.extName(item.name);
  if (ext === 'smc') return { icon: 'ri-terminal-box-fill', color: '#10b981' };
  if (ext === 'md' || ext === 'txt') return { icon: 'ri-file-text-fill', color: '#38bdf8' };
  if (ext === 'json' || ext === 'html' || ext === 'js' || ext === 'css') return { icon: 'ri-file-code-fill', color: '#a855f7' };
  if (ext === 'png' || ext === 'jpg' || ext === 'svg') return { icon: 'ri-image-fill', color: '#ec4899' };
  return { icon: 'ri-file-fill', color: 'var(--accent)' };
}

export default function FileManagerApp({ args }: AppProps) {
  const initial = (args as { path?: string } | undefined)?.path || 'C:\\Users\\User';
  const [history, setHistory] = useState<string[]>([fs.normalizePath(initial)]);
  const [histPos, setHistPos] = useState(0);
  const [addr, setAddr] = useState(() => fs.normalizePath(initial));
  const [view, setView] = useState<'grid' | 'details'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'type' | 'size'>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<{ mode: 'copy' | 'cut'; paths: string[] } | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [ctxPath, setCtxPath] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const ctxPopRef = useRef<HTMLDivElement>(null);
  const cwd = history[histPos] || 'C:\\Users\\User';

  useEffect(() => {
    setAddr(cwd);
    setSelected(new Set());
    setRenamingPath(null);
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
  const rawItems: FSStat[] = listing.ok && listing.items ? listing.items : [];
  const items = [...rawItems].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    let cmp = 0;
    if (sortBy === 'name') cmp = a.name.localeCompare(b.name);
    else if (sortBy === 'type') cmp = a.type.localeCompare(b.type);
    else cmp = a.size - b.size;
    return sortAsc ? cmp : -cmp;
  });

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
    const name = await windowStore.inputDialog('New Text Document', 'File name:', 'New Text Document.txt');
    if (!name) return;
    const base = cwd.endsWith('\\') ? cwd : `${cwd}\\`;
    fs.write(`${base}${name}`, '');
  };

  const deleteSelected = async (pathsToDelete: string[] = [...selected]) => {
    if (pathsToDelete.length === 0) return;
    const res = await windowStore.messageBox('Delete', `Delete ${pathsToDelete.length} selected item(s)?`, {
      buttons: 'yesno',
      icon: 'ri-delete-bin-line',
    });
    if (res !== 'yes') return;
    for (const p of pathsToDelete) {
      const st = fs.stat(p);
      if (st?.type === 'dir') fs.rmdir(p, true);
      else fs.rm(p);
    }
    setSelected(new Set());
  };

  const startInlineRename = (target: string) => {
    setRenamingPath(target);
    setRenameVal(VirtualFileSystem.baseName(target));
  };

  const commitRename = () => {
    if (!renamingPath) return;
    const oldName = VirtualFileSystem.baseName(renamingPath);
    const trimmed = renameVal.trim();
    if (trimmed && trimmed !== oldName) {
      const parent = VirtualFileSystem.parentDir(renamingPath);
      const base = parent.endsWith('\\') ? parent : `${parent}\\`;
      fs.mv(renamingPath, `${base}${trimmed}`);
    }
    setRenamingPath(null);
  };

  const pasteItems = () => {
    if (!clipboard) return;
    for (const src of clipboard.paths) {
      if (clipboard.mode === 'copy') fs.cp(src, cwd);
      else fs.mv(src, cwd);
    }
    if (clipboard.mode === 'cut') setClipboard(null);
  };

  const openContext = (e: MouseEvent, path: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxPath(path);
    const pop = ctxPopRef.current;
    if (!pop) return;
    pop.style.left = `${Math.min(e.clientX, window.innerWidth - 210)}px`;
    pop.style.top = `${Math.min(e.clientY, window.innerHeight - 280)}px`;
    if (!pop.matches(':popover-open')) pop.showPopover();
  };

  const closeCtx = () => {
    if (ctxPopRef.current?.matches(':popover-open')) ctxPopRef.current.hidePopover();
  };

  const onDropUpload = async (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer?.files;
    if (!files || files.length === 0) return;
    const base = cwd.endsWith('\\') ? cwd : `${cwd}\\`;
    for (const f of Array.from(files)) {
      const text = await f.text();
      fs.write(`${base}${f.name}`, text);
    }
  };

  const toggleSort = (col: 'name' | 'type' | 'size') => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
  };

  return (
    <div
      class="app-shell"
      tabIndex={0}
      style={{ position: 'relative', outline: 'none' }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDropUpload}
      onKeyDown={(e) => {
        if (renamingPath || e.target instanceof HTMLInputElement) return;
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          setSelected(new Set(items.map((i) => i.path)));
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selected.size > 0) {
          setClipboard({ mode: 'copy', paths: [...selected] });
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && selected.size > 0) {
          setClipboard({ mode: 'cut', paths: [...selected] });
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
          pasteItems();
        } else if (e.key === 'Delete' && selected.size > 0) {
          void deleteSelected();
        } else if (e.key === 'F2' && selected.size === 1) {
          startInlineRename([...selected][0]);
        } else if (e.key === 'Backspace') {
          navigate(VirtualFileSystem.parentDir(cwd));
        } else if (e.key === 'Enter' && selected.size === 1) {
          const item = items.find((i) => i.path === [...selected][0]);
          if (item) {
            if (item.type === 'dir') navigate(item.path);
            else processManager.run(item.path);
          }
        }
      }}
    >
      {dragOver && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 50,
            background: 'rgba(0, 120, 215, 0.2)',
            border: '2px dashed var(--accent)',
            display: 'grid',
            placeItems: 'center',
            pointerEvents: 'none',
            fontSize: '16px',
            fontWeight: 600,
          }}
        >
          Drop files to upload to {cwd}
        </div>
      )}

      <div class="app-toolbar" style={{ background: '#252526', borderBottom: '1px solid #333', gap: '4px' }}>
        <button type="button" style={{ background: 'none', border: 'none', color: histPos <= 0 ? '#555' : '#ddd', cursor: 'pointer', padding: '5px 8px' }} disabled={histPos <= 0} onClick={() => setHistPos((p) => Math.max(0, p - 1))} title="Back">
          <i class="ri-arrow-left-line" />
        </button>
        <button type="button" style={{ background: 'none', border: 'none', color: histPos >= history.length - 1 ? '#555' : '#ddd', cursor: 'pointer', padding: '5px 8px' }} disabled={histPos >= history.length - 1} onClick={() => setHistPos((p) => Math.min(history.length - 1, p + 1))} title="Forward">
          <i class="ri-arrow-right-line" />
        </button>
        <button type="button" style={{ background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', padding: '5px 8px' }} onClick={() => navigate(VirtualFileSystem.parentDir(cwd))} title="Up">
          <i class="ri-arrow-up-line" />
        </button>
        <button type="button" style={{ background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', padding: '5px 8px' }} onClick={() => setTick((t) => t + 1)} title="Refresh">
          <i class="ri-refresh-line" />
        </button>
        <button
          type="button"
          style={{ background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', padding: '5px 8px' }}
          title={view === 'grid' ? 'Switch to Details' : 'Switch to Large Icons'}
          onClick={() => setView(view === 'grid' ? 'details' : 'grid')}
        >
          <i class={view === 'grid' ? 'ri-grid-fill' : 'ri-list-check'} />
        </button>

        <input
          type="text"
          class="os-input"
          style={{ flex: 1, minWidth: '160px', background: '#181818', borderColor: '#3a3a3a' }}
          value={addr}
          onInput={(e) => setAddr((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') navigate(addr);
          }}
        />

        <button type="button" style={{ background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', padding: '5px 8px' }} onClick={() => void createFolder()} title="New Folder">
          <i class="ri-folder-add-line" />
        </button>
        <button type="button" style={{ background: 'none', border: 'none', color: '#ddd', cursor: 'pointer', padding: '5px 8px' }} onClick={() => void createFile()} title="New File">
          <i class="ri-file-add-line" />
        </button>
      </div>

      <div class="app-split">
        <aside class="app-sidebar" style={{ width: '195px', background: '#222222', borderRight: '1px solid #333' }}>
          <div style={{ fontSize: '11px', fontWeight: 600, color: '#888', padding: '6px 10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            QUICK ACCESS
          </div>
          {quickAccess.map((qa) => {
            const base = VirtualFileSystem.baseName(qa);
            const icon =
              base === 'Users' ? 'ri-group-line' :
              base === 'Desktop' ? 'ri-computer-line' :
              base === 'Documents' ? 'ri-file-text-line' :
              base === 'Downloads' ? 'ri-download-2-line' :
              base === 'Pictures' ? 'ri-image-line' :
              base === 'Recycle Bin' ? 'ri-delete-bin-line' : 'ri-folder-line';
            return (
              <button
                key={qa}
                type="button"
                class={`app-sidebar-item ${cwd.toLowerCase() === qa.toLowerCase() ? 'active' : ''}`}
                onClick={() => navigate(qa)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  const next = quickAccess.filter((x) => x !== qa);
                  registry.set('Software.GlitterOS.Explorer.QuickAccess', next);
                  setTick((t) => t + 1);
                }}
                title="Right-click to unpin"
              >
                <i class={icon} style={{ color: '#2196f3' }} />
                <span>{base}</span>
              </button>
            );
          })}
          <div style={{ fontSize: '11px', fontWeight: 600, color: '#888', padding: '10px 10px 4px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            DRIVES
          </div>
          <button type="button" class={`app-sidebar-item ${cwd === 'C:\\' ? 'active' : ''}`} onClick={() => navigate('C:\\')}>
            <i class="ri-hard-drive-2-line" style={{ color: '#2196f3' }} />
            <span>Local Disk (C:)</span>
          </button>
        </aside>

        <div
          class="app-main"
          style={{ background: '#141414' }}
          onClick={() => setSelected(new Set())}
          onContextMenu={(e) => openContext(e, null)}
        >
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '48px 16px', fontSize: '13px' }}>
              This folder is empty
            </div>
          ) : view === 'grid' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '8px' }}>
              {items.map((item) => {
                const isSel = selected.has(item.path);
                const { icon, color } = getFileIcon(item);
                return (
                  <div
                    key={item.path}
                    style={{
                      padding: '8px 4px',
                      border: isSel ? '1px solid var(--accent)' : '1px solid transparent',
                      background: isSel ? 'var(--accent-soft)' : 'transparent',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '5px',
                      cursor: 'pointer',
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (e.ctrlKey || e.metaKey) {
                        const next = new Set(selected);
                        if (next.has(item.path)) next.delete(item.path);
                        else next.add(item.path);
                        setSelected(next);
                      } else if (e.shiftKey && selected.size > 0) {
                        const last = [...selected][selected.size - 1];
                        const a = items.findIndex((x) => x.path === last);
                        const b = items.findIndex((x) => x.path === item.path);
                        if (a >= 0 && b >= 0) {
                          const [lo, hi] = a < b ? [a, b] : [b, a];
                          setSelected(new Set(items.slice(lo, hi + 1).map((x) => x.path)));
                        }
                      } else {
                        setSelected(new Set([item.path]));
                      }
                    }}
                    onDblClick={() => {
                      if (item.type === 'dir') navigate(item.path);
                      else processManager.run(item.path);
                    }}
                    onContextMenu={(e) => {
                      if (!selected.has(item.path)) setSelected(new Set([item.path]));
                      openContext(e, item.path);
                    }}
                  >
                    <i class={icon} style={{ fontSize: '32px', color }} />
                    {renamingPath === item.path ? (
                      <input
                        type="text"
                        class="os-input"
                        autoFocus
                        style={{ fontSize: '11px', padding: '2px 4px', textAlign: 'center' }}
                        value={renameVal}
                        onClick={(e) => e.stopPropagation()}
                        onInput={(e) => setRenameVal((e.target as HTMLInputElement).value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename();
                          else if (e.key === 'Escape') setRenamingPath(null);
                        }}
                      />
                    ) : (
                      <>
                        <span style={{ fontSize: '12px', textAlign: 'center', wordBreak: 'break-word' }}>{item.name}</span>
                        {item.type === 'file' && (
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{item.size} B</span>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <table class="os-table">
              <thead>
                <tr>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('name')}>Name</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('type')}>Type</th>
                  <th style={{ cursor: 'pointer' }} onClick={() => toggleSort('size')}>Size</th>
                  <th>Modified</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const { icon, color } = getFileIcon(item);
                  return (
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
                      onContextMenu={(e) => {
                        setSelected(new Set([item.path]));
                        openContext(e, item.path);
                      }}
                    >
                      <td>
                        <i class={icon} style={{ color, marginRight: '8px' }} />
                        {renamingPath === item.path ? (
                          <input
                            type="text"
                            class="os-input"
                            autoFocus
                            style={{ width: '180px', padding: '2px 6px' }}
                            value={renameVal}
                            onClick={(e) => e.stopPropagation()}
                            onInput={(e) => setRenameVal((e.target as HTMLInputElement).value)}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              else if (e.key === 'Escape') setRenamingPath(null);
                            }}
                          />
                        ) : (
                          item.name
                        )}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{item.type === 'dir' ? 'Folder' : 'File'}</td>
                      <td style={{ color: 'var(--text-muted)' }}>
                        {item.type === 'dir' ? `${item.size} items` : `${item.size} B`}
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{new Date(item.updatedAt).toLocaleDateString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div class="app-statusbar">
        <span>{items.length} item(s)</span>
        <span>{selected.size > 0 ? `${selected.size} selected` : cwd}</span>
      </div>

      <div ref={ctxPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        {ctxPath ? (
          <>
            <button
              type="button"
              class="os-menu-item"
              onClick={() => {
                closeCtx();
                const st = fs.stat(ctxPath);
                if (st?.type === 'dir') navigate(ctxPath);
                else processManager.run(ctxPath);
              }}
            >
              <i class="ri-play-line" /> Open
            </button>
            {fs.stat(ctxPath)?.type === 'file' && (
              <button
                type="button"
                class="os-menu-item"
                onClick={() => {
                  closeCtx();
                  processManager.showOpenWith(ctxPath);
                }}
              >
                <i class="ri-apps-line" /> Open with...
              </button>
            )}
            {fs.stat(ctxPath)?.type === 'dir' && (
              <button
                type="button"
                class="os-menu-item"
                onClick={() => {
                  closeCtx();
                  if (!quickAccess.includes(ctxPath)) {
                    registry.set('Software.GlitterOS.Explorer.QuickAccess', [...quickAccess, ctxPath]);
                    setTick((t) => t + 1);
                  }
                }}
              >
                <i class="ri-pushpin-line" /> Pin to Quick access
              </button>
            )}
            <div class="os-menu-sep" />
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); setClipboard({ mode: 'copy', paths: [...selected] }); }}>
              <i class="ri-file-copy-line" /> Copy
            </button>
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); setClipboard({ mode: 'cut', paths: [...selected] }); }}>
              <i class="ri-scissors-line" /> Cut
            </button>
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); startInlineRename(ctxPath); }}>
              <i class="ri-edit-line" /> Rename
            </button>
            <button type="button" class="os-menu-item danger" onClick={() => { closeCtx(); void deleteSelected(); }}>
              <i class="ri-delete-bin-line" /> Delete
            </button>
            <div class="os-menu-sep" />
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); windowStore.showProperties(ctxPath); }}>
              <i class="ri-information-line" /> Properties
            </button>
          </>
        ) : (
          <>
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); void createFolder(); }}>
              <i class="ri-folder-add-line" /> New Folder
            </button>
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); void createFile(); }}>
              <i class="ri-file-add-line" /> New Text Document
            </button>
            {clipboard && (
              <button type="button" class="os-menu-item" onClick={() => { closeCtx(); pasteItems(); }}>
                <i class="ri-clipboard-line" /> Paste
              </button>
            )}
            <div class="os-menu-sep" />
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); setTick((t) => t + 1); }}>
              <i class="ri-refresh-line" /> Refresh
            </button>
            <button type="button" class="os-menu-item" onClick={() => { closeCtx(); windowStore.showProperties(cwd); }}>
              <i class="ri-information-line" /> Properties
            </button>
          </>
        )}
      </div>
    </div>
  );
}

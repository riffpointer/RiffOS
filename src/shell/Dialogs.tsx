import { AppState } from './AppState';
import { quickAccess } from '../core/quickAccess';
import { useEffect, useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { toHugeIcon } from '../core/hugeIcons';
import { fs, VirtualFileSystem } from '../core/fileSystem';
import { renderMarkdown } from '../core/markdown';
import { processManager } from '../core/processManager';
import { windowStore, useWindowStore } from '../core/windowStore';
import smcIntroMd from '../../smc/docs/introduction_to_smc.md?raw';

export function Dialogs() {
  const state = useWindowStore();

  return (
    <>
      <MessageBoxDialog />
      <InputPromptDialog />
      <FilePickerDialog />
      <PropertiesModal />
      <OpenWithModal />
      {state.aboutOpen && <AboutModal />}
    </>
  );
}

function MessageBoxDialog() {
  const { messageBox } = useWindowStore();
  const ref = useRef<HTMLDialogElement>(null);
  const lastBoxRef = useRef(messageBox);
  if (messageBox) lastBoxRef.current = messageBox;
  const activeBox = messageBox ?? lastBoxRef.current;

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (messageBox && !dlg.open) dlg.showModal();
    else if (!messageBox && dlg.open) dlg.close();
  }, [messageBox]);

  if (!activeBox) return <dialog ref={ref} class="os-dialog" />;

  const buttons = activeBox.buttons ?? 'ok';

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '400px' }}
      aria-labelledby="msgbox-title"
      onCancel={(e) => {
        e.preventDefault();
        messageBox?.resolve('cancel');
      }}
    >
      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {activeBox.icon && <i class={toHugeIcon(activeBox.icon)} style={{ fontSize: '22px', color: 'var(--accent)' }} />}
          <h1 id="msgbox-title" style={{ margin: 0, fontSize: '16px' }}>{activeBox.title}</h1>
        </div>
        <div style={{ fontSize: '13px', color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
          {activeBox.message}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          {buttons === 'ok' && (
            <button type="button" class="os-btn primary" autofocus onClick={() => messageBox?.resolve('ok')}>
              OK
            </button>
          )}
          {(buttons === 'yesno' || buttons === 'yesnocancel') && (
            <>
              {buttons === 'yesnocancel' && (
                <button type="button" class="os-btn" onClick={() => messageBox?.resolve('cancel')}>
                  Cancel
                </button>
              )}
              <button type="button" class="os-btn" autofocus onClick={() => messageBox?.resolve('no')}>
                No
              </button>
              <button type="button" class="os-btn primary" onClick={() => messageBox?.resolve('yes')}>
                Yes
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

function InputPromptDialog() {
  const { inputDialog } = useWindowStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [val, setVal] = useState('');

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (inputDialog) {
      setVal(inputDialog.defaultValue ?? '');
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [inputDialog]);

  if (!inputDialog) return <dialog ref={ref} class="os-dialog" />;

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '400px' }}
      aria-labelledby="inp-title"
      onCancel={(e) => {
        e.preventDefault();
        inputDialog.resolve(null);
      }}
    >
      <form
        style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
        onSubmit={(e) => {
          e.preventDefault();
          inputDialog.resolve(val);
        }}
      >
        <h1 id="inp-title" style={{ margin: 0, fontSize: '16px' }}>{inputDialog.title}</h1>
        <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{inputDialog.prompt}</div>
        <input
          type="text"
          class="os-input"
          autofocus
          value={val}
          onInput={(e) => setVal((e.target as HTMLInputElement).value)}
        />
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button type="button" class="os-btn" onClick={() => inputDialog.resolve(null)}>
            Cancel
          </button>
          <button type="submit" class="os-btn primary">
            OK
          </button>
        </div>
      </form>
    </dialog>
  );
}

function FilePickerDialog() {
  const { fileDialog } = useWindowStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [dir, setDir] = useState('C:\\Users\\User\\Documents');
  const [fileName, setFileName] = useState('');
  const [rename, setRename] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ path: string; x: number; y: number } | null>(null);
  useEffect(() => { setMenu(null); setRename(null); }, [fileDialog, dir]);
  const [extFilter, setExtFilter] = useState('all');
  const [, setTick] = useState(0);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (fileDialog) {
      setDir(fileDialog.initialDir || 'C:\\Users\\User\\Documents');
      setFileName(fileDialog.defaultFileName || '');
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [fileDialog]);

  if (!fileDialog) return <dialog ref={ref} class="os-dialog" />;

  const pins = quickAccess();
  const listing = fs.ls(dir);
  const allItems = listing.ok && listing.items ? listing.items : [];
  const items = allItems.filter((i) => {
    if (i.type === 'dir' || extFilter === 'all') return true;
    return i.name.toLowerCase().endsWith(extFilter);
  });

  const confirm = async () => {
    if (!fileName.trim()) return;
    const base = dir.endsWith('\\') ? dir : `${dir}\\`;
    const full = fileName.includes('\\') ? fs.normalizePath(fileName) : `${base}${fileName.trim()}`;
    if (fileDialog.mode === 'save' && fs.exists(full)) {
      const ok = await windowStore.messageBox(
        'Confirm Save As',
        `${VirtualFileSystem.baseName(full)} already exists.\nDo you want to replace it?`,
        { buttons: 'yesno', icon: 'hgi-stroke hgi-alert-02' }
      );
      if (ok !== 'yes') return;
    }
    fileDialog.resolve(full);
  };

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '720px', height: '480px' }}
      aria-labelledby="fd-title"
      onCancel={(e) => {
        e.preventDefault();
        fileDialog.resolve(null);
      }}
    >
      {menu && <div class="os-popover-menu picker-context" style={{ left: menu.x, top: menu.y }}>
        <button class="os-menu-item" onClick={() => {
          if (fs.stat(menu.path)?.type === 'dir') setDir(menu.path);
          else fileDialog.resolve(menu.path);
          setMenu(null);
        }}>Open</button>
        <button class="os-menu-item" onClick={() => { setRename(menu.path); setMenu(null); }}>Rename</button>
        <button class="os-menu-item danger" onClick={async () => {
          setMenu(null);
          if (await windowStore.messageBox('Delete', 'Delete ' + VirtualFileSystem.baseName(menu.path) + '?', { buttons: 'yesno' }) !== 'yes') return;
          if (fs.stat(menu.path)?.type === 'dir') fs.rmdir(menu.path, true);
          else fs.rm(menu.path);
          setFileName('');
          setTick(t => t + 1);
        }}>Delete</button>
      </div>}
      <div
        class="app-shell"
        onPointerDown={() => setMenu(null)}
        style={{ height: '480px' }}
        onKeyDown={(e) => {
          if (e.key === 'Backspace' && !(e.target instanceof HTMLInputElement)) {
            setDir(VirtualFileSystem.parentDir(dir));
          }
        }}
      >
        <div class="app-toolbar" style={{ justifyContent: 'space-between' }}>
          <h1 id="fd-title" style={{ margin: 0, fontSize: '14px' }}>
            {fileDialog.title || (fileDialog.mode === 'save' ? 'Save File' : 'Open File')}
          </h1>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flex: 1, marginLeft: '12px' }}>
            <button
              type="button"
              class="os-btn"
              style={{ padding: '4px 8px' }}
              title="Up"
              onClick={() => setDir(VirtualFileSystem.parentDir(dir))}
            >
              <i class="hgi-stroke hgi-arrow-up-01" />
            </button>
            <input
              type="text"
              class="os-input"
              value={dir}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const norm = fs.normalizePath((e.target as HTMLInputElement).value);
                  if (fs.exists(norm)) setDir(norm);
                }
              }}
            />
            <button
              type="button"
              class="os-btn"
              title="New Folder"
              onClick={async () => {
                const name = await windowStore.inputDialog('New Folder', 'Folder name:', 'New Folder');
                if (name) {
                  const base = dir.endsWith('\\') ? dir : `${dir}\\`;
                  fs.mkdir(`${base}${name}`, true);
                  setTick((t) => t + 1);
                }
              }}
            >
              <i class="hgi-stroke hgi-folder-add" />
            </button>
          </div>
        </div>

        <div class="app-split">
          <div class="app-sidebar" style={{ width: '175px' }}>
            {pins.map(({ path: qa, icon, name }) => (
              <button
                key={qa}
                type="button"
                class={`app-sidebar-item ${dir.toLowerCase() === qa.toLowerCase() ? 'active' : ''}`}
                onClick={() => setDir(qa)}
              >
                <i class={icon} style={{ color: '#77c2f5' }} />
                <span>{name}</span>
              </button>
            ))}
            <div class="os-menu-sep" />
            <button type="button" class="app-sidebar-item" onClick={() => setDir('C:\\Users\\User')}>
              <i class="hgi-stroke hgi-user" style={{ color: 'var(--accent)' }} />
              <span>User</span>
            </button>
            <button type="button" class="app-sidebar-item" onClick={() => setDir('C:\\')}>
              <i class="hgi-stroke hgi-hard-drive" style={{ color: 'var(--accent)' }} />
              <span>Local Disk (C:)</span>
            </button>
            {!pins.some(pin => pin.path.toLowerCase() === 'c:\\recycle bin') &&
            <button type="button" class="app-sidebar-item" onClick={() => setDir('C:\\Recycle Bin')}>
              <i class="hgi-stroke hgi-delete-02" style={{ color: '#94a3b8' }} />
              <span>Recycle Bin</span>
            </button>}
          </div>
          <div class="app-main" style={{ padding: '8px' }}>
            <table class="os-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Type</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr><td colSpan={2}>
                    <AppState icon={listing.ok ? 'hgi-stroke hgi-folder-open' : 'hgi-stroke hgi-folder-remove'}
                      error={!listing.ok}
                      title={!listing.ok ? 'Folder unavailable' : allItems.length ? 'No matching files' : 'This folder is empty'}
                      detail={listing.error || (allItems.length ? 'Choose another file type to see more files.' : 'Choose another folder or add a file here.')} />
                  </td></tr>
                )}
                {items.map((item) => (
                  <tr
                    key={item.path}
                    onContextMenu={e => {
                      e.preventDefault();
                      setMenu({ path: item.path, x: Math.max(0, Math.min(innerWidth - 220, e.clientX)), y: Math.max(0, Math.min(innerHeight - 130, e.clientY)) });
                    }}
                    class={fileName === item.name ? 'selected' : ''}
                    style={{ cursor: 'var(--cursor-pointer)' }}
                    onClick={() => {
                      if (item.type === 'file') setFileName(item.name);
                    }}
                    onDblClick={() => {
                      if (item.type === 'dir') setDir(item.path);
                      else fileDialog.resolve(item.path);
                    }}
                  >
                    <td>
                      <i
                        class={item.type === 'dir' ? 'hgi-stroke hgi-folder-01' : 'hgi-stroke hgi-file-02'}
                        style={{ color: item.type === 'dir' ? '#f59e0b' : 'var(--accent)', marginRight: '8px' }}
                      />
                      {rename === item.path ? <input class="os-input" defaultValue={item.name}
                        ref={el => { if (el) { el.focus(); el.select(); } }}
                        onDblClick={e => e.stopPropagation()}
                        onKeyDown={e => {
                          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setRename(null); }
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        onBlur={e => {
                          const name = e.currentTarget.value.trim();
                          const path = fs.normalizePath(dir + '\\' + name);
                          if (name && !/[\\/:*?"<>|]/.test(name) && !fs.exists(path) && fs.mv(item.path, path).ok) {
                            if (fileName === item.name) setFileName(name);
                          }
                          setRename(null);
                        }} /> : item.name}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{item.type === 'dir' ? 'Folder' : 'File'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div class="app-toolbar" style={{ borderTop: '1px solid var(--border-color)', borderBottom: 'none' }}>
          <input
            type="text"
            class="os-input"
            style={{ flex: 1 }}
            placeholder="File name..."
            value={fileName}
            onInput={(e) => setFileName((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void confirm();
            }}
          />
          <select
            class="os-input"
            style={{ width: 'auto' }}
            value={extFilter}
            onChange={(e) => setExtFilter((e.target as HTMLSelectElement).value)}
          >
            <option value="all">All Files (*.*)</option>
            <option value=".txt">Text Documents (*.txt)</option>
            <option value=".smc">SMC Scripts (*.smc)</option>
            <option value=".md">Markdown (*.md)</option>
          </select>
          <button type="button" class="os-btn" onClick={() => fileDialog.resolve(null)}>
            Cancel
          </button>
          <button type="button" class="os-btn primary" onClick={() => void confirm()}>
            {fileDialog.mode === 'save' ? 'Save' : 'Open'}
          </button>
        </div>
      </div>
    </dialog>
  );
}

function getFolderStats(dirPath: string): { files: number; folders: number; bytes: number } {
  const res = fs.ls(dirPath);
  if (!res.ok || !res.items) return { files: 0, folders: 0, bytes: 0 };
  let files = 0;
  let folders = 0;
  let bytes = 0;
  for (const item of res.items) {
    if (item.type === 'dir') {
      folders++;
      const sub = getFolderStats(item.path);
      files += sub.files;
      folders += sub.folders;
      bytes += sub.bytes;
    } else {
      files++;
      bytes += item.size;
    }
  }
  return { files, folders, bytes };
}

function PropertiesModal() {
  const { propertiesDialog } = useWindowStore();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (propertiesDialog && !dlg.open) dlg.showModal();
    else if (!propertiesDialog && dlg.open) dlg.close();
  }, [propertiesDialog]);

  if (!propertiesDialog) return <dialog ref={ref} class="os-dialog" />;

  const stat = fs.stat(propertiesDialog.path);
  const folderStats = stat?.type === 'dir' ? getFolderStats(stat.path) : null;

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '400px' }}
      aria-labelledby="prop-title"
      onCancel={(e) => {
        e.preventDefault();
        windowStore.closeProperties();
      }}
    >
      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
        <h1 id="prop-title" style={{ margin: 0, fontSize: '16px' }}>Properties</h1>
        {stat ? (
          <>
            <div><strong>Name:</strong> {stat.name}</div>
            <div><strong>Location:</strong> {VirtualFileSystem.parentDir(stat.path)}</div>
            <div><strong>Type:</strong> {stat.type === 'dir' ? 'File folder' : 'File'}</div>
            <div>
              <strong>Size:</strong>{' '}
              {folderStats ? `${folderStats.bytes} bytes` : `${stat.size} bytes`}
            </div>
            {folderStats && (
              <div><strong>Contains:</strong> {folderStats.files} Files, {folderStats.folders} Folders</div>
            )}
            <div><strong>Created:</strong> {new Date(stat.createdAt).toLocaleString()}</div>
            <div><strong>Modified:</strong> {new Date(stat.updatedAt).toLocaleString()}</div>
          </>
        ) : (
          <AppState icon="hgi-stroke hgi-alert-02" title="Item unavailable" error
            detail={propertiesDialog.path + ' may have moved or been deleted.'} />
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
          <button type="button" class="os-btn primary" autofocus onClick={() => windowStore.closeProperties()}>
            OK
          </button>
        </div>
      </div>
    </dialog>
  );
}

function OpenWithModal() {
  const { openWithDialog } = useWindowStore();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (openWithDialog && !dlg.open) dlg.showModal();
    else if (!openWithDialog && dlg.open) dlg.close();
  }, [openWithDialog]);

  if (!openWithDialog) return <dialog ref={ref} class="os-dialog" />;

  const apps = appRegistry.getAll();

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '380px' }}
      aria-labelledby="ow-title"
      onCancel={(e) => {
        e.preventDefault();
        windowStore.closeOpenWith();
      }}
    >
      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h1 id="ow-title" style={{ margin: 0, fontSize: '16px' }}>Open With</h1>
        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
          Choose an app to open {VirtualFileSystem.baseName(openWithDialog.path)}:
        </div>
        <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {!apps.length && <AppState icon="hgi-stroke hgi-grid-view" title="No apps available" detail="Install an app that supports this file type." />}
          {apps.map((app) => (
            <button
              key={app.id}
              type="button"
              class="app-sidebar-item"
              onClick={() => {
                const target = openWithDialog.path;
                windowStore.closeOpenWith();
                processManager.launchApp(app.id, { filePath: target });
              }}
            >
              <i class={toHugeIcon(app.icon)} style={{ color: app.color, fontSize: '18px' }} />
              <span>{app.name}</span>
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" class="os-btn" onClick={() => windowStore.closeOpenWith()}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}

function AboutModal() {
  const ref = useRef<HTMLDialogElement>(null);
  const [docs, setDocs] = useState(false);
  const close = () => windowStore.setPartial({ aboutOpen: false });
  useEffect(() => { ref.current?.showModal(); }, []);

  return (
    <dialog ref={ref} class={docs ? 'os-dialog os-about os-docs' : 'os-dialog os-about'}
      aria-label={docs ? 'SMC documentation' : 'About RiffOS'} onCancel={close}>
      <button class="os-about-close" title="Close" aria-label="Close" onClick={close}>
        <i class="hgi-stroke hgi-cancel-01" />
      </button>
      {docs ? (
        <>
          <button class="os-about-back" onClick={() => setDocs(false)}>
            <i class="hgi-stroke hgi-arrow-left-01" /> About RiffOS
          </button>
          <div class="md-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(smcIntroMd) }} />
        </>
      ) : (
        <div class="os-about-main">
          <h1><i class="hgi-stroke hgi-activity-01" aria-hidden="true" />RiffOS</h1>
          <p>Version 2.0 &middot; GPL-3.0</p>
          <nav>
            <button onClick={() => setDocs(true)}>SMC docs</button>
            <a href="https://github.com/riffpointer/RiffOS" target="_blank" rel="noopener noreferrer">
              GitHub <i class="hgi-stroke hgi-arrow-up-right-01" />
            </a>
          </nav>
        </div>
      )}
    </dialog>
  );
}

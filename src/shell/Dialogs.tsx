import { useEffect, useRef, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { fs, VirtualFileSystem } from '../core/fileSystem';
import { renderMarkdown } from '../core/markdown';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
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
      <AboutModal open={state.aboutOpen} />
    </>
  );
}

function MessageBoxDialog() {
  const { messageBox } = useWindowStore();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (messageBox && !dlg.open) dlg.showModal();
    else if (!messageBox && dlg.open) dlg.close();
  }, [messageBox]);

  if (!messageBox) return <dialog ref={ref} class="os-dialog" />;

  const buttons = messageBox.buttons ?? 'ok';

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '400px' }}
      aria-labelledby="msgbox-title"
      onCancel={(e) => {
        e.preventDefault();
        messageBox.resolve('cancel');
      }}
    >
      <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {messageBox.icon && <i class={messageBox.icon} style={{ fontSize: '22px', color: 'var(--accent)' }} />}
          <h1 id="msgbox-title" style={{ margin: 0, fontSize: '16px' }}>{messageBox.title}</h1>
        </div>
        <div style={{ fontSize: '13px', color: 'var(--text-muted)', whiteSpace: 'pre-wrap' }}>
          {messageBox.message}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
          {buttons === 'ok' && (
            <button type="button" class="os-btn primary" autofocus onClick={() => messageBox.resolve('ok')}>
              OK
            </button>
          )}
          {(buttons === 'yesno' || buttons === 'yesnocancel') && (
            <>
              {buttons === 'yesnocancel' && (
                <button type="button" class="os-btn" onClick={() => messageBox.resolve('cancel')}>
                  Cancel
                </button>
              )}
              <button type="button" class="os-btn" autofocus onClick={() => messageBox.resolve('no')}>
                No
              </button>
              <button type="button" class="os-btn primary" onClick={() => messageBox.resolve('yes')}>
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

  const listing = fs.ls(dir);
  const items = listing.ok && listing.items ? listing.items : [];
  const quickAccess = registry.get<string[]>('Software.GlitterOS.Explorer.QuickAccess', [
    'C:\\Users\\User\\Desktop',
    'C:\\Users\\User\\Documents',
    'C:\\Users\\User\\Downloads',
  ]);

  const confirm = () => {
    if (!fileName.trim()) return;
    const base = dir.endsWith('\\') ? dir : `${dir}\\`;
    const full = fileName.includes('\\') ? fs.normalizePath(fileName) : `${base}${fileName.trim()}`;
    fileDialog.resolve(full);
  };

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '680px', height: '460px' }}
      aria-labelledby="fd-title"
      onCancel={(e) => {
        e.preventDefault();
        fileDialog.resolve(null);
      }}
    >
      <div class="app-shell" style={{ height: '460px' }}>
        <div class="app-toolbar" style={{ justifyContent: 'space-between' }}>
          <h1 id="fd-title" style={{ margin: 0, fontSize: '14px' }}>
            {fileDialog.title || (fileDialog.mode === 'save' ? 'Save File' : 'Open File')}
          </h1>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flex: 1, marginLeft: '12px' }}>
            <button
              type="button"
              class="os-btn"
              style={{ padding: '4px 8px' }}
              onClick={() => setDir(VirtualFileSystem.parentDir(dir))}
            >
              <i class="ri-arrow-up-line" />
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
          </div>
        </div>

        <div class="app-split">
          <div class="app-sidebar" style={{ width: '165px' }}>
            {quickAccess.map((qa) => (
              <button
                key={qa}
                type="button"
                class={`app-sidebar-item ${dir.toLowerCase() === qa.toLowerCase() ? 'active' : ''}`}
                onClick={() => setDir(qa)}
              >
                <i class="ri-folder-fill" style={{ color: '#f59e0b' }} />
                <span>{VirtualFileSystem.baseName(qa)}</span>
              </button>
            ))}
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
                {items.map((item) => (
                  <tr
                    key={item.path}
                    class={fileName === item.name ? 'selected' : ''}
                    style={{ cursor: 'pointer' }}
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
                        class={item.type === 'dir' ? 'ri-folder-fill' : 'ri-file-text-line'}
                        style={{ color: item.type === 'dir' ? '#f59e0b' : 'var(--accent)', marginRight: '8px' }}
                      />
                      {item.name}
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
              if (e.key === 'Enter') confirm();
            }}
          />
          <button type="button" class="os-btn" onClick={() => fileDialog.resolve(null)}>
            Cancel
          </button>
          <button type="button" class="os-btn primary" onClick={confirm}>
            {fileDialog.mode === 'save' ? 'Save' : 'Open'}
          </button>
        </div>
      </div>
    </dialog>
  );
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

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '380px' }}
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
            <div><strong>Path:</strong> {stat.path}</div>
            <div><strong>Type:</strong> {stat.type === 'dir' ? 'Folder' : 'File'}</div>
            <div><strong>Size:</strong> {stat.type === 'dir' ? `${stat.size} items` : `${stat.size} bytes`}</div>
            <div><strong>Modified:</strong> {new Date(stat.updatedAt).toLocaleString()}</div>
          </>
        ) : (
          <div>Path not found: {propertiesDialog.path}</div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
          <button type="button" class="os-btn primary" autofocus onClick={() => windowStore.closeProperties()}>
            Close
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
              <i class={app.icon} style={{ color: app.color, fontSize: '18px' }} />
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

function AboutModal({ open }: { open: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  if (!open) return <dialog ref={ref} class="os-dialog" />;

  return (
    <dialog
      ref={ref}
      class="os-dialog"
      style={{ width: '620px', maxHeight: '80vh' }}
      aria-labelledby="about-title"
      onCancel={(e) => {
        e.preventDefault();
        windowStore.setPartial({ aboutOpen: false });
      }}
    >
      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <i class="ri-sparkling-fill" style={{ fontSize: '26px', color: 'var(--accent)' }} />
            <div>
              <h1 id="about-title" style={{ margin: 0, fontSize: '18px' }}>RiffOS 2.0</h1>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Lightweight Preact + TypeScript Desktop Simulator with SMC Engine
              </div>
            </div>
          </div>
          <button
            type="button"
            class="os-btn primary"
            autofocus
            onClick={() => windowStore.setPartial({ aboutOpen: false })}
          >
            Close
          </button>
        </div>

        <div
          class="md-body"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            fontSize: '13px',
          }}
          dangerouslySetInnerHTML={{ __html: renderMarkdown(smcIntroMd) }}
        />
      </div>
    </dialog>
  );
}

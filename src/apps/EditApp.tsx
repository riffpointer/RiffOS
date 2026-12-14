import { useRef, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { fs, VirtualFileSystem } from '../core/fileSystem';
import { windowStore } from '../core/windowStore';

export default function EditApp({ winId, args }: AppProps) {
  const initialPath = (args as { filePath?: string } | undefined)?.filePath ?? null;
  const [filePath, setFilePath] = useState<string | null>(initialPath);
  const [content, setContent] = useState<string>(() => {
    if (initialPath) {
      const res = fs.cat(initialPath);
      return res.ok ? (res.content ?? '') : '';
    }
    return '';
  });
  const [dirty, setDirty] = useState(false);
  const [showStatus, setShowStatus] = useState(true);
  const [cursorLine, setCursorLine] = useState(1);
  const [cursorCol, setCursorCol] = useState(1);

  const filePopRef = useRef<HTMLDivElement>(null);
  const editPopRef = useRef<HTMLDivElement>(null);
  const viewPopRef = useRef<HTMLDivElement>(null);
  const helpPopRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const closeMenus = () => {
    [filePopRef, editPopRef, viewPopRef, helpPopRef].forEach((r) => {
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

  const save = async (saveAs = false): Promise<boolean> => {
    let target = filePath;
    if (!target || saveAs) {
      target = await windowStore.showFileDialog({
        mode: 'save',
        title: 'DOS Edit — Save As',
        defaultFileName: filePath ? VirtualFileSystem.baseName(filePath) : 'NONAME.TXT',
      });
      if (!target) return false;
    }
    fs.write(target, content);
    setFilePath(target);
    setDirty(false);
    return true;
  };

  const confirmDiscard = async (): Promise<boolean> => {
    if (!dirty) return true;
    const res = await windowStore.messageBox('DOS Editor', 'Warning: File has not been saved. Save now?', {
      buttons: 'yesnocancel',
      icon: 'ri-alert-line',
    });
    if (res === 'yes') return await save(false);
    return res === 'no';
  };

  const open = async () => {
    if (!(await confirmDiscard())) return;
    const chosen = await windowStore.showFileDialog({ mode: 'open', title: 'DOS Edit — Open' });
    if (!chosen) return;
    const res = fs.cat(chosen);
    if (res.ok) {
      setFilePath(chosen);
      setContent(res.content ?? '');
      setDirty(false);
    }
  };

  const updateCursor = () => {
    const ta = taRef.current;
    if (!ta) return;
    const before = ta.value.slice(0, ta.selectionStart);
    const lines = before.split('\n');
    setCursorLine(lines.length);
    setCursorCol(lines[lines.length - 1].length + 1);
  };

  const lineCount = content.split('\n').length;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: '#0000aa',
        color: '#ffffff',
        fontFamily: 'var(--font-mono)',
        fontSize: '13px',
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void save(e.shiftKey);
        }
      }}
    >
      <div style={{ display: 'flex', gap: '4px', padding: '2px 8px', background: '#aaaaaa', color: '#000000', fontWeight: 600 }}>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 8px' }} onClick={(e) => openMenu(filePopRef, e.currentTarget)}>File</button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 8px' }} onClick={(e) => openMenu(editPopRef, e.currentTarget)}>Edit</button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 8px' }} onClick={(e) => openMenu(viewPopRef, e.currentTarget)}>View</button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 8px' }} onClick={(e) => openMenu(helpPopRef, e.currentTarget)}>Help</button>
      </div>

      <div ref={filePopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={async () => { closeMenus(); if (await confirmDiscard()) { setFilePath(null); setContent(''); setDirty(false); } }}>New</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void open(); }}>Open...</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void save(false); }}>Save</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void save(true); }}>Save As...</button>
        <div class="os-menu-sep" />
        <button type="button" class="os-menu-item danger" onClick={async () => { closeMenus(); if (await confirmDiscard()) windowStore.closeWindow(winId); }}>Exit</button>
      </div>

      <div ref={editPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); taRef.current?.select(); }}>Select All</button>
      </div>

      <div ref={viewPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); setShowStatus(!showStatus); }}>Toggle Status Bar</button>
      </div>

      <div ref={helpPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void windowStore.messageBox('MS-DOS Editor', 'RiffOS MS-DOS Editor\nCtrl+S to Save, Tab to indent.'); }}>About</button>
      </div>

      <div style={{ textAlign: 'center', padding: '2px 0', borderBottom: '1px solid #55ffff', color: '#55ffff' }}>
        {filePath ? VirtualFileSystem.baseName(filePath) : 'UNTITLED'} {dirty ? '*' : ''}
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <div
          ref={gutterRef}
          style={{
            width: '44px',
            padding: '10px 6px',
            textAlign: 'right',
            color: '#55ffff',
            borderRight: '1px solid #00aaaa',
            overflow: 'hidden',
            lineHeight: '1.5',
            userSelect: 'none',
          }}
        >
          {Array.from({ length: lineCount }).map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          ref={taRef}
          value={content}
          spellcheck={false}
          style={{
            flex: 1,
            background: '#0000aa',
            color: '#ffffff',
            border: 'none',
            outline: 'none',
            resize: 'none',
            padding: '10px 12px',
            fontFamily: 'var(--font-mono)',
            fontSize: '13px',
            lineHeight: '1.5',
          }}
          onScroll={() => {
            if (gutterRef.current && taRef.current) gutterRef.current.scrollTop = taRef.current.scrollTop;
          }}
          onClick={updateCursor}
          onKeyUp={updateCursor}
          onInput={(e) => {
            setContent((e.target as HTMLTextAreaElement).value);
            setDirty(true);
            updateCursor();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const ta = e.currentTarget;
              const start = ta.selectionStart;
              const end = ta.selectionEnd;
              setContent(content.slice(0, start) + '\t' + content.slice(end));
              setDirty(true);
              setTimeout(() => {
                ta.selectionStart = ta.selectionEnd = start + 1;
                updateCursor();
              }, 0);
            }
          }}
        />
      </div>

      {showStatus && (
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 12px', background: '#00aaaa', color: '#000000', fontWeight: 600 }}>
          <span>F1=Help  Ctrl+S=Save  Tab=Indent</span>
          <span>Line:{cursorLine}  Col:{cursorCol}</span>
        </div>
      )}
    </div>
  );
}

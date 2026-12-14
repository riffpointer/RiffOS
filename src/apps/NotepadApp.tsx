import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
import { fs, VirtualFileSystem } from '../core/fileSystem';
import { detectLanguage, highlightCode, type SyntaxLanguage } from '../core/syntaxHighlighter';
import { windowStore } from '../core/windowStore';

export default function NotepadApp({ winId, args }: AppProps) {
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
  const [lang, setLang] = useState<SyntaxLanguage | 'auto'>('auto');
  const [cursorLine, setCursorLine] = useState(1);
  const [cursorCol, setCursorCol] = useState(1);

  const filePopRef = useRef<HTMLDivElement>(null);
  const editPopRef = useRef<HTMLDivElement>(null);
  const viewPopRef = useRef<HTMLDivElement>(null);
  const helpPopRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const preRef = useRef<HTMLPreElement>(null);

  const effectiveLang: SyntaxLanguage = lang === 'auto' ? detectLanguage(filePath ?? '') : lang;

  useEffect(() => {
    const name = filePath ? VirtualFileSystem.baseName(filePath) : 'Untitled';
    windowStore.setWindowTitle(winId, `${dirty ? '*' : ''}${name} — Notepad`);
  }, [filePath, dirty, winId]);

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

  const saveFile = async (saveAs = false): Promise<boolean> => {
    let target = filePath;
    if (!target || saveAs) {
      target = await windowStore.showFileDialog({
        mode: 'save',
        title: 'Save File',
        defaultFileName: filePath ? VirtualFileSystem.baseName(filePath) : 'untitled.txt',
      });
      if (!target) return false;
    }
    const result = fs.write(target, content);
    if (!result.ok) {
      await windowStore.messageBox('Notepad', result.error ?? 'Unable to save file.');
      return false;
    }
    setFilePath(target);
    setDirty(false);
    return true;
  };

  const confirmDiscard = async (): Promise<boolean> => {
    if (!dirty) return true;
    const name = filePath ? VirtualFileSystem.baseName(filePath) : 'Untitled';
    const res = await windowStore.messageBox('Notepad', `Do you want to save changes to ${name}?`, {
      buttons: 'yesnocancel',
      icon: 'hgi-stroke hgi-help-circle',
    });
    if (res === 'yes') return await saveFile(false);
    return res === 'no';
  };

  // Caption, taskbar and keyboard closes all use the same unsaved-changes prompt.
  const confirmRef = useRef(confirmDiscard);
  confirmRef.current = confirmDiscard;
  useEffect(() => {
    windowStore.configure(winId, { onClose: dirty ? () => {
      void confirmRef.current().then(confirmed => {
        if (!confirmed) return;
        windowStore.configure(winId, { onClose: null });
        windowStore.closeWindow(winId);
      });
      return false;
    } : null });
  }, [winId, dirty]);

  const newFile = async () => {
    if (!(await confirmDiscard())) return;
    setFilePath(null);
    setContent('');
    setDirty(false);
  };

  const openFile = async () => {
    if (!(await confirmDiscard())) return;
    const chosen = await windowStore.showFileDialog({ mode: 'open', title: 'Open File' });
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

  const syncScroll = () => {
    const ta = taRef.current;
    if (!ta) return;
    if (gutterRef.current) gutterRef.current.scrollTop = ta.scrollTop;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
  };

  const lineCount = content.split('\n').length;

  return (
    <div
      class="app-shell classic-notepad"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void saveFile(e.shiftKey);
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
          e.preventDefault();
          void openFile();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
          e.preventDefault();
          void newFile();
        }
      }}
    >
      <div class="app-toolbar">
        <button type="button" class="os-btn" onClick={(e) => openMenu(filePopRef, e.currentTarget)}>
          File
        </button>
        <button type="button" class="os-btn" onClick={(e) => openMenu(editPopRef, e.currentTarget)}>
          Edit
        </button>
        <button type="button" class="os-btn" onClick={(e) => openMenu(viewPopRef, e.currentTarget)}>
          View
        </button>
        <button type="button" class="os-btn" onClick={(e) => openMenu(helpPopRef, e.currentTarget)}>
          Help
        </button>
      </div>

      <div ref={filePopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void newFile(); }}>New (Ctrl+N)</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void openFile(); }}>Open... (Ctrl+O)</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void saveFile(false); }}>Save (Ctrl+S)</button>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); void saveFile(true); }}>Save As...</button>
        <div class="os-menu-sep" />
        <button type="button" class="os-menu-item danger" onClick={() => { closeMenus(); windowStore.closeWindow(winId); }}>Exit</button>
      </div>

      <div ref={editPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button type="button" class="os-menu-item" onClick={() => { closeMenus(); taRef.current?.select(); }}>Select All (Ctrl+A)</button>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeMenus();
            const ta = taRef.current;
            if (ta) void navigator.clipboard?.writeText(ta.value.slice(ta.selectionStart, ta.selectionEnd));
          }}
        >
          Copy
        </button>
      </div>

      <div ref={viewPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        {(['auto', 'plain', 'smc', 'html', 'json'] as const).map((l) => (
          <button key={l} type="button" class="os-menu-item" onClick={() => { closeMenus(); setLang(l); }}>
            <i class={lang === l ? 'hgi-stroke hgi-tick-01' : 'hgi-stroke hgi-square'} /> Syntax: {l.toUpperCase()}
          </button>
        ))}
      </div>

      <div ref={helpPopRef} class="os-popover-menu" {...({ popover: 'auto' } as Record<string, unknown>)}>
        <button
          type="button"
          class="os-menu-item"
          onClick={() => {
            closeMenus();
            void windowStore.messageBox('About Notepad', 'RiffOS Notepad\nLightweight editor with live syntax highlighting.', { icon: 'hgi-stroke hgi-file-02' });
          }}
        >
          About Notepad
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden', fontFamily: 'var(--font-mono)', fontSize: '13px', position: 'relative' }}>
        <div
          ref={gutterRef}
          style={{
            width: '46px',
            padding: '10px 6px',
            textAlign: 'right',
            color: 'var(--text-muted)',
            background: 'var(--bg-surface)',
            borderRight: '1px solid var(--border-color)',
            overflow: 'hidden',
            lineHeight: '1.5',
            userSelect: 'none',
            flexShrink: 0,
          }}
        >
          {Array.from({ length: lineCount }).map((_, i) => (
            <div key={i} style={i + 1 === cursorLine ? { color: '#fff', fontWeight: 700 } : undefined}>
              {i + 1}
            </div>
          ))}
        </div>

        <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#1e1e1e' }}>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: `${10 + (cursorLine - 1) * 19.5}px`,
              height: '19.5px',
              background: 'rgba(255, 255, 255, 0.04)',
              pointerEvents: 'none',
            }}
          />
          <pre
            ref={preRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              margin: 0,
              padding: '10px 12px',
              fontFamily: 'var(--font-mono)',
              fontSize: '13px',
              lineHeight: '1.5',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              pointerEvents: 'none',
              overflow: 'hidden',
            }}
            dangerouslySetInnerHTML={{ __html: highlightCode(effectiveLang, content) + '\n' }}
          />
          <textarea
            ref={taRef}
            value={content}
            spellcheck={false}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              border: 'none',
              outline: 'none',
              resize: 'none',
              padding: '10px 12px',
              background: 'transparent',
              color: 'transparent',
              caretColor: '#ffffff',
              fontFamily: 'var(--font-mono)',
              fontSize: '13px',
              lineHeight: '1.5',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              tabSize: 4,
            }}
            onScroll={syncScroll}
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
                const next = content.slice(0, start) + '\t' + content.slice(end);
                setContent(next);
                setDirty(true);
                setTimeout(() => {
                  ta.selectionStart = ta.selectionEnd = start + 1;
                  updateCursor();
                }, 0);
              }
            }}
          />
        </div>
      </div>

      <div class="app-statusbar">
        <span>{filePath ?? 'Untitled'}</span>
        <span>Ln {cursorLine}, Col {cursorCol} · {effectiveLang.toUpperCase()}</span>
      </div>
    </div>
  );
}

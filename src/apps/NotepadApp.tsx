import { useEffect, useState } from 'preact/hooks';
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
  const [lang, setLang] = useState<SyntaxLanguage>(() => (initialPath ? detectLanguage(initialPath) : 'plain'));
  const [previewSyntax, setPreviewSyntax] = useState(false);

  useEffect(() => {
    const name = filePath ? VirtualFileSystem.baseName(filePath) : 'Untitled';
    windowStore.setWindowTitle(winId, `${dirty ? '*' : ''}${name} — Notepad`);
  }, [filePath, dirty, winId]);

  const openFile = async () => {
    const chosen = await windowStore.showFileDialog({ mode: 'open', title: 'Open File' });
    if (!chosen) return;
    const res = fs.cat(chosen);
    if (res.ok) {
      setFilePath(chosen);
      setContent(res.content ?? '');
      setLang(detectLanguage(chosen));
      setDirty(false);
    }
  };

  const saveFile = async (saveAs = false) => {
    let target = filePath;
    if (!target || saveAs) {
      target = await windowStore.showFileDialog({
        mode: 'save',
        title: 'Save File',
        defaultFileName: filePath ? VirtualFileSystem.baseName(filePath) : 'untitled.txt',
      });
      if (!target) return;
    }
    fs.write(target, content);
    setFilePath(target);
    setLang(detectLanguage(target));
    setDirty(false);
  };

  const lineCount = content.split('\n').length;

  return (
    <div
      class="app-shell"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void saveFile(e.shiftKey);
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
          e.preventDefault();
          void openFile();
        }
      }}
    >
      <div class="app-toolbar">
        <button
          type="button"
          class="os-btn"
          onClick={() => {
            setFilePath(null);
            setContent('');
            setDirty(false);
          }}
        >
          <i class="ri-file-add-line" /> New
        </button>
        <button type="button" class="os-btn" onClick={() => void openFile()}>
          <i class="ri-folder-open-line" /> Open
        </button>
        <button type="button" class="os-btn primary" onClick={() => void saveFile(false)}>
          <i class="ri-save-line" /> Save
        </button>
        <button type="button" class="os-btn" onClick={() => void saveFile(true)}>
          Save As
        </button>
        <div style={{ flex: 1 }} />
        <select
          class="os-input"
          style={{ width: 'auto' }}
          value={lang}
          onChange={(e) => setLang((e.target as HTMLSelectElement).value as SyntaxLanguage)}
        >
          <option value="plain">Plain Text</option>
          <option value="smc">SMC Script</option>
          <option value="html">HTML / XML</option>
          <option value="json">JSON</option>
        </select>
        <button
          type="button"
          class={`os-btn ${previewSyntax ? 'primary' : ''}`}
          onClick={() => setPreviewSyntax(!previewSyntax)}
        >
          <i class="ri-code-s-slash-line" /> Highlight
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden', fontFamily: 'var(--font-mono)', fontSize: '13px' }}>
        <div
          style={{
            width: '44px',
            padding: '10px 6px',
            textAlign: 'right',
            color: 'var(--text-muted)',
            background: 'var(--bg-surface)',
            borderRight: '1px solid var(--border-color)',
            overflow: 'hidden',
            lineHeight: '1.5',
            userSelect: 'none',
          }}
        >
          {Array.from({ length: lineCount }).map((_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>

        {previewSyntax ? (
          <pre
            style={{
              flex: 1,
              margin: 0,
              padding: '10px 12px',
              overflow: 'auto',
              lineHeight: '1.5',
            }}
            dangerouslySetInnerHTML={{ __html: highlightCode(lang, content) }}
          />
        ) : (
          <textarea
            value={content}
            spellcheck={false}
            style={{
              flex: 1,
              border: 'none',
              outline: 'none',
              resize: 'none',
              padding: '10px 12px',
              background: 'transparent',
              fontFamily: 'var(--font-mono)',
              fontSize: '13px',
              lineHeight: '1.5',
              tabSize: 2,
            }}
            onInput={(e) => {
              setContent((e.target as HTMLTextAreaElement).value);
              setDirty(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                const ta = e.currentTarget;
                const start = ta.selectionStart;
                const end = ta.selectionEnd;
                const next = content.slice(0, start) + '  ' + content.slice(end);
                setContent(next);
                setDirty(true);
                setTimeout(() => {
                  ta.selectionStart = ta.selectionEnd = start + 2;
                }, 0);
              }
            }}
          />
        )}
      </div>

      <div class="app-statusbar">
        <span>{filePath ?? 'Untitled'}</span>
        <span>{lineCount} lines · {content.length} chars · {lang.toUpperCase()}</span>
      </div>
    </div>
  );
}

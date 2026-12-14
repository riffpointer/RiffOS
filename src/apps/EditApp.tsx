import { useState } from 'preact/hooks';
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

  const open = async () => {
    const chosen = await windowStore.showFileDialog({ mode: 'open', title: 'DOS Edit — Open' });
    if (!chosen) return;
    const res = fs.cat(chosen);
    if (res.ok) {
      setFilePath(chosen);
      setContent(res.content ?? '');
      setDirty(false);
    }
  };

  const save = async (saveAs = false) => {
    let target = filePath;
    if (!target || saveAs) {
      target = await windowStore.showFileDialog({
        mode: 'save',
        title: 'DOS Edit — Save As',
        defaultFileName: filePath ? VirtualFileSystem.baseName(filePath) : 'NONAME.TXT',
      });
      if (!target) return;
    }
    fs.write(target, content);
    setFilePath(target);
    setDirty(false);
  };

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
    >
      <div
        style={{
          display: 'flex',
          gap: '14px',
          padding: '4px 12px',
          background: '#aaaaaa',
          color: '#000000',
          fontWeight: 600,
        }}
      >
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => { setFilePath(null); setContent(''); setDirty(false); }}>
          New
        </button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => void open()}>
          Open
        </button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => void save(false)}>
          Save
        </button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => void save(true)}>
          Save As
        </button>
        <button type="button" style={{ background: 'none', border: 'none', cursor: 'pointer' }} onClick={() => windowStore.closeWindow(winId)}>
          Exit
        </button>
      </div>

      <div
        style={{
          textAlign: 'center',
          padding: '2px 0',
          borderBottom: '1px solid #55ffff',
          color: '#55ffff',
        }}
      >
        {filePath ? VirtualFileSystem.baseName(filePath) : 'UNTITLED'} {dirty ? '*' : ''}
      </div>

      <textarea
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
        onInput={(e) => {
          setContent((e.target as HTMLTextAreaElement).value);
          setDirty(true);
        }}
      />

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          padding: '3px 12px',
          background: '#00aaaa',
          color: '#000000',
          fontWeight: 600,
        }}
      >
        <span>MS-DOS Editor (RiffOS)</span>
        <span>Lines: {content.split('\n').length}</span>
      </div>
    </div>
  );
}

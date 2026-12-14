import { useEffect, useRef, useState } from 'preact/hooks';
import { appRegistry, type AppProps } from '../core/appRegistry';
import { fs } from '../core/fileSystem';
import { renderMarkdown } from '../core/markdown';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
import { windowStore } from '../core/windowStore';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface ChatThread {
  id: string;
  title: string;
  messages: ChatMessage[];
}

const HISTORY_KEY = 'gos_assistant_history';
const API_KEY_STORAGE = 'gos_assistant_api_key';

export default function AssistantApp(_props: AppProps) {
  const [threads, setThreads] = useState<ChatThread[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [activeId, setActiveId] = useState<string | null>(() => threads[0]?.id ?? null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPrefs, setShowPrefs] = useState(false);
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(API_KEY_STORAGE) ?? '');
  const [model, setModel] = useState(() =>
    registry.get('Software.GlitterOS.Assistant.Model', 'gemini-2.5-flash')
  );
  const endRef = useRef<HTMLDivElement>(null);

  const activeThread = threads.find((t) => t.id === activeId) ?? null;

  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(threads));
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [activeThread?.messages.length, loading]);

  const executeOsCommands = (text: string) => {
    const regex = /gOS_MCPCmd::([a-zA-Z0-9_]+)\(([^)]*)\)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const cmd = match[1];
      const rawArg = match[2].replace(/^['"]|['"]$/g, '').trim();
      if (cmd === 'open_app') processManager.launchApp(rawArg);
      else if (cmd === 'set_wallpaper_from_url') windowStore.setWallpaper(rawArg, 'home');
      else if (cmd === 'open_folder_in_explorer') processManager.launchApp('filemanager', { path: rawArg });
      else if (cmd === 'lock_system') windowStore.setPartial({ locked: true });
      else if (cmd === 'sleep_system') windowStore.setPartial({ sleeping: true });
      else if (cmd === 'save_to_file') {
        const [p, ...rest] = rawArg.split(',');
        if (p) fs.write(p.trim(), rest.join(',').trim());
      }
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    if (!apiKey) {
      setShowPrefs(true);
      return;
    }

    let threadId = activeId;
    if (!threadId) {
      const created: ChatThread = { id: `t-${Date.now()}`, title: text.slice(0, 32), messages: [] };
      setThreads((prev) => [created, ...prev]);
      threadId = created.id;
      setActiveId(threadId);
    }

    const userMsg: ChatMessage = { role: 'user', text };
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, userMsg] } : t))
    );
    setInput('');
    setLoading(true);

    try {
      const currentMsgs = [...(threads.find((t) => t.id === threadId)?.messages ?? []), userMsg];
      const appsList = appRegistry.getAll().map((a) => a.id).join(', ');
      const sysInstruction = `You are RiffOS Assistant. Available apps: ${appsList}. You may invoke OS actions using gOS_MCPCmd::open_app("appId"), gOS_MCPCmd::lock_system(), gOS_MCPCmd::sleep_system(), or gOS_MCPCmd::set_wallpaper_from_url("url").`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysInstruction }] },
            contents: currentMsgs.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
          }),
        }
      );

      const data = await res.json();
      const reply =
        data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ||
        data?.error?.message ||
        'No response.';

      executeOsCommands(reply);
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId ? { ...t, messages: [...t.messages, { role: 'model', text: reply }] } : t
        )
      );
    } catch (err) {
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? { ...t, messages: [...t.messages, { role: 'model', text: `Error: ${String(err)}` }] }
            : t
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="app-shell">
      <div class="app-toolbar">
        <button
          type="button"
          class="os-btn primary"
          onClick={() => {
            const created: ChatThread = { id: `t-${Date.now()}`, title: 'New Chat', messages: [] };
            setThreads((p) => [created, ...p]);
            setActiveId(created.id);
          }}
        >
          <i class="ri-add-line" /> New Chat
        </button>
        <div style={{ flex: 1 }} />
        <button type="button" class="os-btn" onClick={() => setShowPrefs(!showPrefs)}>
          <i class="ri-settings-4-line" /> Preferences
        </button>
      </div>

      {showPrefs ? (
        <div class="app-main" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '460px' }}>
          <h3 style={{ margin: 0 }}>Assistant Preferences</h3>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
            <span>Gemini API Key</span>
            <input
              type="password"
              class="os-input"
              value={apiKey}
              placeholder="AIza..."
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                setApiKey(v);
                localStorage.setItem(API_KEY_STORAGE, v);
              }}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
            <span>Model</span>
            <input
              type="text"
              class="os-input"
              value={model}
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                setModel(v);
                registry.set('Software.GlitterOS.Assistant.Model', v);
              }}
            />
          </label>
          <button type="button" class="os-btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => setShowPrefs(false)}>
            Done
          </button>
        </div>
      ) : (
        <div class="app-split">
          <aside class="app-sidebar" style={{ width: '190px' }}>
            {threads.map((t) => (
              <button
                key={t.id}
                type="button"
                class={`app-sidebar-item ${t.id === activeId ? 'active' : ''}`}
                onClick={() => setActiveId(t.id)}
              >
                <i class="ri-chat-3-line" />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
              </button>
            ))}
          </aside>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {!activeThread || activeThread.messages.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', marginTop: '48px', fontSize: '13px' }}>
                  <i class="ri-sparkling-2-fill" style={{ fontSize: '32px', color: 'var(--accent)', display: 'block', marginBottom: '8px' }} />
                  Ask RiffOS Assistant anything or configure your Gemini API key in Preferences.
                </div>
              ) : (
                activeThread.messages.map((m, idx) => (
                  <div
                    key={idx}
                    style={{
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '82%',
                      padding: '10px 14px',
                      borderRadius: 'var(--radius-md)',
                      background: m.role === 'user' ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: m.role === 'user' ? '#fff' : 'var(--text-primary)',
                      fontSize: '13px',
                    }}
                  >
                    {m.role === 'user' ? (
                      m.text
                    ) : (
                      <div class="md-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.text) }} />
                    )}
                  </div>
                ))
              )}
              {loading && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Thinking...</div>}
              <div ref={endRef} />
            </div>

            <div class="app-toolbar" style={{ borderTop: '1px solid var(--border-color)', borderBottom: 'none' }}>
              <input
                type="text"
                class="os-input"
                style={{ flex: 1 }}
                placeholder="Ask Assistant..."
                value={input}
                onInput={(e) => setInput((e.target as HTMLInputElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void send();
                }}
              />
              <button type="button" class="os-btn primary" onClick={() => void send()} disabled={loading}>
                <i class="ri-send-plane-fill" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

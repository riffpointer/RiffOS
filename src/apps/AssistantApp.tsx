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
  temp?: boolean;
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
  const [modelsList, setModelsList] = useState<string[]>(['gemini-2.5-flash', 'gemini-2.5-pro']);
  const [modelStatus, setModelStatus] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const activeThread = threads.find((t) => t.id === activeId) ?? null;

  useEffect(() => {
    const persistent = threads.filter((t) => !t.temp);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(persistent));
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [activeThread?.messages.length, loading]);

  const fetchModels = async (key: string) => {
    if (!key.trim()) {
      setModelStatus('Enter an API key to load models.');
      return;
    }
    setModelStatus('Fetching models...');
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
      const data = await res.json();
      if (!res.ok) {
        setModelStatus(data?.error?.message || 'Invalid API key');
        return;
      }
      const names: string[] = (data.models || [])
        .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
        .map((m: { name: string }) => m.name.replace(/^models\//, ''));
      if (names.length > 0) {
        setModelsList(names);
        if (!names.includes(model)) {
          setModel(names[0]);
          registry.set('Software.GlitterOS.Assistant.Model', names[0]);
        }
        setModelStatus(`Loaded ${names.length} models.`);
      } else {
        setModelStatus('No compatible models found.');
      }
    } catch {
      setModelStatus('Network error fetching models.');
    }
  };

  const executeOsCommands = (text: string) => {
    const regex = /gOS_MCPCmd::([a-zA-Z0-9_]+)\(([\s\S]*?)\)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const cmd = match[1];
      const rawArg = match[2].replace(/^['"`]+|['"`]+$/g, '').trim();
      if (cmd === 'open_app') processManager.launchApp(rawArg);
      else if (cmd === 'set_wallpaper_from_url') windowStore.setWallpaper(rawArg, 'home');
      else if (cmd === 'open_folder_in_explorer') processManager.launchApp('filemanager', { path: rawArg });
      else if (cmd === 'lock_system') windowStore.setPartial({ locked: true });
      else if (cmd === 'sleep_system') windowStore.setPartial({ sleeping: true });
      else if (cmd === 'restart_system') location.reload();
      else if (cmd === 'shutdown_system') windowStore.setPartial({ locked: true });
      else if (cmd === 'run_in_cmd') processManager.launchApp('cmd');
      else if (cmd === 'open_menu') windowStore.setPartial({ searchOpen: true });
      else if (cmd === 'save_to_file') {
        const idx = rawArg.indexOf(',');
        if (idx > 0) {
          const p = rawArg.slice(0, idx).trim().replace(/^['"]|['"]$/g, '');
          const body = rawArg.slice(idx + 1).trim().replace(/^['"`]+|['"`]+$/g, '');
          if (p) fs.write(p, body);
        }
      }
    }
  };

  const createChat = (temp = false) => {
    const created: ChatThread = {
      id: `t-${Date.now()}`,
      title: temp ? 'Temporary Chat' : 'New Chat',
      temp,
      messages: [],
    };
    setThreads((p) => [created, ...p]);
    setActiveId(created.id);
    setShowPrefs(false);
  };

  const deleteThread = async (id: string, isTemp?: boolean) => {
    if (!isTemp) {
      const ok = await windowStore.messageBox('Delete Chat', 'Delete this conversation?', { buttons: 'yesno' });
      if (ok !== 'yes') return;
    }
    setThreads((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeId === id) setActiveId(next[0]?.id ?? null);
      return next;
    });
  };

  const clearHistory = async () => {
    const ok = await windowStore.messageBox('Clear History', 'Delete all saved chat history?', { buttons: 'yesno' });
    if (ok !== 'yes') return;
    setThreads([]);
    setActiveId(null);
    localStorage.removeItem(HISTORY_KEY);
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
      const created: ChatThread = { id: `t-${Date.now()}`, title: text.slice(0, 24), messages: [] };
      setThreads((prev) => [created, ...prev]);
      threadId = created.id;
      setActiveId(threadId);
    }

    const userMsg: ChatMessage = { role: 'user', text };
    setThreads((prev) =>
      prev.map((t) => {
        if (t.id !== threadId) return t;
        const nextTitle = t.messages.length === 0 && !t.temp ? text.slice(0, 24) : t.title;
        return { ...t, title: nextTitle, messages: [...t.messages, userMsg] };
      })
    );
    setInput('');
    setLoading(true);

    try {
      const currentMsgs = [...(threads.find((t) => t.id === threadId)?.messages ?? []), userMsg];
      const appsList = appRegistry.getAll().map((a) => a.id).join(', ');
      const sysInstruction = `You are RiffOS Assistant. Available apps: ${appsList}. You may invoke OS actions using gOS_MCPCmd::open_app("appId"), gOS_MCPCmd::lock_system(), gOS_MCPCmd::sleep_system(), gOS_MCPCmd::set_wallpaper_from_url("url"), gOS_MCPCmd::open_folder_in_explorer("path"), gOS_MCPCmd::save_to_file("path", "content").`;

      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysInstruction }] },
            contents: currentMsgs.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
          }),
        }
      );

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }

      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId ? { ...t, messages: [...t.messages, { role: 'model', text: '' }] } : t
        )
      );

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let fullReply = '';
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;
          try {
            const parsed = JSON.parse(jsonStr);
            const chunk = parsed?.candidates?.[0]?.content?.parts
              ?.map((p: { text?: string }) => p.text ?? '')
              .join('');
            if (chunk) {
              fullReply += chunk;
              setThreads((prev) =>
                prev.map((t) => {
                  if (t.id !== threadId) return t;
                  const msgs = [...t.messages];
                  msgs[msgs.length - 1] = { role: 'model', text: fullReply };
                  return { ...t, messages: msgs };
                })
              );
            }
          } catch {
            // ignore partial SSE JSON chunks
          }
        }
      }

      executeOsCommands(fullReply);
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
      {showPrefs ? (
        <div class="app-main" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px', maxWidth: '480px' }}>
          <h3 style={{ margin: 0 }}>Assistant Preferences</h3>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
            <span>Gemini API Key</span>
            <div style={{ display: 'flex', gap: '6px' }}>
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
              <button type="button" class="os-btn" onClick={() => void fetchModels(apiKey)}>
                Verify
              </button>
            </div>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' }}>
            <span>Model</span>
            <select
              class="os-input"
              value={model}
              onChange={(e) => {
                const v = (e.target as HTMLSelectElement).value;
                setModel(v);
                registry.set('Software.GlitterOS.Assistant.Model', v);
              }}
            >
              {modelsList.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            {modelStatus && <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{modelStatus}</span>}
          </label>
          <button type="button" class="os-btn primary" style={{ alignSelf: 'flex-start' }} onClick={() => setShowPrefs(false)}>
            Done
          </button>
        </div>
      ) : (
        <div class="app-split" style={{ background: '#1c1c1c' }}>
          <aside class="app-sidebar" style={{ width: '215px', background: '#222222', borderRight: '1px solid #333', padding: '10px', gap: '8px' }}>
            <button type="button" class="os-btn" style={{ width: '100%', padding: '8px' }} onClick={() => createChat(false)}>
              <i class="ri-add-line" /> New Chat
            </button>
            <button type="button" class="os-btn" style={{ width: '100%', padding: '8px' }} onClick={() => createChat(true)}>
              <i class="ri-spy-line" /> Temporary Chat
            </button>
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '4px' }}>
              {threads.map((t) => (
                <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                  <button
                    type="button"
                    class={`app-sidebar-item ${t.id === activeId ? 'active' : ''}`}
                    style={{ flex: 1, minWidth: 0, borderRadius: 0 }}
                    onClick={() => setActiveId(t.id)}
                  >
                    <i class={t.temp ? 'ri-spy-line' : 'ri-chat-3-line'} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                  </button>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#888', padding: '4px' }}
                    title="Delete Chat"
                    onClick={() => void deleteThread(t.id, t.temp)}
                  >
                    <i class="ri-delete-bin-6-line" style={{ fontSize: '13px' }} />
                  </button>
                </div>
              ))}
            </div>
            <div style={{ borderTop: '1px solid #333', paddingTop: '8px', display: 'flex', gap: '6px' }}>
              <button
                type="button"
                class="os-btn"
                style={{ flex: 1, fontSize: '12px' }}
                onClick={() => {
                  setShowPrefs(true);
                  if (apiKey) void fetchModels(apiKey);
                }}
              >
                <i class="ri-settings-4-line" /> Prefs
              </button>
              <button type="button" class="os-btn" style={{ flex: 1, fontSize: '12px' }} onClick={() => void clearHistory()}>
                <i class="ri-delete-bin-line" /> Clear
              </button>
            </div>
          </aside>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {!activeThread || activeThread.messages.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.28)', gap: '10px' }}>
                  <i class="ri-sparkling-fill" style={{ fontSize: '42px' }} />
                  <div style={{ fontSize: '18px', fontWeight: 400 }}>New Chat</div>
                </div>
              ) : (
                activeThread.messages.map((m, idx) => (
                  <div
                    key={idx}
                    style={{
                      alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                      maxWidth: '82%',
                      padding: '10px 14px',
                      background: m.role === 'user' ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: m.role === 'user' ? '#fff' : 'var(--text-primary)',
                      fontSize: '13px',
                    }}
                  >
                    {m.role === 'user' ? (
                      <span style={{ whiteSpace: 'pre-wrap' }}>{m.text}</span>
                    ) : (
                      <div class="md-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.text) }} />
                    )}
                  </div>
                ))
              )}
              {loading && <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>••• Thinking</div>}
              <div ref={endRef} />
            </div>

            <div class="app-toolbar" style={{ borderTop: '1px solid var(--border-color)', borderBottom: 'none' }}>
              <textarea
                rows={1}
                class="os-input"
                style={{ flex: 1, resize: 'none', maxHeight: '100px' }}
                placeholder="Ask Assistant... (Shift+Enter for newline)"
                value={input}
                onInput={(e) => setInput((e.target as HTMLTextAreaElement).value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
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

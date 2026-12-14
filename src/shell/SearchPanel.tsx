import { AppState } from './AppState';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { appRegistry } from '../core/appRegistry';
import { fs } from '../core/fileSystem';
import { toHugeIcon } from '../core/hugeIcons';
import { processManager } from '../core/processManager';
import { windowStore, useWindowStore } from '../core/windowStore';

type SearchTab = 'all' | 'apps' | 'documents' | 'settings';

interface SearchEntry {
  key: string;
  kind: 'app' | 'doc' | 'setting';
  id: string;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  args?: Record<string, unknown>;
}

const SETTING_ITEMS: SearchEntry[] = [
  { key: 'set-bg', kind: 'setting', id: 'controlpanel', title: 'Background & Wallpaper', subtitle: 'System settings', icon: 'hgi-stroke hgi-image-01', color: '#38bdf8', args: { section: 'background' } },
  { key: 'set-col', kind: 'setting', id: 'controlpanel', title: 'Colors & Accent', subtitle: 'System settings', icon: 'hgi-stroke hgi-paint-board', color: '#f472b6', args: { section: 'colors' } },
  { key: 'set-sys', kind: 'setting', id: 'controlpanel', title: 'Display & System', subtitle: 'System settings', icon: 'hgi-stroke hgi-computer', color: '#60a5fa', args: { section: 'system' } },
  { key: 'set-abt', kind: 'setting', id: 'controlpanel', title: 'About RiffOS', subtitle: 'System settings', icon: 'hgi-stroke hgi-information-circle', color: '#a78bfa', args: { section: 'about' } },
];

function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (!q) return 1;
  if (t.startsWith(q)) return 100 + q.length;
  if (t.includes(q)) return 50 + q.length;

  let qi = 0;
  let score = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      score += 10;
      qi++;
    }
  }
  return qi === q.length ? score : 0;
}

export function SearchPanel() {
  const state = useWindowStore();
  const query = state.searchText ?? '';
  const [tab, setTab] = useState<SearchTab>('all');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [moreExpanded, setMoreExpanded] = useState(true);

  const docEntries = useMemo<SearchEntry[]>(() => {
    const dirs = ['C:\\Users\\User\\Desktop', 'C:\\Users\\User\\Documents'];
    const out: SearchEntry[] = [];
    for (const dir of dirs) {
      const res = fs.ls(dir);
      const list = res.ok ? (res.items ?? res.entries ?? []) : [];
      for (const item of list) {
        if (item.type !== 'file') continue;
        const fullPath = `${dir}\\${item.name}`;
        out.push({
          key: `doc-${fullPath}`,
          kind: 'doc',
          id: item.name.endsWith('.smc') ? 'cmd' : 'notepad',
          title: item.name,
          subtitle: dir.endsWith('Desktop') ? 'Desktop file' : 'Documents',
          icon: item.name.endsWith('.smc') ? 'hgi-stroke hgi-file-script' : 'hgi-stroke hgi-file-02',
          color: '#93c5fd',
          args: { filePath: fullPath },
        });
      }
    }
    return out;
  }, [state.searchOpen]);

  const appEntries = useMemo<SearchEntry[]>(() => {
    return appRegistry.getAll().map((app) => ({
      key: `app-${app.id}`,
      kind: 'app',
      id: app.id,
      title: app.name,
      subtitle: 'Desktop app',
      icon: toHugeIcon(app.icon),
      color: app.color,
    }));
  }, [state.searchOpen]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const pool =
      tab === 'apps'
        ? appEntries
        : tab === 'documents'
          ? docEntries
          : tab === 'settings'
            ? SETTING_ITEMS
            : [...appEntries, ...docEntries, ...SETTING_ITEMS];

    if (!q) return pool;
    return pool
      .map((item) => ({ item, score: fuzzyScore(q, item.title) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.item);
  }, [query, tab, appEntries, docEntries]);

  useEffect(() => {
    if (state.searchOpen) {
      setTab('all');
      setSelectedIdx(0);
    }
  }, [state.searchOpen]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  useEffect(() => {
    if (!state.searchOpen) return;
    const onNav = (e: Event) => {
      const key = (e as CustomEvent<string>).detail;
      if (key === 'ArrowDown') {
        setSelectedIdx((i) => Math.min(Math.min(7, filtered.length - 1), i + 1));
      } else if (key === 'ArrowUp') {
        setSelectedIdx((i) => Math.max(0, i - 1));
      } else if (key === 'Enter') {
        const target = filtered[selectedIdx] ?? filtered[0];
        if (target) {
          windowStore.setPartial({ searchOpen: false, searchText: '' });
          processManager.launchApp(target.id, target.args);
        }
      }
    };
    window.addEventListener('os-search-nav', onNav);
    return () => window.removeEventListener('os-search-nav', onNav);
  }, [state.searchOpen, filtered, selectedIdx]);

  if (!state.searchOpen) return null;

  const launchEntry = (entry: SearchEntry) => {
    windowStore.setPartial({ searchOpen: false, searchText: '' });
    processManager.launchApp(entry.id, entry.args);
  };

  const best = filtered[0] ?? null;
  const secondary = filtered.slice(1, 8);
  const selected = filtered[selectedIdx] ?? best;

  return (
    <>
      <div
        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: '40px', zIndex: 3499 }}
        onClick={() => windowStore.setPartial({ searchOpen: false })}
      />
      <div class="os-search-panel">
        <div class="os-search-topbar">
          <div class="os-search-tabs" role="tablist">
            {(
              [
                ['all', 'All'],
                ['apps', 'Apps'],
                ['documents', 'Documents'],
                ['settings', 'Settings'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                class={`os-search-tab ${tab === id ? 'active' : ''}`}
                onClick={() => {
                  setTab(id);
                  setSelectedIdx(0);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div class="os-search-top-actions">
            <button
              type="button"
              class="os-search-top-btn"
              onClick={() => {
                windowStore.setPartial({ searchOpen: false });
                processManager.launchApp('assistant');
              }}
            >
              Feedback
            </button>
            <button
              type="button"
              class="os-search-top-btn"
              title="Search settings"
              onClick={() => {
                windowStore.setPartial({ searchOpen: false });
                processManager.launchApp('controlpanel', { section: 'system' });
              }}
            >
              •••
            </button>
          </div>
        </div>

        <div class="os-search-body">
          <div class="os-search-list">
            {filtered.length === 0 ? (
              <AppState
                icon="hgi-stroke hgi-search-01"
                title="No results found"
                detail="Try a different keyword or switch search filters."
              >
                <button
                  type="button"
                  class="os-btn"
                  onClick={() => {
                    windowStore.setPartial({ searchText: '' });
                  }}
                >
                  Clear search
                </button>
              </AppState>
            ) : (
              <>
                {best && (
                  <>
                    <div class="os-search-sec-title">Best match</div>
                    <div class={`os-search-best-row ${selectedIdx === 0 ? 'selected' : ''}`}>
                      <button
                        type="button"
                        class="os-search-best-main"
                        onClick={() => launchEntry(best)}
                        onMouseEnter={() => setSelectedIdx(0)}
                      >
                        <i class={best.icon} style={{ color: best.color, fontSize: '26px', flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {best.title}
                          </div>
                          <div style={{ fontSize: '11.5px', color: '#b4b4b4' }}>{best.subtitle}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        class="os-search-best-arrow"
                        title="Open"
                        onClick={() => launchEntry(best)}
                      >
                        <i class="hgi-stroke hgi-arrow-right-01" />
                      </button>
                    </div>
                  </>
                )}

                {secondary.length > 0 && (
                  <>
                    <div class="os-search-sec-title">
                      {tab === 'documents' ? 'Documents' : tab === 'settings' ? 'Settings' : 'Apps'}
                    </div>
                    {secondary.map((entry, idx) => {
                      const realIdx = idx + 1;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          class={`os-search-item ${selectedIdx === realIdx ? 'selected' : ''}`}
                          onClick={() => launchEntry(entry)}
                          onMouseEnter={() => setSelectedIdx(realIdx)}
                        >
                          <i class={entry.icon} style={{ color: entry.color, fontSize: '17px', flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {entry.title}
                          </span>
                          <i class="hgi-stroke hgi-arrow-right-01 os-search-item-chevron" />
                        </button>
                      );
                    })}
                  </>
                )}

                {query.trim() && (
                  <>
                    <div class="os-search-sec-title">Search the web</div>
                    <button
                      type="button"
                      class="os-search-item"
                      onClick={() => {
                        window.open(`https://www.bing.com/search?q=${encodeURIComponent(query.trim())}`, '_blank', 'noopener');
                        windowStore.setPartial({ searchOpen: false });
                      }}
                    >
                      <i class="hgi-stroke hgi-search-01" style={{ color: '#b4b4b4', fontSize: '16px' }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <strong>{query.trim()}</strong>
                        <span style={{ color: '#9e9e9e' }}> - See web results</span>
                      </span>
                      <i class="hgi-stroke hgi-arrow-right-01 os-search-item-chevron" />
                    </button>
                  </>
                )}
              </>
            )}
          </div>

          <div class="os-search-preview">
            {selected && (
              <>
                <div class="os-search-hero">
                  <div class="os-search-hero-top">
                    <i class={selected.icon} style={{ color: selected.color, fontSize: '46px' }} />
                    <div class="os-search-hero-title">{selected.title}</div>
                    <div class="os-search-hero-sub">{selected.subtitle}</div>
                  </div>
                  <button
                    type="button"
                    class="os-search-hero-action"
                    onClick={() => launchEntry(selected)}
                  >
                    <i class="hgi-stroke hgi-arrow-up-right-01" />
                    <span>Open</span>
                  </button>
                  {moreExpanded && selected.kind === 'app' && (
                    <button
                      type="button"
                      class="os-search-hero-action"
                      onClick={() => {
                        windowStore.setPartial({ searchOpen: false });
                        windowStore.showProperties(`C:\\RiffOS\\System\\${selected.id}.exe`);
                      }}
                    >
                      <i class="hgi-stroke hgi-information-circle" />
                      <span>App properties</span>
                    </button>
                  )}
                </div>
                <div class="os-search-chevron-divider">
                  <button
                    type="button"
                    class="os-search-chevron-btn"
                    title={moreExpanded ? 'Show less' : 'Show more'}
                    onClick={() => setMoreExpanded((v) => !v)}
                  >
                    <i class={moreExpanded ? 'hgi-stroke hgi-arrow-up-01' : 'hgi-stroke hgi-arrow-down-01'} />
                  </button>
                </div>

                {docEntries.length > 0 && (
                  <div class="os-search-recent">
                    <div class="os-search-sec-title" style={{ paddingLeft: '6px' }}>Recent</div>
                    {docEntries.slice(0, 4).map((doc) => (
                      <button
                        key={doc.key}
                        type="button"
                        class="os-search-recent-item"
                        onClick={() => launchEntry(doc)}
                      >
                        <i class={doc.icon} style={{ color: doc.color, fontSize: '15px' }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {doc.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

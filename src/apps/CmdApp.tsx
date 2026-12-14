import { useEffect, useRef, useState } from 'preact/hooks';
import { appRegistry, type AppProps } from '../core/appRegistry';
import { fs } from '../core/fileSystem';
import { notificationService } from '../core/notificationService';
import { processManager } from '../core/processManager';
import { registry } from '../core/registry';
import {
  COLLECTIONS_BUILTINS,
  MATH_BUILTINS,
  SmcInterpreter,
  STRING_BUILTINS,
  smcBuiltins,
} from '../core/smcBridge';
import { windowStore } from '../core/windowStore';

interface OutputLine {
  id: number;
  text: string;
  kind?: 'normal' | 'error' | 'warn' | 'info' | 'success';
}

export default function CmdApp({ winId, args }: AppProps) {
  const [cwd, setCwd] = useState<string>(() =>
    registry.get('Software.GlitterOS.Cmd.CurrentDirectory', 'C:\\Users\\User')
  );
  const [aliases, setAliases] = useState<Record<string, string>>(() =>
    registry.get('Software.GlitterOS.Cmd.Aliases', {})
  );
  const [lines, setLines] = useState<OutputLine[]>([
    { id: 1, text: 'RiffOS [Version 4.2.0.6969]' },
    { id: 2, text: '(c) RiffPointer 2026. All rights reserved. Type HELP for help.\n' },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>(() =>
    registry.get('Software.GlitterOS.Cmd.History', [])
  );
  const [histIdx, setHistIdx] = useState(-1);
  const [running, setRunning] = useState(false);

  const [caretPos, setCaretPos] = useState(0);
  const [focused, setFocused] = useState(true);
  const nextLineId = useRef(10);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const smcStateRef = useRef<unknown>(null);

  const print = (text: string, kind: OutputLine['kind'] = 'normal') => {
    setLines((prev) => [...prev.slice(-400), { id: nextLineId.current++, text, kind }]);
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [lines]);

  useEffect(() => {
    smcBuiltins.register('msgbox', async (a) => {
      await windowStore.messageBox(String(a[0] ?? 'Message'), String(a[1] ?? ''), {
        icon: typeof a[2] === 'string' ? a[2] : undefined,
      });
      return 'ok';
    });
    smcBuiltins.register('input', async (a) => {
      return await windowStore.inputDialog(
        String(a[0] ?? 'Input'),
        String(a[1] ?? ''),
        String(a[2] ?? '')
      );
    });
    smcBuiltins.register('dialog', async (a) => {
      const btn = (a[2] === 'yesno' || a[2] === 'yesnocancel' ? a[2] : 'ok') as
        | 'ok'
        | 'yesno'
        | 'yesnocancel';
      return await windowStore.messageBox(String(a[0] ?? 'Dialog'), String(a[1] ?? ''), {
        buttons: btn,
        icon: typeof a[3] === 'string' ? a[3] : undefined,
      });
    });
    smcBuiltins.register('notify', (a) => {
      const raw = String(a[0] ?? '');
      const [title, msg] = raw.includes('|') ? raw.split('|', 2) : ['RiffOS Script', raw];
      notificationService.notify({ title, message: msg });
      return true;
    });
  }, []);

  useEffect(() => {
    const filePath = (args as { filePath?: string } | undefined)?.filePath;
    if (filePath && fs.exists(filePath)) {
      void runCommand(`RUNSMC "${filePath}"`);
    }
  }, []);

  const executeSingleCommand = async (
    rawLine: string,
    currentCwd: string
  ): Promise<{ ok: boolean; output: string; nextCwd: string }> => {
    const trimmed = rawLine.trim();
    if (!trimmed) return { ok: true, output: '', nextCwd: currentCwd };

    const parts = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((p) => p.replace(/^"|"$/g, '')) ?? [];
    const firstLower = (parts[0] ?? '').toLowerCase();
    if (aliases[firstLower]) {
      return executeSingleCommand(`${aliases[firstLower]} ${parts.slice(1).join(' ')}`, currentCwd);
    }

    const cmd = (parts[0] ?? '').toUpperCase();
    const rest = parts.slice(1);

    switch (cmd) {
      case 'HELP':
        return {
          ok: true,
          nextCwd: currentCwd,
          output: [
            'Available Commands:',
            '  HELP               Show this help',
            '  CLS / CLEAR        Clear screen',
            '  CD [path]          Change directory',
            '  PWD                Print working directory',
            '  DIR / LS [path]    List directory contents',
            '  TYPE / CAT <f>     Display file contents',
            '  ECHO <text>        Print text (supports > file)',
            '  MD / MKDIR <d>     Create directory',
            '  DEL / RM <f>       Delete file',
            '  RD / RMDIR <d>     Remove directory (-rf for recursive)',
            '  REN / MV <a> <b>   Rename or move',
            '  COPY / CP <a> <b>  Copy file or folder',
            '  EDIT [file]        Open DOS Editor',
            '  RUNSMC <file>      Execute an SMC script',
            '  ALIAS [k=v]        List or set command alias',
            '  HISTORY [clear]    Show or clear command history',
            '  OPEN <app|file>    Launch app or open file',
            '  NOTIFY <t|msg>     Send system notification',
            '  VER                Show RiffOS version',
            '  EXIT               Close terminal',
          ].join('\n'),
        };
      case 'CLS':
      case 'CLEAR':
        setLines([]);
        return { ok: true, output: '', nextCwd: currentCwd };
      case 'VER':
        return { ok: true, output: 'RiffOS [Version 2.0.0]', nextCwd: currentCwd };
      case 'PWD':
        return { ok: true, output: currentCwd, nextCwd: currentCwd };
      case 'EXIT':
        windowStore.closeWindow(winId);
        return { ok: true, output: '', nextCwd: currentCwd };
      case 'HISTORY':
        if (rest[0]?.toLowerCase() === 'clear') {
          setHistory([]);
          registry.set('Software.GlitterOS.Cmd.History', []);
          return { ok: true, output: 'History cleared.', nextCwd: currentCwd };
        }
        return { ok: true, output: [...history].reverse().join('\n'), nextCwd: currentCwd };
      case 'ALIAS': {
        if (!rest[0]) {
          const out = Object.entries(aliases).map(([k, v]) => `${k}=${v}`).join('\n');
          return { ok: true, output: out || 'No aliases defined.', nextCwd: currentCwd };
        }
        const eq = rest.join(' ').indexOf('=');
        if (eq > 0) {
          const k = rest.join(' ').slice(0, eq).trim().toLowerCase();
          const v = rest.join(' ').slice(eq + 1).trim();
          const next = { ...aliases, [k]: v };
          setAliases(next);
          registry.set('Software.GlitterOS.Cmd.Aliases', next);
          return { ok: true, output: `Alias set: ${k}=${v}`, nextCwd: currentCwd };
        }
        return { ok: false, output: 'Usage: ALIAS name=command', nextCwd: currentCwd };
      }
      case 'EDIT': {
        fs.cd(currentCwd);
        const target = rest[0] ? fs.normalizePath(rest[0]) : undefined;
        processManager.launchApp('edit', target ? { filePath: target } : undefined);
        return { ok: true, output: '', nextCwd: currentCwd };
      }
      case 'CD': {
        const target = rest[0];
        if (!target) return { ok: true, output: currentCwd, nextCwd: currentCwd };
        fs.cd(currentCwd);
        const res = fs.cd(target);
        if (!res.ok || !res.path) return { ok: false, output: res.error ?? 'Invalid path', nextCwd: currentCwd };
        registry.set('Software.GlitterOS.Cmd.CurrentDirectory', res.path);
        setCwd(res.path);
        return { ok: true, output: '', nextCwd: res.path };
      }
      case 'DIR':
      case 'LS': {
        fs.cd(currentCwd);
        const target = rest[0] || currentCwd;
        const res = fs.ls(target);
        if (!res.ok || !res.items) return { ok: false, output: res.error ?? 'Error', nextCwd: currentCwd };
        let fileCount = 0;
        let dirCount = 0;
        const rows = res.items.map((i) => {
          if (i.type === 'dir') dirCount++;
          else fileCount++;
          return `${i.type === 'dir' ? '<DIR>   ' : `${String(i.size).padStart(7, ' ')} `} ${i.name}`;
        });
        return {
          ok: true,
          output: ` Directory of ${fs.normalizePath(target)}\n\n${rows.join('\n')}\n\n ${fileCount} File(s), ${dirCount} Dir(s)`,
          nextCwd: currentCwd,
        };
      }
      case 'TYPE':
      case 'CAT': {
        fs.cd(currentCwd);
        if (!rest[0]) return { ok: false, output: 'Usage: TYPE <file>', nextCwd: currentCwd };
        const res = fs.cat(rest[0]);
        return { ok: res.ok, output: res.ok ? (res.content ?? '') : (res.error ?? 'Error'), nextCwd: currentCwd };
      }
      case 'ECHO':
        return { ok: true, output: rest.join(' '), nextCwd: currentCwd };
      case 'MD':
      case 'MKDIR': {
        fs.cd(currentCwd);
        const target = rest.find((r) => !r.startsWith('-'));
        if (!target) return { ok: false, output: 'Usage: MKDIR <dir>', nextCwd: currentCwd };
        const res = fs.mkdir(target, true);
        return { ok: res.ok, output: res.ok ? '' : (res.error ?? 'Error'), nextCwd: currentCwd };
      }
      case 'DEL':
      case 'RM': {
        fs.cd(currentCwd);
        if (!rest[0]) return { ok: false, output: 'Usage: DEL <file>', nextCwd: currentCwd };
        const res = fs.rm(rest[0]);
        return { ok: res.ok, output: res.ok ? '' : (res.error ?? 'Error'), nextCwd: currentCwd };
      }
      case 'RD':
      case 'RMDIR': {
        fs.cd(currentCwd);
        const rec = rest.includes('-rf') || rest.includes('/s');
        const target = rest.find((r) => !r.startsWith('-') && !r.startsWith('/'));
        if (!target) return { ok: false, output: 'Usage: RMDIR [-rf] <dir>', nextCwd: currentCwd };
        const res = fs.rmdir(target, rec);
        return { ok: res.ok, output: res.ok ? '' : (res.error ?? 'Error'), nextCwd: currentCwd };
      }
      case 'REN':
      case 'MV': {
        fs.cd(currentCwd);
        if (rest.length < 2) return { ok: false, output: 'Usage: MV <src> <dest>', nextCwd: currentCwd };
        const res = fs.mv(rest[0], rest[1]);
        return { ok: res.ok, output: res.ok ? '' : (res.error ?? 'Error'), nextCwd: currentCwd };
      }
      case 'COPY':
      case 'CP': {
        fs.cd(currentCwd);
        if (rest.length < 2) return { ok: false, output: 'Usage: CP <src> <dest>', nextCwd: currentCwd };
        const res = fs.cp(rest[0], rest[1]);
        return { ok: res.ok, output: res.ok ? '' : (res.error ?? 'Error'), nextCwd: currentCwd };
      }
      case 'NOTIFY': {
        const msg = rest.join(' ');
        const [title, body] = msg.includes('|') ? msg.split('|', 2) : ['CMD', msg];
        notificationService.notify({ title, message: body });
        return { ok: true, output: '', nextCwd: currentCwd };
      }
      case 'OPEN': {
        if (!rest[0]) return { ok: false, output: 'Usage: OPEN <appId|file>', nextCwd: currentCwd };
        fs.cd(currentCwd);
        const launched = processManager.launchApp(rest[0]) || processManager.run(rest[0]);
        return { ok: !!launched, output: launched ? '' : `Could not open ${rest[0]}`, nextCwd: currentCwd };
      }
      case 'RUNSMC': {
        fs.cd(currentCwd);
        if (!rest[0]) return { ok: false, output: 'Usage: RUNSMC <file.smc>', nextCwd: currentCwd };
        const catRes = fs.cat(rest[0]);
        if (!catRes.ok) return { ok: false, output: catRes.error ?? 'File not found', nextCwd: currentCwd };
        await runSmc(catRes.content ?? '', rest[0], currentCwd);
        return { ok: true, output: '', nextCwd: currentCwd };
      }
      default: {
        // Check installed apps by id/exe or .smc file in cwd
        const app = appRegistry.getAll().find(
          (a) => a.id.toLowerCase() === firstLower || a.exe.toLowerCase() === firstLower
        );
        if (app) {
          processManager.launchApp(app.id);
          return { ok: true, output: '', nextCwd: currentCwd };
        }
        fs.cd(currentCwd);
        if (firstLower.endsWith('.smc') && fs.exists(parts[0])) {
          const catRes = fs.cat(parts[0]);
          if (catRes.ok) {
            await runSmc(catRes.content ?? '', parts[0], currentCwd);
            return { ok: true, output: '', nextCwd: currentCwd };
          }
        }
        await runSmc(trimmed, 'interactive.smc', currentCwd);
        return { ok: true, output: '', nextCwd: currentCwd };
      }
    }
  };

  const runSmc = async (content: string, filename: string, currentCwd: string) => {
    let activeCwd = currentCwd;
    await SmcInterpreter.runScript(
      content,
      {
        filename,
        cwd: currentCwd,
        fs,
        builtins: {
          ...MATH_BUILTINS,
          ...STRING_BUILTINS,
          ...COLLECTIONS_BUILTINS,
          ...smcBuiltins.getAll(),
        },
        executeCommand: async (line: string) => {
          const res = await executeSingleCommand(line, activeCwd);
          activeCwd = res.nextCwd;
          if (res.output) print(res.output, res.ok ? 'normal' : 'error');
          return { ok: res.ok, output: res.output };
        },
        onError: (msg: string) => print(msg, 'error'),
        onWarning: (msg: string) => print(msg, 'warn'),
      },
      smcStateRef.current
    );
  };

  const runCommand = async (raw: string) => {
    const trimmed = raw.trim();
    print(`${cwd}> ${trimmed}`, 'info');
    if (!trimmed) return;

    const nextHist = [trimmed, ...history.filter((h) => h !== trimmed)].slice(0, 50);
    setHistory(nextHist);
    setHistIdx(-1);
    registry.set('Software.GlitterOS.Cmd.History', nextHist);

    setRunning(true);
    try {
      const segments = trimmed.split('&&').map((s) => s.trim()).filter(Boolean);
      let activeCwd = cwd;
      for (const seg of segments) {
        const redirIdx = seg.indexOf(' > ');
        if (redirIdx > 0) {
          const cmdPart = seg.slice(0, redirIdx);
          const filePart = seg.slice(redirIdx + 3).trim().replace(/^"|"$/g, '');
          const res = await executeSingleCommand(cmdPart, activeCwd);
          activeCwd = res.nextCwd;
          if (res.output) {
            fs.cd(activeCwd);
            fs.write(filePart, res.output);
          }
          if (!res.ok) break;
        } else {
          const res = await executeSingleCommand(seg, activeCwd);
          activeCwd = res.nextCwd;
          if (res.output) print(res.output, res.ok ? 'normal' : 'error');
          if (!res.ok) break;
        }
      }
    } catch (err) {
      print(String(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleTabComplete = () => {
    const tokens = input.split(' ');
    const last = tokens[tokens.length - 1] ?? '';
    const listing = fs.ls(cwd);
    if (!listing.ok || !listing.items) return;
    const match = listing.items.find((i) => i.name.toLowerCase().startsWith(last.toLowerCase()));
    if (match) {
      tokens[tokens.length - 1] = match.name.includes(' ') ? `"${match.name}"` : match.name;
      setInput(tokens.join(' '));
    }
  };

  return (
    <div class="cmd-root" onClick={() => inputRef.current?.focus()}>
      {lines.map((l) => (
        <div key={l.id} class={`cmd-line ${l.kind ?? ''}`}>
          {l.id === 2 && l.text.includes('Type HELP for help.') ? (
            <>
              (c) RiffPointer 2026. All rights reserved. Type <span style={{ color: '#e8c84a' }}>HELP</span> for help.{'\n'}
            </>
          ) : (
            l.text
          )}
        </div>
      ))}

      {!running && (
        <div class="cmd-input-row" style={{ position: 'relative' }}>
          <span class="cmd-prompt">{cwd}&gt; </span>
          <span style={{ whiteSpace: 'pre', color: '#f8fafc' }}>
            {input.slice(0, caretPos)}
            {focused && <span class="cmd-block-cursor" />}
            {input.slice(caretPos)}
          </span>
          <input
            ref={inputRef}
            type="text"
            aria-label="Command input"
            autofocus
            value={input}
            style={{
              position: 'absolute',
              inset: 0,
              opacity: 0,
              width: '100%',
              cursor: 'text',
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onSelect={(e) => setCaretPos((e.target as HTMLInputElement).selectionStart ?? input.length)}
            onInput={(e) => {
              const el = e.target as HTMLInputElement;
              setInput(el.value);
              setCaretPos(el.selectionStart ?? el.value.length);
            }}
            onKeyUp={(e) => setCaretPos((e.target as HTMLInputElement).selectionStart ?? input.length)}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault();
                handleTabComplete();
              } else if (e.key === 'Enter') {
                const val = input;
                setInput('');
                setCaretPos(0);
                void runCommand(val);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const next = Math.min(history.length - 1, histIdx + 1);
                if (history[next] !== undefined) {
                  setHistIdx(next);
                  setInput(history[next]);
                  setCaretPos(history[next].length);
                }
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                const next = histIdx - 1;
                if (next < 0) {
                  setHistIdx(-1);
                  setInput('');
                  setCaretPos(0);
                } else if (history[next] !== undefined) {
                  setHistIdx(next);
                  setInput(history[next]);
                  setCaretPos(history[next].length);
                }
              }
            }}
          />
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}

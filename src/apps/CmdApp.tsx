import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppProps } from '../core/appRegistry';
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
  const [lines, setLines] = useState<OutputLine[]>([
    { id: 1, text: 'RiffOS Command Prompt [Version 2.0.0]', kind: 'info' },
    { id: 2, text: 'Type HELP for commands or RUNSMC <script.smc> to run SMC scripts.\n' },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>(() =>
    registry.get('Software.GlitterOS.Cmd.History', [])
  );
  const [histIdx, setHistIdx] = useState(-1);
  const [running, setRunning] = useState(false);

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

  const executeSingleCommand = async (rawLine: string, currentCwd: string): Promise<{ ok: boolean; output: string; nextCwd: string }> => {
    const trimmed = rawLine.trim();
    if (!trimmed) return { ok: true, output: '', nextCwd: currentCwd };

    const parts = trimmed.match(/(?:[^\s"]+|"[^"]*")+/g)?.map((p) => p.replace(/^"|"$/g, '')) ?? [];
    const cmd = (parts[0] ?? '').toUpperCase();
    const rest = parts.slice(1);

    switch (cmd) {
      case 'HELP':
        return {
          ok: true,
          nextCwd: currentCwd,
          output: [
            'Available Commands:',
            '  HELP             Show this help',
            '  CLS / CLEAR      Clear screen',
            '  CD [path]        Change directory',
            '  PWD              Print working directory',
            '  DIR / LS [path]  List directory contents',
            '  TYPE / CAT <f>   Display file contents',
            '  ECHO <text>      Print text (supports > file)',
            '  MD / MKDIR <d>   Create directory',
            '  DEL / RM <f>     Delete file',
            '  RD / RMDIR <d>   Remove directory (-rf for recursive)',
            '  REN / MV <a> <b> Rename or move',
            '  COPY / CP <a><b> Copy file or folder',
            '  RUNSMC <file>    Execute an SMC script',
            '  OPEN <app|file>  Launch app or open file',
            '  NOTIFY <t|msg>   Send system notification',
            '  VER              Show RiffOS version',
            '  EXIT             Close terminal',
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
        const rows = res.items.map(
          (i) =>
            `${i.type === 'dir' ? '<DIR>   ' : `${String(i.size).padStart(7, ' ')} `} ${i.name}`
        );
        return { ok: true, output: ` Directory of ${fs.normalizePath(target)}\n\n${rows.join('\n')}`, nextCwd: currentCwd };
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
        if (!rest[0]) return { ok: false, output: 'Usage: MKDIR <dir>', nextCwd: currentCwd };
        const res = fs.mkdir(rest[0], true);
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
        // Fallback: try executing via SMC interpreter (handles let, @proc, etc.)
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
      const redirIdx = trimmed.indexOf(' > ');
      if (redirIdx > 0) {
        const cmdPart = trimmed.slice(0, redirIdx);
        const filePart = trimmed.slice(redirIdx + 3).trim().replace(/^"|"$/g, '');
        const res = await executeSingleCommand(cmdPart, cwd);
        if (res.output) {
          fs.cd(res.nextCwd);
          fs.write(filePart, res.output);
        }
      } else {
        const res = await executeSingleCommand(trimmed, cwd);
        if (res.output) print(res.output, res.ok ? 'normal' : 'error');
      }
    } catch (err) {
      print(String(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div class="cmd-root" onClick={() => inputRef.current?.focus()}>
      {lines.map((l) => (
        <div key={l.id} class={`cmd-line ${l.kind ?? ''}`}>
          {l.text}
        </div>
      ))}

      {!running && (
        <div class="cmd-input-row">
          <span class="cmd-prompt">{cwd}&gt;</span>
          <input
            ref={inputRef}
            type="text"
            class="cmd-input"
            autofocus
            value={input}
            onInput={(e) => setInput((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                const val = input;
                setInput('');
                void runCommand(val);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const next = Math.min(history.length - 1, histIdx + 1);
                if (history[next] !== undefined) {
                  setHistIdx(next);
                  setInput(history[next]);
                }
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                const next = histIdx - 1;
                if (next < 0) {
                  setHistIdx(-1);
                  setInput('');
                } else if (history[next] !== undefined) {
                  setHistIdx(next);
                  setInput(history[next]);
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

import { registry } from '../../../core/registry';
import { fs } from '../../../core/fileSystem';
import { notificationService as NotificationService } from '../../../core/notificationService';
import { smcBuiltins as SmcBuiltins, SmcInterpreter } from '../../../core/smcBridge';
import { SystemExec } from '../../../core/appServices';
import { Widgets } from '../../ui/components/widgets.js';
import './styles.css';

// ── glitterOS Command Prompt — Windows CMD style ──────────────────────────────

/** @param {unknown} autoRun */
export function launchCommandPrompt(wm, autoRun = null, isBoot = false) {
    // Container
    const container = document.createElement('div');
    container.className = 'gos-cmd';

    // ── Window Creation ──
    const winOptions = {
        icon: 'hgi-stroke hgi-command-line',
        width: 700,
        height: 450
    };

    if (isBoot) {
        const margin = 40;
        winOptions.x = window.innerWidth - winOptions.width - margin;
        winOptions.y = 60;
    }

    const winObj = wm.createWindow('    Command Prompt', container, {
        ...winOptions,
        appId: 'cmd',
        args: autoRun
    });
    const winId = winObj.id;

    // Hidden real input that captures keystrokes
    const hiddenInput = document.createElement('input');
    hiddenInput.className = 'gos-cmd-hidden-input';
    hiddenInput.type = 'text';
    hiddenInput.autocomplete = 'off';
    hiddenInput.spellcheck = false;
    container.appendChild(hiddenInput);

    // The single scrollable terminal surface (output + inline input all here)
    const terminal = document.createElement('div');
    terminal.className = 'gos-cmd-terminal';
    terminal.tabIndex = 0; // make focusable
    container.appendChild(terminal);

    // ── State ─────────────────────────────────────────────────────────────────
    const cmdHistory = registry.get('Software.GlitterOS.Cmd.History', []);
    let histIdx = -1;
    let _activeLine = null; // the live editable prompt line at the bottom
    const cwdRegistryKey = 'Software.GlitterOS.Cmd.CurrentDirectory';

    function persistCwd() {
        registry.set(cwdRegistryKey, fs.pwd());
    }

    // Restore last CMD working directory when possible
    const savedCwd = registry.get(cwdRegistryKey, null);
    if (savedCwd && fs.exists(savedCwd)) {
        fs.cd(savedCwd);
    } else {
        persistCwd();
    }

    // ── Built-in Procedures registration ─────────────────────────────────────
    if (typeof SmcBuiltins !== 'undefined') {
        SmcBuiltins.register('msgbox', async (args, ctx = {}) => {
            const title = args[0] || 'Message';
            const message = args[1] || '';
            const icon = args[2] || 'hgi-stroke hgi-information-circle';
            return new Promise((resolve) => {
                wm.messageBox(title, message, {
                    icon,
                    modal: true,
                    parentWinId: ctx.parentWinId,
                    onOk: () => resolve(null)
                });
            });
        }, {
            args: [
                { name: 'title', required: true, type: 'string' },
                { name: 'message', required: true, type: 'string' },
                { name: 'icon', required: false, type: 'string' }
            ]
        });

        SmcBuiltins.register('input', async (args, ctx = {}) => {
            const title = args[0] || 'Input';
            const prompt = args[1] || 'Enter value:';
            const defaultValue = args[2] || '';
            return new Promise((resolve) => {
                const container = document.createElement('div');
                container.style.padding = '15px';
                container.style.display = 'flex';
                container.style.flexDirection = 'column';
                container.style.gap = '10px';
                
                const promptText = document.createElement('div');
                promptText.textContent = prompt;
                container.appendChild(promptText);

                const inputWidget = Widgets.createInput(null, defaultValue);
                container.appendChild(inputWidget);
                const inputEl = inputWidget.querySelector('input');

                const btnContainer = document.createElement('div');
                btnContainer.style.display = 'flex';
                btnContainer.style.justifyContent = 'flex-end';
                btnContainer.style.gap = '10px';
                btnContainer.style.marginTop = '5px';

                const okBtn = Widgets.createButton('OK', () => {
                    const val = inputEl.value;
                    wm.closeWindow(win.id);
                    resolve(val);
                });
                const cancelBtn = Widgets.createButton('Cancel', () => {
                    wm.closeWindow(win.id);
                    resolve(null);
                });

                btnContainer.appendChild(okBtn);
                btnContainer.appendChild(cancelBtn);
                container.appendChild(btnContainer);

                const win = wm.createWindow(title, container, {
                    width: 350,
                    height: 180,
                    noResize: true,
                    modal: true,
                    icon: 'hgi-stroke hgi-pencil-edit-01',
                    parentWinId: ctx.parentWinId
                });

                inputEl.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') okBtn.click();
                    if (e.key === 'Escape') cancelBtn.click();
                });

                setTimeout(() => inputEl.focus(), 100);
            });
        }, {
            args: [
                { name: 'title', required: true, type: 'string' },
                { name: 'prompt', required: true, type: 'string' },
                { name: 'default', required: false, type: 'string' }
            ]
        });

        SmcBuiltins.register('dialog', async (args, ctx = {}) => {
            const title = args[0] || 'Dialog';
            const message = args[1] || '';
            const type = args[2] || 'ok';
            const icon = args[3] || 'hgi-stroke hgi-help-circle';
            return new Promise((resolve) => {
                wm.messageBox(title, message, {
                    icon,
                    modal: true,
                    buttons: type,
                    parentWinId: ctx.parentWinId,
                    onOk: () => resolve('ok'),
                    onYes: () => resolve('yes'),
                    onNo: () => resolve('no'),
                    onCancel: () => resolve('cancel')
                });
            });
        }, {
            args: [
                { name: 'title', required: true, type: 'string' },
                { name: 'message', required: true, type: 'string' },
                { name: 'type', required: false, type: 'string' },
                { name: 'icon', required: false, type: 'string' }
            ]
        });

        SmcBuiltins.register('notify', async (args, ctx = {}) => {
            if (typeof NotificationService === 'undefined') return { ok: false, error: 'NotificationService unavailable' };
            
            let raw = args[0] || '';
            // If called as a command with raw text instead of tokens
            if (!raw && ctx.line) {
                const tokens = robustTokenize(ctx.line);
                if (tokens.length > 1) {
                    const firstToken = tokens[0];
                    const idx = ctx.line.indexOf(firstToken);
                    if (idx >= 0) {
                        raw = ctx.line.slice(idx + firstToken.length).trim().replace(/^["']|["']$/g, '');
                    }
                }
            }

            let title = 'Notification';
            let message = raw;
            if (raw.includes('|')) {
                const parts = raw.split('|');
                title = parts[0].trim();
                message = parts[1].trim();
            }
            
            NotificationService.notify({ title, message });
            return null;
        }, {
            args: [
                { name: 'message', required: true, type: 'string' }
            ]
        });
    }

    // Register metadata for other standard commands if they are used as procedures
    if (typeof SmcBuiltins !== 'undefined') {
        SmcBuiltins.setMeta('dir', { args: [{ name: 'path', type: 'string' }] });
        SmcBuiltins.setMeta('cd', { args: [{ name: 'path', type: 'string' }] });
        SmcBuiltins.setMeta('type', { args: [{ name: 'path', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('md', { args: [{ name: 'path', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('del', { args: [{ name: 'path', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('rd', { args: [{ name: 'path', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('ren', { args: [{ name: 'old', required: true, type: 'string' }, { name: 'new', required: true, type: 'string' }] });
        SmcBuiltins.setMeta('copy', { args: [{ name: 'src', required: true, type: 'string' }, { name: 'dst', required: true, type: 'string' }] });
    }

    // ── Path helpers ──────────────────────────────────────────────────────────
    function getPrompt() {
        return fs.pwd() + '> ';
    }

    // ── Output helpers ────────────────────────────────────────────────────────
    function escHtml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function highlightCmdText(raw, markCommandValidity = true, validationLine = null, cursorPos = -1) {
        if (typeof tokenizeForHighlighting === 'undefined') {
            return escHtml(raw);
        }

        const line = String(raw || '');
        const lineForValidation = validationLine == null ? line : String(validationLine);
        const validCommand = markCommandValidity ? validateSingle(lineForValidation) : false;
        
        let cmdStart = -1;
        let cmdEnd = -1;
        if (markCommandValidity) {
            let inQuotes = false;
            let quoteChar = '';
            for (let k = 0; k < line.length; k++) {
                const ch = line[k];
                if (cmdStart === -1 && /\s/.test(ch)) continue;
                if (cmdStart === -1) cmdStart = k;
                if ((ch === '"' || ch === "'") && (k === 0 || line[k - 1] !== '\\')) {
                    if (!inQuotes) { inQuotes = true; quoteChar = ch; }
                    else if (quoteChar === ch) { inQuotes = false; }
                }
                if (!inQuotes && /\s/.test(ch)) {
                    cmdEnd = k;
                    break;
                }
            }
            if (cmdStart !== -1 && cmdEnd === -1) cmdEnd = line.length;
        }

        const cmdClass = validCommand ? 'gos-cmd-syn-cmd-valid' : 'gos-cmd-syn-cmd-invalid';
        
        const tokens = tokenizeForHighlighting(line);
        let currentPos = 0;

        let html = tokens.map(token => {
            const val = token.value;
            const start = currentPos;
            const end = currentPos + val.length;
            currentPos = end;

            const wrap = (content, cls) => {
                if (!content && content !== "") return '';
                let out = `<span class="${cls || ''}">${escHtml(content)}</span>`;
                if (markCommandValidity && cmdStart !== -1 && start >= cmdStart && end <= cmdEnd) {
                    out = `<span class="${cmdClass}">${out}</span>`;
                }
                return out;
            };

            const clsMap = {
                'comment': 'gos-cmd-syn-com',
                'string': 'gos-cmd-syn-str',
                'keyword': 'gos-cmd-syn-kw',
                'operator': 'gos-cmd-syn-op',
                'number': 'gos-cmd-syn-num',
                'variable': 'gos-cmd-syn-varref',
                'procedure': 'gos-cmd-syn-proc'
            };
            const cls = clsMap[token.type] || '';

            if (cursorPos >= start && cursorPos < end) {
                const rel = cursorPos - start;
                return wrap(val.slice(0, rel), cls) + 
                       `<span class="gos-cmd-cursor">${escHtml(val[rel])}</span>` + 
                       wrap(val.slice(rel + 1), cls);
            }

            return wrap(val, cls);
        }).join('');

        if (cursorPos === line.length && cursorPos !== -1) {
            html += `<span class="gos-cmd-cursor">&nbsp;</span>`;
        }

        return html || (cursorPos !== -1 ? `<span class="gos-cmd-cursor">&nbsp;</span>` : "");
    }

    let _scriptMode = { active: false, silent: false, noEcho: false };
    
    // Persistent SMC Execution State
    let _smcState = {
        globalScope: {},
        rootScope: { variables: {}, parent: null },
        importStack: [],
        callStack: [],
        ignoreNextCommand: false,
        cwd: fs.pwd(),
        builtins: null, // Will be initialized on first run
        procedures: new Map()
    };

    function setInterpreterMode(flags = {}) {
        _scriptMode.active = !!flags.active;
        _scriptMode.silent = !!flags.silent;
        _scriptMode.noEcho = !!flags.noEcho;
    }

    function appendLine(text, cls = '') {
        if (_scriptMode.silent) return;
        if (_execContext && _execContext.capture) {
            _execContext.lines.push(String(text));
            return;
        }
        // Inject before the active input line
        const div = document.createElement('div');
        div.className = 'gos-cmd-line' + (cls ? ' ' + cls : '');
        div.textContent = text;
        if (_activeLine) terminal.insertBefore(div, _activeLine);
        else terminal.appendChild(div);
        terminal.scrollTop = terminal.scrollHeight;
    }

    function appendHTML(html, cls = '') {
        if (_scriptMode.silent) return;
        if (_execContext && _execContext.capture) {
            const probe = document.createElement('div');
            probe.innerHTML = html;
            _execContext.lines.push(probe.textContent || probe.innerText || '');
            return;
        }
        const div = document.createElement('div');
        div.className = 'gos-cmd-line' + (cls ? ' ' + cls : '');
        div.innerHTML = html;
        if (_activeLine) terminal.insertBefore(div, _activeLine);
        else terminal.appendChild(div);
        terminal.scrollTop = terminal.scrollHeight;
    }

    function normalizeLineEnding(s) {
        return String(s).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    }

    let _execContext = null;

    function appendCmdError(problem, fix) {
        appendLine(problem, 'gos-cmd-err');
        appendLine(`Fix: ${fix}`, 'gos-cmd-err');
    }

    function commandError(problem, fix) {
        if (!_scriptMode.active) {
            appendCmdError(problem, fix);
        }
        return { ok: false, error: problem, fix: fix };
    }

    function getStdinText() {
        if (!_execContext || typeof _execContext.stdin !== 'string') return '';
        return _execContext.stdin;
    }

    function isQuotedText(raw) {
        if (!raw) return false;
        const t = raw.trim();
        if (t.length < 2) return false;
        const q = t[0];
        if (q !== '"' && q !== "'") return false;
        return t[t.length - 1] === q;
    }

    const ALIASES = new Map();

    function parseOptionArgs(tokens) {
        const flags = new Set();
        const rest = [];
        tokens.forEach(token => {
            if (typeof token !== 'string') return;
            const match = token.match(/^-([A-Za-z]+)$/);
            if (match) {
                for (const ch of match[1]) {
                    flags.add(`-${ch.toLowerCase()}`);
                }
            } else {
                rest.push(token);
            }
        });
        return { flags, args: rest };
    }

    function createDirsRecursively(targetPath) {
        const normalized = String(targetPath || '').trim().replace(/\//g, '\\');
        if (!normalized) return { error: 'The system cannot find the path specified.' };
        const parts = normalized.split('\\');
        let current = '';
        for (const part of parts) {
            if (!part) continue;
            current = current ? (current.endsWith('\\') ? `${current}${part}` : `${current}\\${part}`) : part;
            if (fs.exists(current)) continue;
            const res = fs.mkdir(current);
            if (res.error) return res;
        }
        return { ok: true };
    }

    // ── Active inline prompt line ─────────────────────────────────────────────
    function createActiveLine() {
        _activeLine = document.createElement('div');
        _activeLine.className = 'gos-cmd-line gos-cmd-active-line';
        terminal.appendChild(_activeLine);
        refreshActiveLine();
    }

    function refreshActiveLine() {
        if (!_activeLine) return;
        const val = hiddenInput.value;
        const cur = hiddenInput.selectionStart ?? val.length;
        
        const highlighted = highlightCmdText(val, true, val, cur);
        
        _activeLine.innerHTML =
            `<span class="gos-cmd-prompt">${escHtml(getPrompt())}</span>` +
            `<span class="gos-cmd-typed gos-cmd-syn">${highlighted}</span>`;
            
        terminal.scrollTop = terminal.scrollHeight;
    }

    function commitActiveLine(rawCmd) {
        // Turn active line into a static "echo" line, then make new active line
        if (_activeLine) {
            _activeLine.innerHTML =
                `<span class="gos-cmd-prompt">${escHtml(getPrompt())}</span>` +
                `<span class="gos-cmd-typed gos-cmd-syn">${highlightCmdText(rawCmd, true)}</span>`;
            _activeLine.classList.remove('gos-cmd-active-line');
            _activeLine = null;
        }
    }

    // ── Command definitions (Windows CMD style) ───────────────────────────────
    const CMDS = {
        help() {
            appendHTML(
                '<span style="color:#e8c84a;font-weight:bold">HELP</span><br>' +
                'For more information on a specific command, type HELP command-name<br><br>' +
                '<span style="color:#e8c84a">CLS</span>       Clears the screen.<br>' +
                '<span style="color:#e8c84a">CD</span>        Displays or changes the current directory.<br>' +
                '<span style="color:#e8c84a">DIR</span>       Displays a list of files and subdirectories in a directory.<br>' +
                '<span style="color:#e8c84a">TYPE</span>      Displays the contents of a text file.<br>' +
                '<span style="color:#e8c84a">ECHO</span>      Displays messages.<br>' +
                '<span style="color:#e8c84a">MD / MKDIR</span>  Creates a directory (-p creates parents).<br>' +
                '<span style="color:#e8c84a">DEL / RM</span>  Deletes one or more files.<br>' +
                '<span style="color:#e8c84a">RD / RMDIR</span> Removes a directory (-rf removes recursively).<br>' +
                '<span style="color:#e8c84a">REN</span>       Renames a file.<br>' +
                '<span style="color:#e8c84a">COPY</span>      Copies one file to another location.<br>' +
                '<span style="color:#e8c84a">EDIT</span>      Starts the glitterOS Editor.<br>' +
                '<span style="color:#e8c84a">RUNSMC</span>    Executes a .smc script file.<br>' +
                '<span style="color:#e8c84a">MSGBOX</span>    Displays a message box: MSGBOX "Title" "Message" "Icon".<br>' +
                '<span style="color:#e8c84a">INPUT</span>     Prompts for input: INPUT "Title" "Prompt" "Default".<br>' +
                '<span style="color:#e8c84a">DIALOG</span>    Advanced dialog: DIALOG "Title" "Msg" "Type" "Icon".<br>' +
                '<span style="color:#e8c84a">NOTIFY</span>    Sends a test notification to Action Centre.<br>' +
                '<span style="color:#e8c84a">ALIAS</span>    Lists or defines custom command shortcuts.<br>' +
                '<span style="color:#e8c84a">VER</span>       Displays the Windows version.<br>' +
                '<span style="color:#e8c84a">EXIT</span>      Quits the CMD program.'
            );
            appendLine('');
        },
        cls() {
            // Remove all lines except the active one
            Array.from(terminal.children).forEach(c => {
                if (c !== _activeLine) c.remove();
            });
        },
        msgbox(args) { return SmcBuiltins.getAll().msgbox(args); },
        input(args) { return SmcBuiltins.getAll().input(args); },
        dialog(args) { return SmcBuiltins.getAll().dialog(args); },
        notify(args, ctx = {}) { return SmcBuiltins.getAll().notify(args, ctx); },
        ver() {
            appendLine('glitterOS [Version 4.2.0.6969]');
            appendHTML('(c) theonlyasdk 2026. All rights reserved. Type <span style="color:#e8c84a">HELP</span> for help.');
            appendLine('glitterOS Command Prompt v1.0');
        },
        alias(args, ctx = {}) {
            const rawArgText = String(ctx.rawArgText || '').trim();
            if (!rawArgText) {
                const entries = listAliasEntries();
                if (!entries.length) {
                    appendLine('No aliases defined.');
                    return;
                }
                entries.forEach(entry => appendLine(`${entry.name}=${entry.definition}`));
                return;
            }

            const eqIndex = rawArgText.indexOf('=');
            if (eqIndex === -1) {
                const entry = resolveAlias(rawArgText);
                if (!entry) {
                return commandError(`Alias '${rawArgText}' not found.`, 'Create it with: ALIAS name=command');
                }
                appendLine(`${entry.name}=${entry.definition}`);
                return;
            }

            const aliasName = rawArgText.slice(0, eqIndex).trim();
            const aliasValue = rawArgText.slice(eqIndex + 1).trim();
            if (!aliasName) {
                return commandError('Alias name cannot be empty.', 'Use: ALIAS name=command');
            }
            if (!aliasValue) {
                return commandError('Alias target cannot be empty.', 'Provide a destination command after "=".');
            }
            registerAlias(aliasName, aliasValue);
            appendLine(`${aliasName} -> ${aliasValue}`);
        },
        cd(args) {
            if (!args[0] || args[0] === '/d') {
                appendLine(fs.pwd());
                return;
            }
            const target = args[args[0] === '/d' ? 1 : 0] || '~';
            const res = fs.cd(target);
            if (res.error) return commandError('The system cannot find the path specified.', 'Use DIR to check valid folders, then run CD <path>.');
            else {
                persistCwd();
                refreshActiveLine(); // Update prompt immediately after changing dir
            }
        },
        pwd() {
            CMDS.cd([]);
        },
        dir(args) {
            const path = args[0] ? args[0] : '.';
            const res = fs.ls(path);
            if (res.error) {
                return commandError('File or directory not found.', 'Run DIR on the current folder or provide an existing path.');
            }
            const winPath = path === '.' ? fs.pwd() : path;
            const now = new Date();
            const dateStr = now.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });
            const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
            appendLine(` Directory of ${winPath}\n`);
            if (res.entries.length === 0) {
                appendLine(' No items in this directory');
            } else {
                let dirs = 0, files = 0, totalBytes = 0;
                res.entries.forEach(e => {
                    const tag = e.type === 'dir' ? '<DIR>' : '';
                    const sizeStr = e.type === 'dir' ? '' : e.size.toLocaleString();
                    const tagPad = escHtml(tag.padEnd(5));
                    const sizePad = escHtml(sizeStr.padStart(10));
                    const col = e.type === 'dir' ? '#7ec8ff' : '#cccccc';

                    // Non-breaking spaces help maintain column alignment in the HTML output
                    const formattedLine = `${escHtml(dateStr)}  ${escHtml(timeStr)}  <span style="color:${col}">${tagPad.replace(/ /g, '&nbsp;')}</span> ${sizePad.replace(/ /g, '&nbsp;')} ${escHtml(e.name)}`;
                    appendHTML(formattedLine);
                    if (e.type === 'dir') {
                        dirs++;
                    } else {
                        files++;
                        totalBytes += (e.size || 0);
                    }
                });
                appendLine(`\n       ${files} File(s) ${totalBytes.toLocaleString().padStart(14)} bytes\n       ${dirs} Dir(s)`);
            }
        },
        type(args) {
            if (!args[0]) {
                const stdin = getStdinText();
                if (!stdin) {
                    return commandError('TYPE requires a file path or piped input.', 'Use TYPE <file> or pipe text into TYPE.');
                }
                normalizeLineEnding(stdin).split('\n').forEach(l => appendLine(l));
                return;
            }
            const res = fs.cat(args[0]);
            if (res.error) {
                return commandError('The system cannot find the file specified.', 'Check the file name/path and run TYPE <file>.');
            }
            res.content.split('\n').forEach(l => appendLine(l));
        },
        echo(args, ctx = {}) {
            const rawInput = (ctx.rawArgText || '').trim();
            if (!rawInput && args.length === 0) {
                const stdin = getStdinText();
                appendLine(stdin);
                return;
            }
            const stringify = (typeof SmcUtils !== 'undefined' && SmcUtils.stringify) ? SmcUtils.stringify : (v => String(v));
            appendLine(args.map(a => stringify(a)).join(' '));
        },
        md(args) {
            const { flags, args: targets } = parseOptionArgs(args);
            if (!targets.length) {
                if (getStdinText()) {
                    return commandError('MKDIR cannot use piped text as a directory name.', 'Provide a folder path explicitly: MKDIR <folder>.');
                }
                return commandError('MKDIR requires a directory name.', 'Use MKDIR <folder>.');
            }
            const allowParents = flags.has('-p');
            for (const target of targets) {
                if (!target) continue;
                if (allowParents) {
                    const res = createDirsRecursively(target);
                    if (res.error) {
                        return commandError(res.error, 'Choose a different name or remove the existing item first.');
                    }
                } else {
                    const res = fs.mkdir(target);
                    if (res.error) {
                        const fix = res.error.includes('cannot find the path specified')
                            ? 'Use MKDIR -p to create intermediate folders.'
                            : 'Choose a different name or remove the existing item first.';
                        return commandError(res.error, fix);
                    }
                }
            }
            return { ok: true };
        },
        mkdir(args) { return CMDS.md(args); },
        ls(args) { CMDS.dir(args); },
        del(args) {
            if (!args[0]) {
                return commandError('DEL requires a file path.', 'Use DEL <file>.');
            }
            const res = fs.rm(args[0]);
            if (res.error) {
                return commandError('Could not find ' + args[0], 'Check the file path with DIR, then run DEL again.');
            }
        },
        rm(args) { CMDS.del(args); },
        rd(args) {
            const { flags, args: targets } = parseOptionArgs(args);
            if (!targets.length) {
                return commandError('RMDIR requires a directory path.', 'Use RMDIR <folder>.');
            }
            const recursive = flags.has('-r');
            const force = flags.has('-f');
            for (const target of targets) {
                if (!target) continue;
                const res = fs.rmdir(target, recursive);
                if (res.error) {
                    const msg = res.error.toLowerCase();
                    const isNotEmpty = msg.includes('not empty');
                    const isMissing = msg.includes('cannot find');
                    if (force && isMissing) continue;
                    if (!recursive && isNotEmpty) {
                        return commandError('The directory is not empty.', 'Delete files inside first, then run RMDIR again.');
                    }
                    if (isMissing) {
                        return commandError('The system cannot find the path specified.', 'Check the directory path with DIR and retry.');
                    }
                    return commandError(res.error, 'Check the directory path with DIR and retry.');
                }
            }
            return { ok: true };
        },
        rmdir(args) { return CMDS.rd(args); },
        ren(args) {
            if (args.length < 2) {
                return commandError('REN requires source and destination names.', 'Use REN <oldname> <newname>.');
            }
            const catRes = fs.cat(args[0]);
            if (catRes.error) {
                return commandError('The system cannot find the file specified.', 'Check the source file path and retry REN.');
            }
            fs.write(args[1], catRes.content);
            fs.rm(args[0]);
        },
        mv(args) { CMDS.ren(args); },
        copy(args) {
            if (args.length < 2) {
                return commandError('COPY requires source and destination paths.', 'Use COPY <source> <destination>.');
            }
            const catRes = fs.cat(args[0]);
            if (catRes.error) {
                return commandError('The system cannot find the file specified.', 'Check the source file path and retry COPY.');
            }
            fs.write(args[1], catRes.content);
            appendLine('        1 file(s) copied.');
        },
        cp(args) { CMDS.copy(args); },
        cat(args) { CMDS.type(args); },
        async edit(args) {
            const { launchEdit } = await import('../edit/index.js');
            launchEdit(wm, args[0], container, () => {
                setTimeout(() => hiddenInput.focus(), 50);
                refreshActiveLine();
            });
        },
        runsmc(args) {
            const p = args[0];
            if (!p) {
                return commandError('RUNSMC requires a script path.', 'Usage: RUNSMC <script.smc>');
            }
            const res = fs.cat(p);
            if (res.error) {
                return commandError('The system cannot find the file specified.', 'Check the script path and extension, then run RUNSMC <script.smc>.');
            }
            return executeScriptContent(res.content, p);
        },
        exit() {
            if (_scriptMode.active) {
                return { ok: false, haltScript: true };
            }
            const winObj = wm.windows.find(w => w.element === container.closest('.gos-window'));
            if (winObj) wm.closeWindow(winObj.id);
            return { ok: true };
        },
        history(args) {
            if (args[0] === 'clear') {
                cmdHistory.length = 0;
                registry.set('Software.GlitterOS.Cmd.History', []);
                appendLine('Command history cleared.');
            } else {
                if (cmdHistory.length === 0) {
                    appendLine('History is empty.');
                } else {
                    [...cmdHistory].reverse().forEach((line, i) => {
                        appendLine(`  ${i + 1}  ${line}`);
                    });
                }
            }
        },
        clear(args) {
            CMDS.cls(args);
        }
    };

    function robustTokenize(line) {
        const tokens = [];
        let current = "";
        let inQuotes = false;
        let quoteChar = "";
        let depth = 0;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if ((char === '"' || char === "'") && (i === 0 || line[i - 1] !== '\\')) {
                if (inQuotes && char === quoteChar) {
                    inQuotes = false;
                } else if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = char;
                } else {
                    current += char;
                }
            } else if (!inQuotes) {
                if (char === '[' || char === '{' || char === '(') depth++;
                if (char === ']' || char === '}' || char === ')') depth--;

                if (char === ' ' && depth === 0) {
                    if (current) {
                        tokens.push(current);
                        current = "";
                    }
                } else {
                    current += char;
                }
            } else {
                current += char;
            }
        }
        if (current) tokens.push(current);
        return tokens;
    }

    function normalizeAliasName(name) {
        if (!name) return '';
        return name.trim().toLowerCase();
    }

    function registerAlias(name, definition) {
        const normalized = normalizeAliasName(name);
        const def = typeof definition === 'string' ? definition.trim() : '';
        if (!normalized || !def) return null;
        const entry = { name: name.trim(), definition: def };
        ALIASES.set(normalized, entry);
        return entry;
    }

    function resolveAlias(name) {
        return ALIASES.get(normalizeAliasName(name)) || null;
    }

    function listAliasEntries() {
        return Array.from(ALIASES.values());
    }

    function expandAliasLine(line, visited = new Set()) {
        const trimmed = String(line || '').trim();
        if (!trimmed) return '';
        const tokens = robustTokenize(trimmed);
        if (!tokens.length) return trimmed;
        const alias = resolveAlias(tokens[0]);
        if (!alias) return trimmed;
        const key = normalizeAliasName(tokens[0]);
        if (visited.has(key)) return trimmed;
        visited.add(key);
        const suffix = tokens.slice(1).join(' ');
        const nextLine = alias.definition + (suffix ? ' ' + suffix : '');
        return expandAliasLine(nextLine, visited);
    }

    function splitByOperator(line, op) {
        const parts = [];
        let current = '';
        let inQuotes = false;
        let quoteChar = '';
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if ((ch === '"' || ch === "'") && (i === 0 || line[i - 1] !== '\\')) {
                if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = ch;
                } else if (quoteChar === ch) {
                    inQuotes = false;
                }
                current += ch;
                continue;
            }
            if (!inQuotes && line.slice(i, i + op.length) === op) {
                parts.push(current.trim());
                current = '';
                i += op.length - 1;
                continue;
            }
            current += ch;
        }
        if (current.trim()) parts.push(current.trim());
        return parts;
    }

    function parseRedirection(line) {
        let inQuotes = false;
        let quoteChar = '';
        let redirIdx = -1;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if ((ch === '"' || ch === "'") && (i === 0 || line[i - 1] !== '\\')) {
                if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = ch;
                } else if (quoteChar === ch) {
                    inQuotes = false;
                }
                continue;
            }
            if (!inQuotes && ch === '>') {
                if (redirIdx !== -1) return { error: 'Only one output redirection is supported.' };
                redirIdx = i;
            }
        }
        if (redirIdx === -1) return { command: line.trim(), outputPath: null };
        const command = line.slice(0, redirIdx).trim();
        const outputPath = line.slice(redirIdx + 1).trim();
        if (!command || !outputPath) return { error: 'The syntax of the command is incorrect.' };
        return { command, outputPath };
    }

    function splitTopLevelPipes(line) {
        const parts = [];
        let current = '';
        let inQuotes = false;
        let quoteChar = '';
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if ((ch === '"' || ch === "'") && (i === 0 || line[i - 1] !== '\\')) {
                if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = ch;
                } else if (quoteChar === ch) {
                    inQuotes = false;
                }
                current += ch;
                continue;
            }
            if (!inQuotes && ch === '|') {
                if (line[i + 1] === '|') {
                    current += '||';
                    i++;
                    continue;
                }
                parts.push(current.trim());
                current = '';
                continue;
            }
            current += ch;
        }
        parts.push(current.trim());
        return parts;
    }

    function findTopLevelKeyword(line, keyword) {
        let inQuotes = false;
        let quoteChar = '';
        const lower = line.toLowerCase();
        for (let i = 0; i <= line.length - keyword.length; i++) {
            const ch = line[i];
            if ((ch === '"' || ch === "'") && (i === 0 || line[i - 1] !== '\\')) {
                if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = ch;
                } else if (quoteChar === ch) {
                    inQuotes = false;
                }
            }
            if (inQuotes) continue;
            if (lower.slice(i, i + keyword.length) === keyword) {
                const prev = i === 0 ? ' ' : line[i - 1];
                const next = i + keyword.length >= line.length ? ' ' : line[i + keyword.length];
                const boundaryPrev = /\s/.test(prev);
                const boundaryNext = /\s/.test(next);
                if (boundaryPrev && boundaryNext) return i;
            }
        }
        return -1;
    }

    async function executeSingle(raw) {
        const line = raw.trim();
        if (!line) return { ok: true };

        const expandedLine = expandAliasLine(line);
        const tokens = robustTokenize(expandedLine);
        if (tokens.length === 0) return { ok: true };
        const cmd = tokens[0].toLowerCase();
        const args = tokens.slice(1);

        // Support running scripts by name: test.smc or @test.smc
        const isSmc = cmd.endsWith('.smc') || (cmd.startsWith('@') && cmd.slice(1).endsWith('.smc'));
        if (isSmc) {
            const cleanPath = cmd.startsWith('@') ? cmd.slice(1) : cmd;
            if (!fs.exists(cleanPath)) {
                return commandError('The system cannot find the file specified.', `Make sure the script file '${cleanPath}' exists.`);
            }
            const smcRes = fs.cat(cleanPath);
            if (smcRes.error) {
                return commandError('The system cannot find the file specified.', 'Verify read access and script path, then retry.');
            }
            // Passing args could be implemented by setting special variables like $1, $2 etc.
            // For now we just execute it in the current persistent state.
            return await executeScriptContent(smcRes.content, cleanPath, { winId });
        }

            if (CMDS[cmd]) {
                const rawArgText = expandedLine.slice(tokens[0].length).trim();
                const result = await CMDS[cmd](args, { rawArgText, line: expandedLine, cmd });
            if (result && typeof result.ok === 'boolean') return result;
            return { ok: true };
        }

        const possiblePaths = [
            cmd,
            cmd + '.exe',
            'C:\\RiffOS\\System\\' + cmd,
            'C:\\RiffOS\\System\\' + cmd + '.exe'
        ];

        for (const p of possiblePaths) {
            if (fs.exists(p)) {
                const argStr = args.join(' ');
                const res = SystemExec.run(p, argStr || null);
                if (res.ok) return { ok: true };
                if (res.error === 'App not installed') return { ok: false };
            }
        }

        return commandError(
            `'${cmd}' is not recognized as an internal or external command.`,
            'Run HELP to list commands, or check the executable/script name and path.'
        );
    }

    function validateSingle(raw) {
        const line = raw.trim();
        if (!line) return true;
        const tokens = robustTokenize(line);
        if (!tokens.length) return true;
        const cmd = tokens[0].toLowerCase();
        if (CMDS[cmd]) return true;
        if (resolveAlias(cmd)) return true;

        if (tokens[0].toLowerCase().endsWith('.smc')) return tokens.length === 1 && fs.exists(tokens[0]);

        const candidates = [
            cmd,
            cmd + '.exe',
            'C:\\RiffOS\\System\\' + cmd,
            'C:\\RiffOS\\System\\' + cmd + '.exe'
        ];
        return candidates.some(p => fs.exists(p));
    }

    async function validateFlowSyntax(raw) {
        const line = raw.trim();
        if (!line) return true;

        const ifPos = findTopLevelKeyword(line, 'if');
        if (ifPos === 0) {
            const thenPos = findTopLevelKeyword(line, 'then');
            if (thenPos <= 0) return false;
            const elsePos = findTopLevelKeyword(line, 'else');
            const condExpr = line.slice(2, thenPos).trim();
            const thenExpr = elsePos > thenPos
                ? line.slice(thenPos + 4, elsePos).trim()
                : line.slice(thenPos + 4).trim();
            const elseExpr = elsePos > thenPos ? line.slice(elsePos + 4).trim() : '';
            if (!condExpr || !thenExpr) return false;
            if (!(await validateFlowSyntax(thenExpr))) return false;
            if (elseExpr && !(await validateFlowSyntax(elseExpr))) return false;
            return true;
        }

        const andParts = splitByOperator(line, '&&');
        if (andParts.length > 1) {
            for (const p of andParts) { if (!(await validateFlowSyntax(p))) return false; }
            return true;
        }
        const orParts = splitByOperator(line, '||');
        if (orParts.length > 1) {
            for (const p of orParts) { if (!(await validateFlowSyntax(p))) return false; }
            return true;
        }

        const redir = parseRedirection(line);
        if (redir.error) return false;
        const pipeParts = splitTopLevelPipes(redir.command);
        if (!pipeParts.length || pipeParts.some(p => !p)) return false;
        for (const p of pipeParts) { if (!(await validateSingle(p))) return false; }
        return true;
    }

    async function executeCondition(expr) {
        const cond = expr.trim();
        if (!cond) return false;
        const match = cond.match(/^(.+?)\s*(==|!=|<=|>=|<|>)\s*(.+)$/);
        if (!match) return (await executeSingle(cond)).ok;
        const left = match[1].trim().replace(/^["']|["']$/g, '');
        const op = match[2];
        const right = match[3].trim().replace(/^["']|["']$/g, '');
        const nLeft = Number(left);
        const nRight = Number(right);
        const isNum = !isNaN(nLeft) && !isNaN(nRight);
        if (op === '==') return left === right;
        if (op === '!=') return left !== right;
        if (op === '<') return isNum ? nLeft < nRight : left < right;
        if (op === '>') return isNum ? nLeft > nRight : left > right;
        if (op === '<=') return isNum ? nLeft <= nRight : left <= right;
        if (op === '>=') return isNum ? nLeft >= nRight : left >= right;
        return false;
    }

    async function executeCommandLine(raw) {
        const line = raw.trim();
        if (!line) return { ok: true };

        const ifPos = findTopLevelKeyword(line, 'if');
        if (ifPos === 0) {
            const thenPos = findTopLevelKeyword(line, 'then');
            if (thenPos > 0) {
                const elsePos = findTopLevelKeyword(line, 'else');
                const condExpr = line.slice(2, thenPos).trim();
                const thenExpr = elsePos > thenPos
                    ? line.slice(thenPos + 4, elsePos).trim()
                    : line.slice(thenPos + 4).trim();
                const elseExpr = elsePos > thenPos ? line.slice(elsePos + 4).trim() : '';
                if (!(await validateFlowSyntax(thenExpr)) || (elseExpr && !(await validateFlowSyntax(elseExpr)))) {
                    return commandError('Invalid THEN/ELSE command expression.', 'Use: IF <condition> THEN <command> ELSE <command>.');
                }
                const condOk = await executeCondition(condExpr);
                if (condOk) return await executeCommandLine(thenExpr);
                if (elseExpr) return await executeCommandLine(elseExpr);
                return { ok: true };
            }
            return commandError('IF statement requires THEN.', 'Use: IF <condition> THEN <command> [ELSE <command>].');
        }

        const andParts = splitByOperator(line, '&&');
        if (andParts.length > 1) {
            let last = { ok: true };
            for (const p of andParts) {
                last = await executeCommandLine(p);
                if (!last.ok) break;
            }
            return last;
        }

        const orParts = splitByOperator(line, '||');
        if (orParts.length > 1) {
            let last = { ok: false };
            for (const p of orParts) {
                last = await executeCommandLine(p);
                if (last.ok) break;
            }
            return last;
        }

        const redir = parseRedirection(line);
        if (redir.error) {
            return commandError(redir.error, 'Use one redirection target: <command> > <file>.');
        }

        const stages = splitTopLevelPipes(redir.command);
        if (!stages.length || stages.some(s => !s)) {
            return commandError('Invalid pipe syntax.', 'Use: <command1> | <command2> with a command on both sides of "|".');
        }

        if (stages.length === 1 && !redir.outputPath) {
            return await executeSingle(stages[0]);
        }

        let stdin = '';
        let last = { ok: true };
        for (const stage of stages) {
            const prevContext = _execContext;
            _execContext = { capture: true, lines: [], stdin };
            try {
                last = await executeSingle(stage);
            } finally {
                stdin = _execContext.lines.join('\n');
                _execContext = prevContext;
            }
            if (!last.ok) return last;
        }

        if (redir.outputPath) {
            fs.write(redir.outputPath, stdin);
            return last;
        }

        normalizeLineEnding(stdin).split('\n').forEach(l => appendLine(l));
        return last;
    }

    async function executeScriptContent(content, scriptPath = null, options = {}) {
        if (typeof SmcInterpreter === 'undefined' || !SmcInterpreter.runScript) {
            return commandError('SMC interpreter service is unavailable.', 'Ensure smc/dist/smc.min.js is loaded before CMD.');
        }
        const cwd = scriptPath && scriptPath.includes('\\')
            ? (scriptPath.substring(0, scriptPath.lastIndexOf('\\')) || 'C:\\')
            : fs.pwd();
        const prevMode = { ..._scriptMode };
        let scriptFlags = { active: true, silent: false, noEcho: false };

        if (!_smcState.builtins) {
            _smcState.builtins = Object.assign({}, SmcInterpreter.MATH_BUILTINS || {}, SmcInterpreter.STRING_BUILTINS || {});
            Object.keys(CMDS).forEach(name => {
                _smcState.builtins[name] = async (args, context) => {
                    let rawArgText = '';
                    if (context && context.line) {
                        const tokens = robustTokenize(context.line);
                        if (tokens.length > 0) {
                            const firstToken = tokens[0];
                            const idx = context.line.indexOf(firstToken);
                            if (idx >= 0) {
                                rawArgText = context.line.slice(idx + firstToken.length).trim();
                            }
                        }
                    }
                    if (!rawArgText && args.length > 0) {
                        rawArgText = args.join(' ');
                    }
                    const result = await CMDS[name](args, { ...context, rawArgText, cmd: name, parentWinId: options.winId });
                    return result || { ok: true };
                };
            });
        }

        // Always merge latest SmcBuiltins (they might have been registered after first run)
        const activeBuiltins = Object.assign({}, _smcState.builtins, typeof SmcBuiltins !== 'undefined' ? SmcBuiltins.getAll() : {});

        _smcState.cwd = cwd;

        try {
            const result = await SmcInterpreter.runScript(content, {
                tokenize: robustTokenize,
                evaluateCondition: executeCondition,
                executeCommand: (line, lineNum) => executeCommandLine(line),
                fs,
                builtins: activeBuiltins,
                filename: scriptPath || 'interactive',
                onFlags: (flags) => {
                    const normalized = { active: true, silent: !!flags.silent, noEcho: !!flags.noEcho };
                    scriptFlags = normalized;
                    setInterpreterMode(normalized);
                },
                onCommand: (line) => {
                    if (scriptFlags.noEcho) return;
                    commitActiveLine(line);
                    if (_activeLine === null) createActiveLine();
                },
                onResult: (res) => {
                    if (scriptFlags.silent) return;
                    if (res === null) return; // Don't show none
                    
                    // Filter out standard command results
                    if (res && typeof res === 'object' && res.ok === true && !res.__tag) return;

                    const type = SmcInterpreter.interpreter.getSmcType(res);
                    const val = SmcInterpreter.interpreter.getVal(res);
                    let valStr;
                    if (val && typeof val === 'object' && val.value !== undefined && res.__tag) {
                        valStr = typeof val.value === 'string' ? `"${val.value}"` : JSON.stringify(val.value);
                    } else {
                        valStr = typeof val === 'string' ? `"${val}"` : JSON.stringify(val);
                    }
                    appendLine(`[:${type} ${valStr}]`);
                },
                onError: (err) => {
                    if (!scriptFlags.silent) {
                        appendLine(err, 'gos-cmd-err');
                    }
                },
                onWarning: (msg) => {
                    if (!scriptFlags.silent) {
                        appendLine(msg, 'gos-cmd-warn');
                    }
                },
                recursionLimit: 32,
                cwd
            }, _smcState);
            return result;
        } finally {
            setInterpreterMode(prevMode);
        }
    }

    // ── Input dispatch ────────────────────────────────────────────────────────
    async function dispatch(raw, options = {}) {
        if (!raw.trim()) return;
        if (splitTopLevelPipes(raw).length > 1 || splitByOperator(raw, '||').length > 1 ||
            splitByOperator(raw, '&&').length > 1 || /^if\s+.*\bthen\b/i.test(raw)) {
            return executeCommandLine(raw);
        }
        await executeScriptContent(raw, null, options);
    }

    // ── Keyboard handler ──────────────────────────────────────────────────────
    hiddenInput.addEventListener('input', () => refreshActiveLine());

    let tabMatches = [];
    let tabIndex = -1;
    let tabBase = '';

    function parseCompletionInput(input) {
        let inQuotes = false;
        let quoteChar = '';
        let tokenStart = input.length;
        for (let i = input.length - 1; i >= 0; i--) {
            const ch = input[i];
            if ((ch === '"' || ch === "'") && (i === 0 || input[i - 1] !== '\\')) {
                if (inQuotes && quoteChar === ch) {
                    inQuotes = false;
                } else if (!inQuotes) {
                    inQuotes = true;
                    quoteChar = ch;
                }
            }
            if (!inQuotes && /\s/.test(ch)) {
                tokenStart = i + 1;
                break;
            }
            tokenStart = i;
        }
        const base = input.slice(0, tokenStart);
        let token = input.slice(tokenStart);
        const quote = token.startsWith('"') || token.startsWith("'") ? token[0] : '';
        if (quote) token = token.slice(1);
        return { base, token, quote };
    }

    function buildCompletions(input) {
        const parsed = parseCompletionInput(input);
        const normalized = parsed.token.replace(/\//g, '\\');
        const slashIdx = normalized.lastIndexOf('\\');
        let dirPart = '';
        let prefix = normalized;

        if (slashIdx >= 0) {
            dirPart = normalized.slice(0, slashIdx + 1);
            prefix = normalized.slice(slashIdx + 1);
        }

        const searchPath = dirPart ? dirPart : '.';
        const res = fs.ls(searchPath);
        if (res.error || !res.entries) return null;

        const matches = res.entries
            .filter(e => e.name.toLowerCase().startsWith(prefix.toLowerCase()))
            .map(e => {
                const suffix = e.type === 'dir' ? '\\' : '';
                return dirPart + e.name + suffix;
            });

        if (!matches.length) return null;
        return {
            base: parsed.base + (parsed.quote || ''),
            matches
        };
    }

    hiddenInput.addEventListener('keydown', (e) => {
        if (e.key === 'Tab') {
            e.preventDefault();
            const val = hiddenInput.value;
            if (tabMatches.length > 0) {
                // Cycle
                tabIndex = (tabIndex + 1) % tabMatches.length;
                const match = tabMatches[tabIndex];
                hiddenInput.value = tabBase + match;
                refreshActiveLine();
                return;
            }

            const completion = buildCompletions(val);
            if (completion) {
                tabMatches = completion.matches;
                tabIndex = 0;
                tabBase = completion.base;
                hiddenInput.value = tabBase + tabMatches[0];
                refreshActiveLine();
            }
        } else if (e.key === 'Enter') {
            tabMatches = []; // Reset tab state
            const raw = hiddenInput.value;
            commitActiveLine(raw);
            hiddenInput.value = '';
            
            (async () => {
                hiddenInput.disabled = true; // Prevent input while processing
                if (raw.trim()) {
                    cmdHistory.unshift(raw);
                    // Limit history to 50 items
                    if (cmdHistory.length > 50) cmdHistory.pop();
                    registry.set('Software.GlitterOS.Cmd.History', cmdHistory);
                    histIdx = -1;
                    await dispatch(raw, { winId: winObj.id });
                }
                if (_activeLine === null) createActiveLine();
                hiddenInput.disabled = false;
                hiddenInput.focus();
            })();
        } else if (e.key === 'ArrowUp') {
            tabMatches = [];
            e.preventDefault();
            if (histIdx < cmdHistory.length - 1) {
                histIdx++;
                hiddenInput.value = cmdHistory[histIdx];
                setTimeout(() => hiddenInput.setSelectionRange(hiddenInput.value.length, hiddenInput.value.length), 0);
            }
            refreshActiveLine();
        } else if (e.key === 'ArrowDown') {
            tabMatches = [];
            e.preventDefault();
            if (histIdx > 0) { histIdx--; hiddenInput.value = cmdHistory[histIdx]; }
            else { histIdx = -1; hiddenInput.value = ''; }
            setTimeout(() => hiddenInput.setSelectionRange(hiddenInput.value.length, hiddenInput.value.length), 0);
            refreshActiveLine();
        } else {
            // Reset tab state on normal key
            if (e.key !== 'Shift' && e.key !== 'Control' && e.key !== 'Alt' && e.key !== 'Meta') {
                tabMatches = [];
            }
            requestAnimationFrame(() => refreshActiveLine());
        }
    });

    let _mouseDownPos = null;
    const focusIfNoSelection = (e) => {
        if (window.getSelection().toString()) return;
        if (_mouseDownPos) {
            const dist = Math.sqrt(Math.pow(e.clientX - _mouseDownPos.x, 2) + Math.pow(e.clientY - _mouseDownPos.y, 2));
            if (dist > 5) return;
        }
        hiddenInput.focus();
    };
    terminal.addEventListener('click', focusIfNoSelection);
    container.addEventListener('click', (e) => {
        if (e.target === container) focusIfNoSelection(e);
    });

    let isBlockSelecting = false;
    let blockStart = null;
    let blockRect = null;
    let onBlockMove = null;
    let onBlockUp = null;

    function getCmdGridMetrics() {
        const cs = getComputedStyle(terminal);
        const lineHeight = parseFloat(cs.lineHeight) || 18;
        const probe = document.createElement('span');
        probe.style.font = cs.font;
        probe.style.visibility = 'hidden';
        probe.style.position = 'absolute';
        probe.style.whiteSpace = 'pre';
        probe.textContent = 'M';
        document.body.appendChild(probe);
        const charWidth = probe.getBoundingClientRect().width || 8;
        probe.remove();
        return { charWidth, lineHeight };
    }

    function snapToGrid(val, step) {
        return Math.round(val / step) * step;
    }

    terminal.addEventListener('mousedown', (e) => {
        _mouseDownPos = { x: e.clientX, y: e.clientY };
        if (e.ctrlKey && e.button === 0) {
            e.preventDefault();
            window.getSelection().removeAllRanges();
            isBlockSelecting = true;
            terminal.style.position = 'relative';
            const rect = terminal.getBoundingClientRect();
            const grid = getCmdGridMetrics();
            blockStart = {
                x: snapToGrid(e.clientX - rect.left + terminal.scrollLeft, grid.charWidth),
                y: snapToGrid(e.clientY - rect.top + terminal.scrollTop, grid.lineHeight)
            };
            if (blockRect) blockRect.remove();
            blockRect = document.createElement('div');
            blockRect.style.position = 'absolute';
            blockRect.style.backgroundColor = '#ccc';
            blockRect.style.mixBlendMode = 'difference';
            blockRect.style.pointerEvents = 'none';
            blockRect.style.zIndex = '9999';
            terminal.appendChild(blockRect);

            onBlockMove = (me) => {
                if (!isBlockSelecting) return;
                if (!me.ctrlKey) {
                    onBlockUp();
                    return;
                }
                const r = terminal.getBoundingClientRect();
                const curX = snapToGrid(me.clientX - r.left + terminal.scrollLeft, grid.charWidth);
                const curY = snapToGrid(me.clientY - r.top + terminal.scrollTop, grid.lineHeight);
                const left = Math.min(blockStart.x, curX);
                const top = Math.min(blockStart.y, curY);
                const width = Math.abs(curX - blockStart.x);
                const height = Math.abs(curY - blockStart.y);
                blockRect.style.left = left + 'px';
                blockRect.style.top = top + 'px';
                blockRect.style.width = width + 'px';
                blockRect.style.height = height + 'px';
            };

            onBlockUp = () => {
                isBlockSelecting = false;
                window.removeEventListener('mousemove', onBlockMove);
                window.removeEventListener('mouseup', onBlockUp);
                window.removeEventListener('keyup', onCtrlKeyUp);
            };

            const onCtrlKeyUp = (ke) => {
                if (ke.key === 'Control') onBlockUp();
            };

            window.addEventListener('mousemove', onBlockMove);
            window.addEventListener('mouseup', onBlockUp);
            window.addEventListener('keyup', onCtrlKeyUp);
        } else {
            if (blockRect) {
                blockRect.remove();
                blockRect = null;
            }
        }
    });

    // ── Drag & Drop ───────────────────────────────────────────────────────────
    terminal.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        terminal.classList.add('gos-cmd-dragover');
    });

    terminal.addEventListener('dragleave', () => {
        terminal.classList.remove('gos-cmd-dragover');
    });

    terminal.addEventListener('drop', (e) => {
        e.preventDefault();
        terminal.classList.remove('gos-cmd-dragover');
        const data = e.dataTransfer.getData('text/plain');
        if (data) {
            try {
                const paths = JSON.parse(data);
                if (Array.isArray(paths)) {
                    const quotedPaths = paths.map(p => `"${p}"`).join(' ');
                    const currentVal = hiddenInput.value;
                    if (currentVal && !currentVal.endsWith(' ')) {
                        hiddenInput.value += ' ' + quotedPaths;
                    } else {
                        hiddenInput.value += quotedPaths;
                    }
                    hiddenInput.focus();
                    refreshActiveLine();
                }
            } catch (err) {
                // If not JSON, just append raw text
                hiddenInput.value += data;
                hiddenInput.focus();
                refreshActiveLine();
            }
        }
    });

    hiddenInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const selTxt = window.getSelection().toString();
            if (selTxt || blockRect) {
                e.preventDefault();
                if (selTxt) {
                    navigator.clipboard.writeText(selTxt).catch(() => { });
                    window.getSelection().removeAllRanges();
                } else if (blockRect) {
                    blockRect.remove();
                    blockRect = null;
                }
                return;
            }
        }
    }, { capture: true });

    // ── Welcome banner (Windows CMD style) ───────────────────────────────────
    appendLine('glitterOS [Version 4.2.0.6969]');
    appendHTML('(c) theonlyasdk 2026. All rights reserved. Type <span style="color:#e8c84a">HELP</span> for help.');
    appendLine('');

    // Create the first active input line
    createActiveLine();

    // Watch for window focus/blur via MutationObserver on the window element
    const focusObserver = new MutationObserver((mutations) => {
        mutations.forEach((m) => {
            if (m.attributeName === 'class') {
                const isActive = winObj.element.classList.contains('active');
                if (!isActive) {
                    hiddenInput.blur();
                    refreshActiveLine();
                }
            }
        });
    });
    focusObserver.observe(winObj.element, { attributes: true });

    // Cleanup observer on window close
    const originalOnClose = winObj.onClose;
    winObj.onClose = () => {
        focusObserver.disconnect();
        if (originalOnClose) originalOnClose();
    };

    // Handle autoRun
    if (autoRun) {
        setTimeout(() => {
            const scriptRun = typeof autoRun === 'object' && autoRun && autoRun.scriptPath;
            if (scriptRun) {
                const p = autoRun.scriptPath;
                const res = fs.cat(p);
                commitActiveLine(`runsmc "${p}"`);
                if (res.error) {
                    appendCmdError('The system cannot find the file specified.', 'Check the autorun script path and try again.');
                } else {
                    executeScriptContent(res.content, p, { winId: winObj.id });
                }
            } else {
                hiddenInput.value = String(autoRun);
                refreshActiveLine();
                const raw = hiddenInput.value;
                commitActiveLine(raw);
                hiddenInput.value = '';
                dispatch(raw, { winId: winObj.id });
            }
            if (_activeLine === null) createActiveLine();
        }, 100);
    }

    setTimeout(() => hiddenInput.focus(), 100);
}

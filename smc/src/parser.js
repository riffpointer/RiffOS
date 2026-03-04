/**
 * SMC Parser
 */
(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SmcParser = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    const normalize = (content) => {
        if (typeof SmcUtils !== 'undefined') return SmcUtils.normalize(content);
        if (typeof global !== 'undefined' && global.normalize) return global.normalize(content);
        return String(content).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    };
    const stripInlineComments = (line) => {
        if (typeof SmcUtils !== 'undefined') return SmcUtils.stripInlineComments(line);
        if (typeof global !== 'undefined' && global.stripInlineComments) return global.stripInlineComments(line);
        // Basic fallback if SmcUtils not available yet
        let inQuote = false, qChar = null;
        for (let i = 0; i < line.length; i++) {
            if ((line[i] === '"' || line[i] === "'") && (i === 0 || line[i-1] !== '\\')) {
                if (!inQuote) { inQuote = true; qChar = line[i]; }
                else if (qChar === line[i]) inQuote = false;
            }
            if (line[i] === '#' && !inQuote) return line.substring(0, i).trim();
        }
        return line.trim();
    };

    const parseScriptLines = (content) => {
        const rawLines = normalize(content).split('\n');
        const processed = [];
        let buffer = "";
        let startLine = 0;
        let startCol = 0;

        for (let i = 0; i < rawLines.length; i++) {
            const raw = rawLines[i];
            const trimmed = raw.trim();
            if (!buffer && (!trimmed || trimmed.startsWith('//') || trimmed.toLowerCase().startsWith('rem ') || trimmed.startsWith('#'))) continue;
            
            const stripped = stripInlineComments(raw);
            if (!buffer && !stripped) continue;

            if (!buffer) {
                startLine = i + 1;
                startCol = raw.indexOf(stripped) + 1;
            }

            buffer += (buffer ? '\n' : '') + stripped;

            // Check if buffer is balanced
            let paren = 0, bracket = 0, brace = 0, inQuote = false, qChar = null;
            for (let j = 0; j < buffer.length; j++) {
                const c = buffer[j];
                if ((c === '"' || c === "'") && (j === 0 || buffer[j-1] !== '\\')) {
                    if (!inQuote) { inQuote = true; qChar = c; }
                    else if (c === qChar) { inQuote = false; }
                }
                if (!inQuote) {
                    if (c === '(') paren++; else if (c === ')') paren--;
                    if (c === '[') bracket++; else if (c === ']') bracket--;
                    if (c === '{') brace++; else if (c === '}') brace--;
                }
            }

            if (!inQuote && paren <= 0 && bracket <= 0 && brace <= 0) {
                processed.push({ text: buffer.trim(), num: startLine, col: startCol, raw: buffer });
                buffer = "";
            }
        }

        if (buffer) {
            processed.push({ text: buffer.trim(), num: startLine, col: startCol, raw: buffer });
        }

        return processed;
    };

    const parseDirective = (line) => {
        const match = line.match(/^\!\[\s*([^\]]+)\s*\]$/i);
        if (!match) {
            if (line.startsWith('![')) return { error: 'Malformed directive syntax.' };
            return null;
        }
        const rawParts = match[1].split('|');
        const parts = [];
        for (const p of rawParts) {
            const trimmed = p.trim();
            if (!trimmed) return { error: 'Empty flag in directive.' };
            parts.push(trimmed.toLowerCase());
        }
        return parts.length ? parts : { error: 'Empty directive.' };
    };

    const extractInterpreterFlags = (lines) => {
        const flags = [];
        const filteredLines = [];
        const VALID_FLAGS = new Set(['ignore_errors', 'no_echo', 'silent', 'allow_casting', 'echo_var_values']);
        let doneWithHeader = false;
        for (const lineObj of lines) {
            const d = parseDirective(lineObj.text);
            if (d && d.error) return { error: `${d.error} at Line ${lineObj.num}` };
            
            if (d && !doneWithHeader) {
                for (const f of d) {
                    if (!VALID_FLAGS.has(f.toLowerCase())) return { error: `Unknown interpreter flag: ${f} at Line ${lineObj.num}` };
                    flags.push(f.toLowerCase());
                }
            } else {
                if (d) {
                    filteredLines.push(lineObj);
                } else {
                    doneWithHeader = true;
                    filteredLines.push(lineObj);
                }
            }
        }
        return { flags, lines: filteredLines };
    };

    const parseAssignment = (line) => {
        // Match declaration: var $name = value
        const declMatch = line.match(/^(global|let|set|var)\s+([^= ]+)\s*(=.*)?$/is);
        if (declMatch) {
            const nameWithDollar = declMatch[2].trim();
            if (!nameWithDollar.startsWith('$')) {
                return { error: `Variable declaration '${nameWithDollar}' must start with '$' prefix.` };
            }
            const name = nameWithDollar.substring(1);
            const valueMatch = line.match(/^(global|let|set|var)\s+[^= ]+\s*=\s*(.+)$/is);
            if (valueMatch) return { assignType: declMatch[1].toLowerCase(), name: name, value: valueMatch[2].trim() };

            const illegalMatch = line.match(/^(global|let|set|var)\s+\$([A-Za-z_][A-Za-z0-9_]*)\s*$/is);
            if (illegalMatch) return { error: `Strict Initialization: variable '${illegalMatch[2]}' must be initialized.` };
        }

        // Match complex assignment: $name[idx] = value or $name.prop = value
        const complexMatch = line.match(/^(\$[A-Za-z_][A-Za-z0-9_]*)\s*([\[.].+?)\s*=\s*(.+)$/is);
        if (complexMatch) {
            return { assignType: 'complex_assign', name: complexMatch[1], accessor: complexMatch[2], value: complexMatch[3].trim() };
        }

        // Match reassign: $name = value
        const reassignMatch = line.match(/^(\$[A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/is);
        if (reassignMatch) return { assignType: 'reassign', name: reassignMatch[1].replace(/^\$/, ''), value: reassignMatch[2].trim() };
        return null;
    };

    const parseWhile = (line) => {
        const match = line.match(/^while\s+(.+)\s+do$/is);
        return match ? match[1] : null;
    };

    const parseImport = (line) => {
        const match = line.match(/^import\s+["']?(.+\.smc)["']?$/i);
        return match ? match[1] : null;
    };

    const parseScriptBlock = (linesObj, startIdx = 0, terminators = []) => {
        const nodes = [];
        const terms = terminators.map(t => t.toLowerCase());
        let i = startIdx;

        while (i < linesObj.length) {
            const obj = linesObj[i];
            const line = obj.text;
            const lineNum = obj.num;
            const col = obj.col;
            const lower = line.toLowerCase();
            
            let matchedTerm = null;
            for (const term of terms) {
                if (lower === term || lower.startsWith(term + ' ')) {
                    matchedTerm = term;
                    break;
                }
            }
            if (matchedTerm) return { nodes, nextIdx: i + 1, terminator: matchedTerm };

            const directive = parseDirective(line);
            if (directive) {
                return { error: `Directives (![...]) must be at the very top of the script. Found at Line ${lineNum}` };
            }

            const waitMatch = line.match(/^wait\s+(.+)$/is);
            if (waitMatch) {
                nodes.push({ type: 'wait', value: waitMatch[1], lineNum, col });
                i++; continue;
            }

            if (lower === 'break') { nodes.push({ type: 'break', lineNum, col }); i++; continue; }
            if (lower === 'continue') { nodes.push({ type: 'continue', lineNum, col }); i++; continue; }
            const returnMatch = line.match(/^return\s+(.*)$/is);
            if (returnMatch) { nodes.push({ type: 'return', value: returnMatch[1].trim(), lineNum, col }); i++; continue; }

            const forMatch = line.match(/^for\s+(.+?)\s+in\s+(.+)\s+do$/is);
            if (forMatch) {
                const iterParts = forMatch[1].split(',').map(p => p.trim());
                const bodyBlock = parseScriptBlock(linesObj, i + 1, ['end']);
                if (bodyBlock.error) return bodyBlock;
                if (bodyBlock.terminator !== 'end') return { error: `Missing END for block at Line ${lineNum}` };
                
                if (iterParts.length === 2) {
                    nodes.push({ type: 'for_kv', keyVar: iterParts[0].replace(/^\$/, ''), valVar: iterParts[1].replace(/^\$/, ''), collectionExpr: forMatch[2], body: bodyBlock.nodes, lineNum, col });
                } else {
                    nodes.push({ type: 'for', varName: iterParts[0].replace(/^\$/, ''), rangeExpr: forMatch[2], body: bodyBlock.nodes, lineNum, col });
                }
                i = bodyBlock.nextIdx; continue;
            }

            const assign = parseAssignment(line);
            if (assign) {
                if (assign.error) return { error: `${assign.error} at Line ${lineNum}` };
                // Use complex_assign type if it's one, else 'assign'
                const type = assign.assignType === 'complex_assign' ? 'complex_assign' : 'assign';
                nodes.push({ type, ...assign, lineNum, col });
                i++; continue;
            }

            const varEchoMatch = line.match(/^\$([A-Za-z_][A-Za-z0-9_]*)$/);
            if (varEchoMatch) { nodes.push({ type: 'var_echo', name: varEchoMatch[1], lineNum, col }); i++; continue; }

            const whileExpr = parseWhile(line);
            if (whileExpr) {
                const bodyBlock = parseScriptBlock(linesObj, i + 1, ['end']);
                if (bodyBlock.error) return bodyBlock;
                if (bodyBlock.terminator !== 'end') return { error: `Missing END for block at Line ${lineNum}` };
                nodes.push({ type: 'while', condition: whileExpr, body: bodyBlock.nodes, lineNum, col });
                i = bodyBlock.nextIdx; continue;
            }

            const importPath = parseImport(line);
            if (importPath) { nodes.push({ type: 'import', path: importPath, lineNum, col }); i++; continue; }

            const tryMatch = line.match(/^try$/i);
            if (tryMatch) {
                const tryBlock = parseScriptBlock(linesObj, i + 1, ['catch']);
                if (tryBlock.error) return tryBlock;
                if (tryBlock.terminator !== 'catch') return { error: `Missing CATCH for TRY block at Line ${lineNum}` };
                
                const catchLine = linesObj[tryBlock.nextIdx - 1].raw; 
                const catchMatch = catchLine.match(/^catch\s+\$([A-Za-z_][A-Za-z0-9_]*)\s+do$/i);
                if (!catchMatch) return { error: `Malformed CATCH statement at Line ${linesObj[tryBlock.nextIdx - 1].num}. Expected: catch $err do` };
                
                const catchBlock = parseScriptBlock(linesObj, tryBlock.nextIdx, ['end']);
                if (catchBlock.error) return catchBlock;
                if (catchBlock.terminator !== 'end') return { error: `Missing END for CATCH block at Line ${lineNum}` };
                
                nodes.push({ 
                    type: 'try_catch_block', 
                    tryBody: tryBlock.nodes, 
                    catchBody: catchBlock.nodes, 
                    errVar: catchMatch[1],
                    lineNum, col 
                });
                i = catchBlock.nextIdx; continue;
            }

            const ifMatch = line.match(/^if\s+(.+)\s+then$/is);
            if (ifMatch) {
                const thenBlock = parseScriptBlock(linesObj, i + 1, ['else', 'end']);
                if (thenBlock.error) return thenBlock;
                if (thenBlock.terminator !== 'else' && thenBlock.terminator !== 'end') return { error: `Missing END for block at Line ${lineNum}` };
                let elseNodes = [];
                if (thenBlock.terminator === 'else') {
                    const elseBlock = parseScriptBlock(linesObj, thenBlock.nextIdx, ['end']);
                    if (elseBlock.error) return elseBlock;
                    if (elseBlock.terminator !== 'end') return { error: `Missing END for block at Line ${lineNum}` };
                    elseNodes = elseBlock.nodes;
                    i = elseBlock.nextIdx;
                } else { i = thenBlock.nextIdx; }
                nodes.push({ type: 'if', condition: ifMatch[1].trim(), thenNodes: thenBlock.nodes, elseNodes, lineNum, col });
                continue;
            }

            const procMatch = line.match(/^proc\s+([@A-Za-z_][A-Za-z0-9_]*)(?:\s*:\s*(.*?))?\s+do$/i);
            if (procMatch) {
                const bodyBlock = parseScriptBlock(linesObj, i + 1, ['end']);
                if (bodyBlock.error) return bodyBlock;
                if (bodyBlock.terminator !== 'end') return { error: `Missing END for block at Line ${lineNum}` };
                const argNames = procMatch[2] ? procMatch[2].split(',').map(a => a.trim()).filter(Boolean) : [];
                nodes.push({ type: 'proc', name: procMatch[1], argNames, body: bodyBlock.nodes, lineNum, col });
                i = bodyBlock.nextIdx; continue;
            }

            nodes.push({ type: 'cmd', line, lineNum, col });
            i++;
        }
        return { nodes, nextIdx: i, terminator: null };
    };

    const parseProcedureCallArgs = (argText, tokenize) => {
        const raw = (argText || '').trim();
        if (!raw) return [];

        const args = [];
        let current = '';
        let depth = 0;
        let inQuotes = false;
        let quoteChar = '';
        let foundComma = false;

        for (let i = 0; i < raw.length; i++) {
            const c = raw[i];
            if ((c === '"' || c === "'") && (i === 0 || raw[i - 1] !== '\\')) {
                if (!inQuotes) { inQuotes = true; quoteChar = c; }
                else if (c === quoteChar) { inQuotes = false; }
            }
            if (!inQuotes) {
                if (c === '[' || c === '{' || c === '(') depth++;
                else if (c === ']' || c === '}' || c === ')') depth--;
                else if (c === ',' && depth === 0) {
                    args.push(current.trim());
                    current = '';
                    foundComma = true;
                    continue;
                }
            }
            current += c;
        }
        if (current.trim()) args.push(current.trim());

        if (foundComma) return args;
        return [raw];
    };

    const tokenizeSmc = (s) => {
        const tokens = [];
        let curr = '';
        let depth = 0;
        let inQuotes = false;
        let quoteChar = '';
        for (let i = 0; i < s.length; i++) {
            const c = s[i];
            if ((c === '"' || c === "'") && (i === 0 || s[i - 1] !== '\\')) {
                if (!inQuotes) { inQuotes = true; quoteChar = c; }
                else if (c === quoteChar) { inQuotes = false; }
            }
            if (!inQuotes) {
                if (c === '[' || c === '(' || c === '{') depth++;
                if (c === ']' || c === ')' || c === '}') depth--;
                if (c === ' ' && depth === 0) {
                    if (curr) tokens.push(curr);
                    curr = ''; continue;
                }
            }
            curr += c;
        }
        if (curr) tokens.push(curr);
        return tokens;
    };

    const tokenizeForHighlighting = (line) => {
        const tokens = [];
        let i = 0;

        const kws = new Set([
            'if', 'then', 'else', 'end', 'proc', 'do', 'var', 'let', 'set', 'while', 'global', 'wait', 'echo', 'type', 'cd', 'dir', 'md', 'mkdir', 'del', 'rm',
            'rd', 'rmdir', 'ren', 'copy', 'ver', 'help', 'cls', 'exit', 'history', 'runsmc', 'notify', 'msgbox', 'input', 'dialog',
            'pwd', 'ls', 'cat', 'cp', 'mv', 'clear',
            'none', 'return', 'break', 'continue', 'for', 'in', 'try', 'catch', 'exists', 'import'
        ]);
        const ops = ['==', '!=', '<=', '>=', '<', '>', '||', '&&', '|', '=', '+', '-', '*', '/', '..', '!', '?', ':', ','];

        while (i < line.length) {
            const ch = line[i];

            if (/\s/.test(ch)) {
                let j = i + 1;
                while (j < line.length && /\s/.test(line[j])) j++;
                tokens.push({ type: 'text', value: line.slice(i, j) });
                i = j;
                continue;
            }

            if (ch === '#') {
                tokens.push({ type: 'comment', value: line.slice(i) });
                break;
            }

            if (ch === '/' && line[i + 1] === '/') {
                tokens.push({ type: 'comment', value: line.slice(i) });
                break;
            }

            if (ch === '"' || ch === "'") {
                const quote = ch;
                let j = i + 1;
                while (j < line.length) {
                    if (line[j] === '\\') { j += 2; continue; }
                    if (line[j] === quote) { j++; break; }
                    j++;
                }
                tokens.push({ type: 'string', value: line.slice(i, j) });
                i = j;
                continue;
            }

            if (ch === '$') {
                let j = i + 1;
                while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
                tokens.push({ type: 'variable', value: line.slice(i, j) });
                i = j;
                continue;
            }

            if (ch === '@') {
                let j = i + 1;
                while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
                tokens.push({ type: 'procedure', value: line.slice(i, j) });
                i = j;
                continue;
            }

            const op = ops.find(o => line.startsWith(o, i));
            if (op) {
                tokens.push({ type: 'operator', value: op });
                i += op.length;
                continue;
            }

            if (/[0-9]/.test(ch)) {
                let j = i + 1;
                while (j < line.length && /[0-9.]/.test(line[j])) j++;
                tokens.push({ type: 'number', value: line.slice(i, j) });
                i = j;
                continue;
            }

            if (/[A-Za-z_]/.test(ch)) {
                let j = i + 1;
                while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j++;
                const word = line.slice(i, j);
                if (kws.has(word.toLowerCase())) {
                    tokens.push({ type: 'keyword', value: word });
                } else {
                    tokens.push({ type: 'text', value: word });
                }
                i = j;
                continue;
            }

            tokens.push({ type: 'operator', value: ch });
            i++;
        }
        return tokens;
    };

    return { parseScriptLines, parseDirective, extractInterpreterFlags, parseAssignment, parseWhile, parseImport, parseScriptBlock, parseProcedureCallArgs, tokenizeSmc, tokenizeForHighlighting };
}));

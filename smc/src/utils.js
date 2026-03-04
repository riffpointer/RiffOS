/**
 * SMC Utilities
 */
(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.SmcUtils = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {
    const normalize = (content) => {
        return String(content).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    };

    const stripInlineComments = (line) => {
        let inQuotes = false;
        let qChar = null;
        for (let i = 0; i < line.length; i++) {
            if (line[i] === '"' || line[i] === "'") {
                if (!inQuotes) { inQuotes = true; qChar = line[i]; }
                else if (qChar === line[i]) inQuotes = false;
            }
            if (line[i] === '#' && !inQuotes) {
                return line.substring(0, i).trim();
            }
        }
        return line.trim();
    };

    const resolveImportPath = (rawPath, ctx, fs) => {
        if (!rawPath) return null;
        const sep = (typeof process !== 'undefined' && process.platform === 'win32') ? '\\' : '/';
        const cleaned = rawPath.replace(/[\\\/]/g, sep);
        if (/^[A-Za-z]:[\\\/]/.test(cleaned) || cleaned.startsWith('/') || cleaned.startsWith('\\')) return cleaned;
        const base = ctx.cwd || (sep === '\\' ? 'C:\\' : '/');
        return base.endsWith(sep) ? base + cleaned : base + sep + cleaned;
    };

    const isFloat = (v) => v && typeof v === 'object' && v.__tag === 'float';
    const makeFloat = (v) => ({ __tag: 'float', value: Number(v) });
    const getVal = (v) => (v && typeof v === 'object' && v.value !== undefined && v.__tag) ? v.value : v;

    const stringify = (v) => {
        const val = getVal(v);
        if (val === null || val === undefined) return "none";
        if (typeof v === 'object' && v.__tag === 'array') {
            return "[" + v.value.map(el => stringify(el)).join(", ") + "]";
        }
        if (typeof v === 'object' && v.__tag === 'object') {
            const pairs = Object.entries(v.value).map(([k, v2]) => `"${k}":${stringify(v2)}`);
            return "{" + pairs.join(",") + "}";
        }
        if (typeof v === 'object' && v.__tag === 'range') return `${v.start}..${v.end}`;
        
        // Fallback for raw JS arrays/objects if they leak through
        if (Array.isArray(v)) return "[" + v.map(el => stringify(el)).join(",") + "]";
        if (v && typeof v === 'object' && !v.__tag) return JSON.stringify(v);

        return String(val);
    };

    const expandVariables = (str, scope, ctx, getAllVariables) => {
        let out = String(str);
        
        const complexRe = /%\{([A-Za-z_][A-Za-z0-9_.]*(?:\[.*?\])*)\}/g;
        out = out.replace(complexRe, (match, path) => {
            const parts = path.split('.');
            const baseVar = '$' + parts[0];
            const vars = getAllVariables(scope, ctx);
            let val = vars[baseVar];
            
            if (val === undefined) return match;
            
            for (let i = 1; i < parts.length; i++) {
                if (val && val.__tag === 'object') {
                    val = val.value[parts[i]];
                } else {
                    return match;
                }
            }
            
            return stringify(val);
        });

        return out;
    };

    return { normalize, stripInlineComments, resolveImportPath, expandVariables, isFloat, makeFloat, getVal, stringify };
}));

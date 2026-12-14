export type SyntaxLanguage = 'plain' | 'smc' | 'html' | 'json';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const SMC_KEYWORDS = new Set([
  'let', 'set', 'if', 'else', 'endif', 'while', 'endwhile', 'for', 'endfor',
  'proc', 'endproc', 'return', 'break', 'continue', 'echo', 'import', 'true', 'false', 'null',
]);

export function detectLanguage(path: string): SyntaxLanguage {
  const lower = (path || '').toLowerCase();
  if (lower.endsWith('.smc')) return 'smc';
  if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('.xml') || lower.endsWith('.svg')) return 'html';
  if (lower.endsWith('.json')) return 'json';
  return 'plain';
}

function highlightSmcLine(line: string): string {
  const commentIdx = line.indexOf('//');
  const code = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const comment = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const highlightedCode = code.replace(
    /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|@[a-zA-Z_][\w]*|\$[a-zA-Z_][\w]*|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_][\w]*\b)/g,
    (match) => {
      if (match.startsWith('"') || match.startsWith("'")) {
        return `<span class="hl-string">${escapeHtml(match)}</span>`;
      }
      if (match.startsWith('@')) {
        return `<span class="hl-directive">${escapeHtml(match)}</span>`;
      }
      if (match.startsWith('$')) {
        return `<span class="hl-var">${escapeHtml(match)}</span>`;
      }
      if (/^\d/.test(match)) {
        return `<span class="hl-number">${escapeHtml(match)}</span>`;
      }
      if (SMC_KEYWORDS.has(match.toLowerCase())) {
        return `<span class="hl-keyword">${escapeHtml(match)}</span>`;
      }
      return escapeHtml(match);
    }
  );

  const escapedComment = comment ? `<span class="hl-comment">${escapeHtml(comment)}</span>` : '';
  return highlightedCode + escapedComment;
}

function highlightHtml(text: string): string {
  return escapeHtml(text).replace(
    /(&lt;!--[\s\S]*?--&gt;|&lt;\/?[a-zA-Z0-9-]+(?:\s+[^&]*?)?\/?&gt;)/g,
    (tag) => {
      if (tag.startsWith('&lt;!--')) {
        return `<span class="hl-comment">${tag}</span>`;
      }
      return `<span class="hl-keyword">${tag}</span>`;
    }
  );
}

function highlightJson(text: string): string {
  return escapeHtml(text).replace(
    /(&quot;(?:\\.|[^&])*?&quot;\s*:)|(&quot;(?:\\.|[^&])*?&quot;)|\b(true|false|null)\b|\b(-?\d+(?:\.\d+)?)\b/g,
    (m, key, str, bool, num) => {
      if (key) return `<span class="hl-directive">${key}</span>`;
      if (str) return `<span class="hl-string">${str}</span>`;
      if (bool) return `<span class="hl-keyword">${bool}</span>`;
      if (num) return `<span class="hl-number">${num}</span>`;
      return m;
    }
  );
}

export function highlightCode(language: SyntaxLanguage, text: string): string {
  if (language === 'smc') {
    return text.split('\n').map(highlightSmcLine).join('\n');
  }
  if (language === 'html') {
    return highlightHtml(text);
  }
  if (language === 'json') {
    return highlightJson(text);
  }
  return escapeHtml(text);
}

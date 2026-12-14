import { eventBus } from './eventBus';
import { sysLog } from './sysLog';

const STORAGE_KEY = 'gos_filesystem_root';

export interface FSNode {
  type: 'dir' | 'file';
  name: string;
  content?: string;
  children?: Record<string, FSNode>;
  attributes?: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface FSStat {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size: number;
  createdAt: number;
  updatedAt: number;
  attributes: Record<string, unknown>;
}

function makeDir(name: string, children: Record<string, FSNode> = {}): FSNode {
  const now = Date.now();
  return { type: 'dir', name, children, attributes: {}, createdAt: now, updatedAt: now };
}

function makeFile(name: string, content = '', attributes: Record<string, unknown> = {}): FSNode {
  const now = Date.now();
  return { type: 'file', name, content, attributes, createdAt: now, updatedAt: now };
}

const SAMPLE_SMC = `// Welcome to RiffOS Scriptable Macro Commands (SMC)
@no_echo
let greeting = "Hello from RiffOS!"
@notify "RiffOS|SMC Script Engine is ready."
echo $greeting
`;

const SAMPLE_README = `# Welcome to RiffOS

RiffOS is a lightweight, fast web desktop OS simulator.

## Quick Shortcuts
- **Alt + S**: Open Search
- **Alt + F4**: Close active window
- **Shift + Tab**: Window Switcher
- **CMD**: Supports DOS commands & \`.smc\` scripts
`;

function createDefaultRoot(): FSNode {
  return makeDir('C:', {
    RiffOS: makeDir('RiffOS', {
      System: makeDir('System'),
      System32: makeDir('System32', {
        Services: makeDir('Services', {
          'NotificationService.service': makeFile(
            'NotificationService.service',
            '[RiffOS Service]\r\nName=NotificationService\r\nAutoStart=true'
          ),
        }),
      }),
    }),
    'Recycle Bin': makeDir('Recycle Bin'),
    Users: makeDir('Users', {
      User: makeDir('User', {
        Desktop: makeDir('Desktop'),
        Documents: makeDir('Documents', {
          'readme.md': makeFile('readme.md', SAMPLE_README),
          Scripts: makeDir('Scripts', {
            'hello.smc': makeFile('hello.smc', SAMPLE_SMC),
          }),
        }),
        Downloads: makeDir('Downloads'),
        Pictures: makeDir('Pictures'),
      }),
    }),
  });
}

class VirtualFileSystem {
  private root: FSNode;
  private currentDir = 'C:\\Users\\User';

  constructor() {
    this.root = this.load();
    if (!this.exists('C:\\Users\\User\\Pictures')) {
      this.mkdir('C:\\Users\\User\\Pictures', true);
    }
  }

  private load(): FSNode {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FSNode;
        if (parsed && parsed.type === 'dir' && parsed.children) {
          return parsed;
        }
      }
    } catch (err) {
      sysLog.warn(`FS: Failed to load stored filesystem, resetting. ${String(err)}`);
    }
    const fresh = createDefaultRoot();
    this.save(fresh);
    return fresh;
  }

  private save(node: FSNode = this.root): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(node));
      eventBus.publish('fs:changed', {});
    } catch (err) {
      sysLog.error(`FS: Save failed: ${String(err)}`);
    }
  }

  normalizePath(inputPath: string): string {
    let p = (inputPath || this.currentDir).trim().replace(/\//g, '\\');
    if (p === '~' || p.startsWith('~\\')) {
      p = 'C:\\Users\\User' + p.slice(1);
    }
    if (!/^[a-zA-Z]:/.test(p)) {
      p = p.startsWith('\\') ? 'C:' + p : `${this.currentDir}\\${p}`;
    }
    const parts = p.split('\\').filter(Boolean);
    const stack: string[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i === 0 && /^[a-zA-Z]:$/.test(part)) {
        stack.push('C:');
      } else if (part === '.') {
        continue;
      } else if (part === '..') {
        if (stack.length > 1) stack.pop();
      } else {
        stack.push(part);
      }
    }
    if (stack.length === 0) return 'C:\\';
    if (stack.length === 1) return `${stack[0]}\\`;
    return stack.join('\\');
  }

  private resolve(inputPath: string): { node: FSNode | null; parent: FSNode | null; key: string; normPath: string } {
    const normPath = this.normalizePath(inputPath);
    const parts = normPath.split('\\').filter(Boolean);
    if (parts.length <= 1) {
      return { node: this.root, parent: null, key: 'C:', normPath: 'C:\\' };
    }
    let curr: FSNode = this.root;
    let parent: FSNode | null = null;
    let matchedKey = 'C:';

    for (let i = 1; i < parts.length; i++) {
      if (curr.type !== 'dir' || !curr.children) {
        return { node: null, parent: null, key: parts[i], normPath };
      }
      const targetLower = parts[i].toLowerCase();
      const foundKey = Object.keys(curr.children).find((k) => k.toLowerCase() === targetLower);
      if (!foundKey) {
        return {
          node: null,
          parent: i === parts.length - 1 ? curr : null,
          key: parts[i],
          normPath,
        };
      }
      parent = curr;
      matchedKey = foundKey;
      curr = curr.children[foundKey];
    }
    return { node: curr, parent, key: matchedKey, normPath };
  }

  pwd(): string {
    return this.currentDir;
  }

  cd(path: string): { ok: boolean; path?: string; error?: string } {
    const { node, normPath } = this.resolve(path);
    if (!node) return { ok: false, error: `The system cannot find the path specified: ${path}` };
    if (node.type !== 'dir') return { ok: false, error: `Not a directory: ${path}` };
    this.currentDir = normPath;
    return { ok: true, path: normPath };
  }

  exists(path: string): boolean {
    return this.resolve(path).node !== null;
  }

  ls(path: string = this.currentDir): { ok: boolean; items?: FSStat[]; entries?: FSStat[]; error?: string } {
    const { node, normPath } = this.resolve(path);
    if (!node) return { ok: false, error: `Path not found: ${path}` };
    if (node.type !== 'dir' || !node.children) return { ok: false, error: `Not a directory: ${path}` };
    const base = normPath.endsWith('\\') ? normPath : `${normPath}\\`;
    const items: FSStat[] = Object.values(node.children).map((child) => ({
      name: child.name,
      path: `${base}${child.name}`,
      type: child.type,
      size: child.type === 'file' ? (child.content?.length ?? 0) : Object.keys(child.children ?? {}).length,
      createdAt: child.createdAt,
      updatedAt: child.updatedAt,
      attributes: child.attributes ?? {},
    }));
    items.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return { ok: true, items, entries: items };
  }

  cat(path: string): { ok: boolean; content?: string; error?: string } {
    const { node } = this.resolve(path);
    if (!node) return { ok: false, error: `File not found: ${path}` };
    if (node.type !== 'file') return { ok: false, error: `Is a directory: ${path}` };
    return { ok: true, content: node.content ?? '' };
  }

  write(path: string, content: string): { ok: boolean; error?: string } {
    const { node, parent, key } = this.resolve(path);
    if (node) {
      if (node.type !== 'file') return { ok: false, error: `Cannot overwrite directory: ${path}` };
      node.content = content;
      node.updatedAt = Date.now();
      this.save();
      return { ok: true };
    }
    if (!parent || !parent.children) {
      return { ok: false, error: `Parent directory does not exist: ${path}` };
    }
    parent.children[key] = makeFile(key, content);
    parent.updatedAt = Date.now();
    this.save();
    return { ok: true };
  }

  touch(path: string): { ok: boolean; error?: string } {
    const { node } = this.resolve(path);
    if (node) {
      node.updatedAt = Date.now();
      this.save();
      return { ok: true };
    }
    return this.write(path, '');
  }

  mkdir(path: string, recursive = true): { ok: boolean; error?: string } {
    const norm = this.normalizePath(path);
    if (!recursive) {
      const { node, parent, key } = this.resolve(norm);
      if (node) return { ok: false, error: `Already exists: ${path}` };
      if (!parent || !parent.children) return { ok: false, error: `Parent not found: ${path}` };
      parent.children[key] = makeDir(key);
      this.save();
      return { ok: true };
    }
    const parts = norm.split('\\').filter(Boolean);
    let curr = this.root;
    for (let i = 1; i < parts.length; i++) {
      if (!curr.children) return { ok: false, error: `Invalid path: ${path}` };
      const seg = parts[i];
      const existingKey = Object.keys(curr.children).find((k) => k.toLowerCase() === seg.toLowerCase());
      if (existingKey) {
        curr = curr.children[existingKey];
        if (curr.type !== 'dir') return { ok: false, error: `Not a directory: ${seg}` };
      } else {
        const dir = makeDir(seg);
        curr.children[seg] = dir;
        curr = dir;
      }
    }
    this.save();
    return { ok: true };
  }

  rm(path: string): { ok: boolean; error?: string } {
    const { node, parent, key } = this.resolve(path);
    if (!node) return { ok: false, error: `Not found: ${path}` };
    if (node.type !== 'file') return { ok: false, error: `Is a directory (use rmdir): ${path}` };
    if (!parent || !parent.children) return { ok: false, error: 'Cannot remove root' };
    delete parent.children[key];
    parent.updatedAt = Date.now();
    this.save();
    return { ok: true };
  }

  rmdir(path: string, recursive = false): { ok: boolean; error?: string } {
    const { node, parent, key } = this.resolve(path);
    if (!node) return { ok: false, error: `Not found: ${path}` };
    if (node.type !== 'dir') return { ok: false, error: `Not a directory: ${path}` };
    if (!parent || !parent.children) return { ok: false, error: 'Cannot remove root' };
    if (!recursive && node.children && Object.keys(node.children).length > 0) {
      return { ok: false, error: 'Directory is not empty' };
    }
    delete parent.children[key];
    parent.updatedAt = Date.now();
    this.save();
    return { ok: true };
  }

  mv(srcPath: string, destPath: string): { ok: boolean; error?: string } {
    const src = this.resolve(srcPath);
    if (!src.node || !src.parent || !src.parent.children) {
      return { ok: false, error: `Source not found: ${srcPath}` };
    }
    let destNorm = this.normalizePath(destPath);
    const destResolved = this.resolve(destNorm);
    if (destResolved.node && destResolved.node.type === 'dir') {
      destNorm = destNorm.endsWith('\\') ? `${destNorm}${src.node.name}` : `${destNorm}\\${src.node.name}`;
    }
    const source = this.normalizePath(srcPath).toLowerCase();
    const dest = destNorm.toLowerCase();
    if (dest === source || dest.startsWith(source + '\\')) {
      return { ok: false, error: 'Invalid destination' };
    }
    const finalDest = this.resolve(destNorm);
    if (!finalDest.parent || !finalDest.parent.children) {
      return { ok: false, error: `Destination parent not found: ${destPath}` };
    }
    if (finalDest.node) {
      delete finalDest.parent.children[finalDest.key];
    }
    const moved = src.node;
    moved.name = finalDest.key;
    moved.updatedAt = Date.now();
    finalDest.parent.children[finalDest.key] = moved;
    delete src.parent.children[src.key];
    this.save();
    return { ok: true };
  }

  cp(srcPath: string, destPath: string): { ok: boolean; error?: string } {
    const src = this.resolve(srcPath);
    if (!src.node) return { ok: false, error: `Source not found: ${srcPath}` };
    let destNorm = this.normalizePath(destPath);
    const destResolved = this.resolve(destNorm);
    if (destResolved.node && destResolved.node.type === 'dir') {
      destNorm = destNorm.endsWith('\\') ? `${destNorm}${src.node.name}` : `${destNorm}\\${src.node.name}`;
    }
    const source = this.normalizePath(srcPath).toLowerCase();
    const dest = destNorm.toLowerCase();
    if (dest === source || dest.startsWith(source + '\\')) {
      return { ok: false, error: 'Invalid destination' };
    }
    const finalDest = this.resolve(destNorm);
    if (!finalDest.parent || !finalDest.parent.children) {
      return { ok: false, error: `Destination parent not found: ${destPath}` };
    }
    const clone: FSNode = JSON.parse(JSON.stringify(src.node));
    clone.name = finalDest.key;
    clone.createdAt = Date.now();
    clone.updatedAt = Date.now();
    finalDest.parent.children[finalDest.key] = clone;
    this.save();
    return { ok: true };
  }

  stat(path: string): FSStat | null {
    const { node, normPath } = this.resolve(path);
    if (!node) return null;
    return {
      name: node.name,
      path: normPath,
      type: node.type,
      size: node.type === 'file' ? (node.content?.length ?? 0) : Object.keys(node.children ?? {}).length,
      createdAt: node.createdAt,
      updatedAt: node.updatedAt,
      attributes: node.attributes ?? {},
    };
  }

  getattr(path: string, key: string): unknown {
    const { node } = this.resolve(path);
    return node?.attributes?.[key];
  }

  setattr(path: string, key: string, value: unknown): boolean {
    const { node } = this.resolve(path);
    if (!node) return false;
    if (!node.attributes) node.attributes = {};
    node.attributes[key] = value;
    this.save();
    return true;
  }

  getattributes(path: string): Record<string, unknown> {
    const { node } = this.resolve(path);
    return { ...(node?.attributes ?? {}) };
  }

  static parentDir(path: string): string {
    const parts = path.replace(/\//g, '\\').split('\\').filter(Boolean);
    if (parts.length <= 1) return 'C:\\';
    parts.pop();
    return parts.length === 1 ? `${parts[0]}\\` : parts.join('\\');
  }

  static baseName(path: string): string {
    const parts = path.replace(/\//g, '\\').split('\\').filter(Boolean);
    return parts[parts.length - 1] || 'C:\\';
  }

  static extName(path: string): string {
    const base = VirtualFileSystem.baseName(path);
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
  }
}

export const fs = new VirtualFileSystem();
export { VirtualFileSystem };

import { registry } from './registry';
import { VirtualFileSystem } from './fileSystem';

const icons = new Map([
  ['Users', 'ri-group-fill'],
  ['Desktop', 'ri-computer-fill'],
  ['Documents', 'ri-file-text-fill'],
  ['Downloads', 'ri-download-fill'],
  ['Pictures', 'ri-image-fill'],
  ['Recycle Bin', 'ri-delete-bin-fill'],
]);

export function quickAccess() {
  const entries = registry.get<Array<string | { path: string; name?: string }>>(
    'Software.GlitterOS.Explorer.QuickAccess', []
  );
  if (!Array.isArray(entries)) return [];
  const seen = new Set<string>();
  return entries.flatMap(entry => {
    const path = typeof entry === 'string' ? entry : entry?.path;
    if (typeof path !== 'string' || !path || seen.has(path.toLowerCase())) return [];
    seen.add(path.toLowerCase());
    const name = typeof entry === 'object' && entry.name || VirtualFileSystem.baseName(path);
    return [{ path, name, icon: icons.get(name) ?? 'ri-folder-fill' }];
  });
}

import { registry } from './registry';
import { VirtualFileSystem } from './fileSystem';

const icons = new Map([
  ['Users', 'hgi-stroke hgi-user-group'],
  ['Desktop', 'hgi-stroke hgi-computer'],
  ['Documents', 'hgi-stroke hgi-file-02'],
  ['Downloads', 'hgi-stroke hgi-download-01'],
  ['Pictures', 'hgi-stroke hgi-image-01'],
  ['Recycle Bin', 'hgi-stroke hgi-delete-02'],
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
    return [{ path, name, icon: icons.get(name) ?? 'hgi-stroke hgi-folder-01' }];
  });
}

const ICON_MAP: Record<string, string> = {
  'ri-terminal-box-line': 'command-line',
  'ri-folder-open-line': 'folder-open',
  'ri-file-text-line': 'file-02',
  'ri-edit-box-line': 'edit-02',
  'ri-sparkling-fill': 'sparkles',
  'ri-apps-line': 'grid-view',
  'ri-settings-3-line': 'settings-02',
  'ri-dashboard-line': 'dashboard-speed-01',
  'ri-database-2-line': 'database',
  'ri-file-list-3-line': 'file-02',
  'ri-window-line': 'browser',
};

/** Converts RemixIcon / Bootstrap Icon classes to Hugeicons (`hgi-stroke hgi-*`) for non-desktop UI. */
export function toHugeIcon(iconClass?: string): string {
  if (!iconClass) return 'hgi-stroke hgi-browser';
  if (iconClass.includes('hgi-stroke')) return iconClass;
  return iconClass.replace(/\b(?:ri|bi)-[a-z0-9-]+\b/g, (match) => {
    const normalized = match.replace(/-fill$/, '-line');
    const hgi = ICON_MAP[match] ?? ICON_MAP[normalized];
    return hgi ? `hgi-stroke hgi-${hgi}` : 'hgi-stroke hgi-browser';
  });
}

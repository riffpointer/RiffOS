import { stateElement } from '../../../shell/AppState';
import { registry } from '../../../core/registry';
import { AppRegistry, getFullIcon, setWallpaper } from '../../../core/appServices';
import { Widgets } from '../../ui/components/widgets.js';
import { gosShowContextMenu } from '../../ui/components/popupMenuManager.js';
import './styles.css';

/**
 * glitterOS Control Panel
 */

const STOCK_WALLPAPERS = [
    { name: 'Mountain Lake', url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=2070&auto=format&fit=crop' },
    { name: 'Starry Night', url: 'https://images.unsplash.com/photo-1534796636912-3b95b3ab5986?q=80&w=2070&auto=format&fit=crop' },
    { name: 'Cyberpunk City', url: 'https://images.unsplash.com/photo-1511447333015-45b65e60f6d5?q=80&w=2055&auto=format&fit=crop' },
    { name: 'Abstract Flow', url: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?q=80&w=2070&auto=format&fit=crop' },
    { name: 'Foggy Forest', url: 'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?q=80&w=2071&auto=format&fit=crop' },
    { name: 'Desert Dunes', url: 'https://images.unsplash.com/photo-1473580044384-7ba9967e16a0?q=80&w=2070&auto=format&fit=crop' }
];

export function launchControlPanel(wm) {
    const container = document.createElement('div');
    container.className = 'gos-cp';

    const body = document.createElement('div');
    body.className = 'gos-cp-body';

    const sidebar = document.createElement('div');
    sidebar.className = 'gos-cp-sidebar';

    const highlighter = document.createElement('div');
    highlighter.className = 'gos-cp-sidebar-highlighter';
    sidebar.appendChild(highlighter);

    const mainContent = document.createElement('div');
    mainContent.className = 'gos-cp-content';

    const navItems = [
        { id: 'personalization', label: 'Background', icon: 'hgi-stroke hgi-image-01' },
        { id: 'appearance', label: 'Appearance', icon: 'hgi-stroke hgi-paint-board' },
        { id: 'windowmgmt', label: 'Window Management', icon: 'hgi-stroke hgi-browser' },
        { id: 'system', label: 'System', icon: 'hgi-stroke hgi-computer' },
        { id: 'apps', label: 'Applications', icon: 'hgi-stroke hgi-grid-view' },
        { id: 'privacy', label: 'Privacy & Security', icon: 'hgi-stroke hgi-security-check' }
    ];

    let currentSection = 'personalization';

    function renderSection(id) {
        mainContent.innerHTML = '';
        currentSection = id;

        // Trigger entry animation
        mainContent.classList.remove('animate-in');
        void mainContent.offsetWidth; // Force reflow
        mainContent.classList.add('animate-in');

        // Update sidebar UI and move highlighter
        sidebar.querySelectorAll('.gos-cp-nav-item').forEach(item => {
            const isActive = item.dataset.id === id;
            item.classList.toggle('active', isActive);
            if (isActive) {
                highlighter.style.top = item.offsetTop + 'px';
                highlighter.style.height = item.offsetHeight + 'px';
            }
        });

        const title = document.createElement('h2');
        title.className = 'gos-cp-section-title';
        title.textContent = navItems.find(n => n.id === id).label;
        mainContent.appendChild(title);

        function showWallpaperDialog(url, thumb) {
            const overlay = document.createElement('div');
            overlay.className = 'gos-cp-dialog-overlay';

            const dialog = document.createElement('div');
            dialog.className = 'gos-cp-dialog';

            const dialogTitle = document.createElement('div');
            dialogTitle.className = 'gos-cp-dialog-title';
            dialogTitle.textContent = 'Set as wallpaper';

            const list = document.createElement('div');
            list.className = 'gos-cp-dialog-list';

            const items = [
                { label: 'Home screen', icon: 'hgi-stroke hgi-computer', action: () => setWallpaper(url) },
                { label: 'Lock screen', icon: 'hgi-stroke hgi-lock', action: () => setWallpaper(url, 'lock') }
            ];

            items.forEach(item => {
                const el = document.createElement('div');
                el.className = 'gos-cp-dialog-item';
                el.innerHTML = `<i class="bi ${item.icon}"></i><span>${item.label}</span>`;
                el.onclick = () => {
                    item.action();
                    close();
                };
                list.appendChild(el);
            });

            const close = () => {
                overlay.classList.remove('visible');
                setTimeout(() => overlay.remove(), 400);
            };

            overlay.onclick = (e) => {
                if (e.target === overlay) close();
            };

            dialog.append(dialogTitle, list);
            overlay.appendChild(dialog);
            container.appendChild(overlay);

            requestAnimationFrame(() => overlay.classList.add('visible'));
        }

        if (id === 'personalization') {
            // ── Wallpaper Provider Selector ──────────────────────────────
            const providerWrap = document.createElement('div');
            providerWrap.style.cssText = 'display:flex;align-items:center;gap:12px;margin-bottom:16px;';

            const providerLabel = document.createElement('span');
            providerLabel.textContent = 'Wallpaper Source';
            providerLabel.style.cssText = 'font-size:0.85rem;color:#aaa;';

            const providerSelect = document.createElement('select');
            providerSelect.style.cssText = 'background:#2b2b2b;border:1px solid #444;color:#ddd;padding:4px 10px;font-size:0.85rem;font-family:inherit;outline:none;cursor:pointer;';
            providerSelect.innerHTML = `
                <option value="unsplash">Unsplash</option>
                <option value="upload">Upload My Own</option>
            `;
            const savedProvider = registry.get('Software.GlitterOS.Personalization.WallpaperProvider', 'unsplash');
            providerSelect.value = savedProvider;

            providerWrap.append(providerLabel, providerSelect);
            mainContent.appendChild(providerWrap);

            const wallpaperArea = document.createElement('div');
            mainContent.appendChild(wallpaperArea);

            function renderWallpaperProvider(provider) {
                wallpaperArea.innerHTML = '';
                registry.set('Software.GlitterOS.Personalization.WallpaperProvider', provider);

                if (provider === 'unsplash') {
                    const grid = document.createElement('div');
                    grid.className = 'gos-cp-wallpaper-grid';

                    STOCK_WALLPAPERS.forEach((wall, idx) => {
                        const thumb = document.createElement('div');
                        thumb.className = 'gos-cp-wallpaper-thumb';
                        thumb.style.backgroundImage = `url("${wall.url}")`;
                        thumb.title = wall.name;

                        Widgets.registerTileEffect(thumb);

                        thumb.onclick = (e) => {
                            grid.querySelectorAll('.gos-cp-wallpaper-thumb').forEach(t => t.classList.remove('active'));
                            thumb.classList.add('active');
                            showWallpaperDialog(wall.url, thumb);
                        };

                        const img = new Image();
                        thumb.classList.add('os-shimmer');
                        img.onload = () => {
                            thumb.classList.remove('os-shimmer');
                            thumb.classList.add('loaded');
                        };
                        img.onerror = () => {
                            thumb.classList.remove('os-shimmer');
                            thumb.classList.add('loaded', 'load-error');
                            thumb.textContent = 'Retry preview';
                            thumb.onclick = () => renderWallpaperProvider('unsplash');
                        };
                        img.src = wall.url;

                        grid.appendChild(thumb);
                    });

                    wallpaperArea.appendChild(grid);
                } else if (provider === 'upload') {
                    renderUploadProvider(wallpaperArea);
                }
            }

            function renderUploadProvider(parent) {
                const wrap = document.createElement('div');
                wrap.style.cssText = 'display:flex;flex-direction:column;gap:16px;';

                // Show current custom wallpaper if saved
                const savedCustom = registry.get('Software.GlitterOS.Personalization.CustomWallpaper', null);
                if (savedCustom) {
                    const preview = document.createElement('div');
                    preview.style.cssText = `
                        width:100%;height:160px;background-image:url("${savedCustom}");
                        background-size:cover;background-position:center;
                        border:1px solid #3a3a3a;position:relative;overflow:hidden;
                    `;
                    const previewLabel = document.createElement('div');
                    previewLabel.style.cssText = 'position:absolute;bottom:0;left:0;right:0;padding:6px 10px;background:rgba(0,0,0,0.6);font-size:0.75rem;color:#aaa;';
                    previewLabel.textContent = 'Current custom wallpaper';
                    preview.appendChild(previewLabel);
                    wrap.appendChild(preview);
                }

                // Upload button
                const uploadBtn = document.createElement('div');
                uploadBtn.style.cssText = `
                    display:flex;align-items:center;justify-content:center;gap:10px;
                    padding:20px;background:#252525;border:1px solid #3a3a3a;
                    cursor:pointer;font-size:0.9rem;color:#ccc;position:relative;overflow:hidden;
                `;
                uploadBtn.innerHTML = '<i class="hgi-stroke hgi-cloud-upload" style="font-size:1.4rem;color:var(--accent-color);"></i> Upload image...';
                Widgets.registerTileEffect(uploadBtn);

                const fileInput = document.createElement('input');
                fileInput.type = 'file';
                fileInput.accept = 'image/*';
                fileInput.style.display = 'none';

                uploadBtn.onclick = () => fileInput.click();

                fileInput.onchange = () => {
                    const file = fileInput.files[0];
                    if (!file) return;

                    uploadBtn.classList.add('os-shimmer');
                    const failed = () => {
                        uploadBtn.classList.remove('os-shimmer');
                        uploadBtn.textContent = 'Unable to read image. Choose another file.';
                        fileInput.value = '';
                    };
                    uploadBtn.innerHTML = '<i class="hgi-stroke hgi-loading-03" style="font-size:1.4rem;color:var(--accent-color);animation:spin 1s linear infinite;"></i> Processing...';

                    const reader = new FileReader();
                    reader.onerror = failed;
                    reader.onload = (ev) => {
                        const img = new Image();
                        img.onerror = failed;
                        img.onload = () => {
                            uploadBtn.classList.remove('os-shimmer');
                            // Compress and resize
                            const canvas = document.createElement('canvas');
                            const MAX_DIM = 1920;
                            let w = img.width, h = img.height;
                            if (w > MAX_DIM || h > MAX_DIM) {
                                if (w > h) { h = Math.round(h * MAX_DIM / w); w = MAX_DIM; }
                                else { w = Math.round(w * MAX_DIM / h); h = MAX_DIM; }
                            }
                            canvas.width = w;
                            canvas.height = h;
                            const ctx = canvas.getContext('2d');
                            ctx.drawImage(img, 0, 0, w, h);

                            // Encode as JPEG for smaller size
                            const dataUrl = canvas.toDataURL('image/jpeg', 0.75);

                            // Save to LocalStorage
                            try {
                                registry.set('Software.GlitterOS.Personalization.CustomWallpaper', dataUrl);
                                setWallpaper(dataUrl);
                                // Re-render to show preview
                                renderWallpaperProvider('upload');
                            } catch (e) {
                                wm.messageBox('Upload Failed', 'The image is too large to store. Try a smaller image.', {
                                    buttons: 'ok',
                                    icon: 'hgi-stroke hgi-cancel-circle'
                                });
                                uploadBtn.innerHTML = '<i class="hgi-stroke hgi-cloud-upload" style="font-size:1.4rem;color:var(--accent-color);"></i> Upload image...';
                            }
                        };
                        img.src = ev.target.result;
                    };
                    reader.readAsDataURL(file);
                };

                wrap.append(uploadBtn, fileInput);

                // Remove custom wallpaper button if one exists
                if (savedCustom) {
                    const removeBtn = document.createElement('div');
                    removeBtn.style.cssText = 'padding:8px 16px;background:#333;border:1px solid #444;cursor:pointer;font-size:0.85rem;color:#f44336;text-align:center;';
                    removeBtn.textContent = 'Remove custom wallpaper';
                    removeBtn.onmouseenter = () => removeBtn.style.backgroundColor = '#444';
                    removeBtn.onmouseleave = () => removeBtn.style.backgroundColor = '#333';
                    removeBtn.onclick = () => {
                        registry.set('Software.GlitterOS.Personalization.CustomWallpaper', null);
                        setWallpaper('res/wall.png');
                        renderWallpaperProvider('upload');
                    };
                    wrap.appendChild(removeBtn);
                }

                parent.appendChild(wrap);
            }

            providerSelect.onchange = () => renderWallpaperProvider(providerSelect.value);
            renderWallpaperProvider(savedProvider);
        } else if (id === 'system') {
            // System settings section
            const sysTitle = document.createElement('div');
            sysTitle.style.cssText = 'font-size:1.1rem; font-weight:600; margin-bottom:12px; color:var(--accent-color);';
            sysTitle.textContent = 'System';
            mainContent.appendChild(sysTitle);

            const restoreCheck = Widgets.createUWPCheckbox('Restore previous session on boot',
                registry.get('Software.GlitterOS.System.RestoreSession', true),
                (checked) => {
                    registry.set('Software.GlitterOS.System.RestoreSession', checked);
                    if (checked) wm.saveSession();
                    else registry.delete('Software.GlitterOS.WindowManager.Session');
                }
            );
            mainContent.appendChild(restoreCheck);

            const sep = document.createElement('hr');
            sep.style.cssText = 'border:0;border-top:1px solid #3a3a3a;margin:20px 0;';
            mainContent.appendChild(sep);

            const card = document.createElement('div');
            card.style.cssText = 'background:#252525;border:1px solid #3a3a3a;padding:20px;margin-top:8px;';

            // Gather browser stats
            const ua = navigator.userAgent;
            let browserName = 'Unknown';
            let browserVer = '';
            if (ua.includes('Firefox/')) { browserName = 'Mozilla Firefox'; browserVer = ua.match(/Firefox\/([\d.]+)/)?.[1] || ''; }
            else if (ua.includes('Edg/')) { browserName = 'Microsoft Edge'; browserVer = ua.match(/Edg\/([\d.]+)/)?.[1] || ''; }
            else if (ua.includes('Chrome/')) { browserName = 'Google Chrome'; browserVer = ua.match(/Chrome\/([\d.]+)/)?.[1] || ''; }
            else if (ua.includes('Safari/')) { browserName = 'Apple Safari'; browserVer = ua.match(/Version\/([\d.]+)/)?.[1] || ''; }

            let osName = 'Unknown OS';
            if (ua.includes('Windows')) osName = 'Windows';
            else if (ua.includes('Mac OS')) osName = 'macOS';
            else if (ua.includes('Linux')) osName = 'Linux';
            else if (ua.includes('Android')) osName = 'Android';
            else if (ua.includes('iPhone') || ua.includes('iPad')) osName = 'iOS';

            const stats = [
                { label: 'Device Name', value: 'glitterOS Desktop' },
                { label: 'Operating System', value: osName },
                { label: 'Browser', value: `${browserName} ${browserVer}` },
                { label: 'Processor Cores', value: navigator.hardwareConcurrency || 'N/A' },
                { label: 'Device Memory', value: navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'N/A' },
                { label: 'Screen Resolution', value: `${screen.width} × ${screen.height}` },
                { label: 'Color Depth', value: screen.colorDepth + '-bit' },
                { label: 'Language', value: navigator.language },
                { label: 'Timezone', value: Intl.DateTimeFormat().resolvedOptions().timeZone },
                { label: 'Connection', value: navigator.connection ? navigator.connection.effectiveType.toUpperCase() : 'N/A' },
                { label: 'Online', value: navigator.onLine ? 'Yes' : 'No' },
            ];

            // Header
            const sysHeader = document.createElement('div');
            sysHeader.style.cssText = 'display:flex;align-items:center;gap:16px;margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid #3a3a3a;';
            sysHeader.innerHTML = `
                <i class="hgi-stroke hgi-computer" style="font-size:2.5rem;color:var(--accent-color);"></i>
                <div>
                    <div style="font-size:1.1rem;font-weight:600;">glitterOS</div>
                    <div style="font-size:0.8rem;color:#888;">Version 4.2.0.6969</div>
                </div>
            `;
            card.appendChild(sysHeader);

            // Stats table
            const table = document.createElement('div');
            table.style.cssText = 'display:grid;grid-template-columns:160px 1fr;gap:0;font-size:0.85rem;';
            stats.forEach(({ label, value }) => {
                const lbl = document.createElement('div');
                lbl.style.cssText = 'padding:6px 0;color:#888;';
                lbl.textContent = label;
                const val = document.createElement('div');
                val.style.cssText = 'padding:6px 0;color:#ccc;';
                val.textContent = value;
                table.append(lbl, val);
            });
            card.appendChild(table);

            mainContent.appendChild(card);
        } else if (id === 'appearance') {
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

            const splashCheck = Widgets.createUWPCheckbox('Show application splash screens',
                registry.get('Software.GlitterOS.Personalization.ShowSplash', true),
                (checked) => {
                    registry.set('Software.GlitterOS.Personalization.ShowSplash', checked);
                }
            );

            wrap.append(splashCheck);
            mainContent.appendChild(wrap);
        } else if (id === 'windowmgmt') {
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

            const snappingCheck = Widgets.createUWPCheckbox('Enable window snapping',
                registry.get('Software.GlitterOS.System.WindowSnapping', true),
                (checked) => {
                    registry.set('Software.GlitterOS.System.WindowSnapping', checked);
                }
            );

            wrap.append(snappingCheck);
            mainContent.appendChild(wrap);
        } else if (id === 'apps') {
            const tabsWrap = document.createElement('div');
            tabsWrap.className = 'gos-cp-tabs';

            const btnInstalled = document.createElement('div');
            btnInstalled.textContent = 'Installed Apps';
            btnInstalled.className = 'gos-cp-tab active';

            const btnDefault = document.createElement('div');
            btnDefault.textContent = 'Default Apps';
            btnDefault.className = 'gos-cp-tab';

            const indicator = document.createElement('div');
            indicator.className = 'gos-cp-tab-indicator';

            tabsWrap.append(btnInstalled, btnDefault, indicator);
            mainContent.appendChild(tabsWrap);

            const contentArea = document.createElement('div');
            contentArea.className = 'gos-cp-content-zoom';
            mainContent.appendChild(contentArea);

            const updateIndicator = (target) => {
                indicator.style.left = target.offsetLeft + 'px';
                indicator.style.width = target.offsetWidth + 'px';
            };

            const switchTab = (tab, renderFn) => {
                tabsWrap.querySelectorAll('.gos-cp-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                updateIndicator(tab);

                contentArea.classList.remove('gos-cp-content-zoom');
                void contentArea.offsetWidth;
                contentArea.classList.add('gos-cp-content-zoom');

                contentArea.innerHTML = '';
                renderFn(contentArea);
            };

            btnInstalled.onclick = () => switchTab(btnInstalled, renderAppsList);
            btnDefault.onclick = () => switchTab(btnDefault, renderDefaultApps);

            // Initial state
            renderAppsList(contentArea);
            setTimeout(() => updateIndicator(btnInstalled), 10);
        } else {
            const placeholder = document.createElement('div');
            placeholder.className = 'text-center mt-5 text-secondary';
            placeholder.innerHTML = `<i class="hgi-stroke hgi-wrench-01 display-1 opacity-25"></i><p class="mt-3">This section is currently under development.</p>`;
            mainContent.appendChild(placeholder);
        }
    }

    function renderDefaultApps(parent) {
        const collectNested = (obj, path = '', out = []) => {
            if (!obj || typeof obj !== 'object') return out;
            Object.entries(obj).forEach(([k, v]) => {
                const full = path ? `${path}.${k}` : k;
                if (v && typeof v === 'object' && !Array.isArray(v)) collectNested(v, full, out);
                else out.push({ key: full, value: v });
            });
            return out;
        };

        const allPairs = collectNested(registry.getAll());
        const extensionDefaults = allPairs
            .filter(({ key }) => key.startsWith('Software.GlitterOS.Explorer.Defaults.Extensions.') || key.startsWith('defaults.ext.'))
            .map(({ key, value }) => {
                const ext = key.startsWith('Software.GlitterOS.Explorer.Defaults.Extensions.')
                    ? key.replace('Software.GlitterOS.Explorer.Defaults.Extensions.', '')
                    : key.replace('defaults.ext.', '');
                return { ext, appId: value };
            });

        // Ensure common extensions are listed even if not customized
        const commonExts = ['txt', 'md', 'js', 'css', 'json', 'bat', 'jpg', 'png', 'mp3', 'mp4'];
        commonExts.forEach(ext => {
            if (!extensionDefaults.find(d => d.ext === ext)) {
                const apps = AppRegistry.getAppsForExt(ext);
                if (apps.length > 0) {
                    extensionDefaults.push({ ext, appId: apps[0].id, isDefault: true });
                }
            }
        });

        const listContainer = document.createElement('div');
        listContainer.style.cssText = 'border:1px solid #3a3a3a;background:#1a1a1a;';

        const headerRow = document.createElement('div');
        headerRow.style.cssText = 'display:grid;grid-template-columns:100px 1fr;padding:8px 12px;background:#2b2b2b;border-bottom:1px solid #444;font-size:0.8rem;color:#888;font-weight:500;';
        headerRow.innerHTML = '<div>Extension</div><div>Default App</div>';
        listContainer.appendChild(headerRow);

        extensionDefaults.sort((a, b) => a.ext.localeCompare(b.ext)).forEach(def => {
            const app = AppRegistry.get(def.appId);
            if (!app) return;

            const row = document.createElement('div');
            row.style.cssText = 'display:grid;grid-template-columns:100px 1fr;padding:10px 12px;border-bottom:1px solid #2a2a2a;font-size:0.85rem;align-items:center;';

            const extLabel = document.createElement('div');
            extLabel.textContent = `.${def.ext}`;
            extLabel.style.color = '#888';

            const appSelector = document.createElement('div');
            appSelector.style.cssText = 'display:flex;align-items:center;gap:10px;cursor:pointer;';
            appSelector.innerHTML = `
                <i class="${getFullIcon(app.icon)}" style="color:var(--accent-color);"></i>
                <span>${app.name}</span>
            `;

            appSelector.onclick = (e) => {
                const possibleApps = AppRegistry.getAppsForExt(def.ext);
                gosShowContextMenu(e.clientX, e.clientY, possibleApps.map(pa => ({
                    label: pa.name,
                    icon: pa.icon,
                    action: () => {
                        registry.set(`Software.GlitterOS.Explorer.Defaults.Extensions.${def.ext}`, pa.id);
                        renderDefaultApps(parent);
                    }
                })));
            };

            row.append(extLabel, appSelector);
            listContainer.appendChild(row);
        });

        parent.appendChild(listContainer);
    }

    // ── Applications List ─────────────────────────────────────────────────────
    function renderAppsList(parent) {
        const apps = AppRegistry.getAll();
        const listContainer = document.createElement('div');
        listContainer.style.cssText = 'margin-top:8px;border:1px solid #3a3a3a;background:#1a1a1a;';

        // Table header
        const headerRow = document.createElement('div');
        headerRow.style.cssText = 'display:grid;grid-template-columns:1fr 100px 100px;padding:8px 12px;background:#2b2b2b;border-bottom:1px solid #444;font-size:0.8rem;color:#888;font-weight:500;';
        headerRow.innerHTML = '<div>Name</div><div>Type</div><div>Size</div>';
        listContainer.appendChild(headerRow);

        apps.forEach(app => {
            const row = document.createElement('div');
            row.style.cssText = 'display:grid;grid-template-columns:1fr 100px 100px;padding:6px 12px;border-bottom:1px solid #2a2a2a;font-size:0.85rem;cursor:default;align-items:center;position:relative;';
            row.innerHTML = `
                <div style="display:flex;align-items:center;gap:10px;">
                    <i class="${getFullIcon(app.icon)}" style="font-size:1.1rem;color:#ccc;"></i>
                    <span style="color:#ddd;">${app.name}</span>
                </div>
                <div style="color:#888;">Application</div>
                <div style="color:#888;">${(Math.random() * 5 + 0.5).toFixed(1)} MB</div>
            `;

            row.addEventListener('mouseenter', () => row.style.backgroundColor = 'rgba(255,255,255,0.05)');
            row.addEventListener('mouseleave', () => row.style.backgroundColor = '');

            // Right-click context menu
            row.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                showAppContextMenu(e.clientX, e.clientY, app, parent);
            });

            // Double click to open
            row.addEventListener('dblclick', () => app.launch());

            listContainer.appendChild(row);
        });

        if (apps.length === 0) {
            listContainer.appendChild(stateElement({ icon: 'hgi-stroke hgi-grid-view', title: 'No installed apps',
                detail: 'Applications will appear here when installed.' }));
        }

        parent.appendChild(listContainer);
    }

    // ── App Context Menu ──────────────────────────────────────────────────────
    let _appCtxMenu = null;
    function showAppContextMenu(x, y, app, parent) {
        gosShowContextMenu(x, y, [
            { label: 'Open', icon: 'hgi-stroke hgi-arrow-up-right-01', action: () => app.launch() },
            { type: 'sep' },
            {
                label: 'Uninstall',
                icon: 'hgi-stroke hgi-delete-02',
                color: 'danger',
                action: () => {
                    wm.messageBox('Uninstall Application', `"${app.name}" will be uninstalled. Continue?`, {
                        buttons: 'yesno',
                        icon: 'hgi-stroke hgi-alert-02',
                        onYes: () => {
                            AppRegistry.unregister(app.id);


                            renderSection('apps');
                        }
                    });
                }
            }
        ]);
    }

    navItems.forEach(nav => {
        const item = document.createElement('div');
        item.className = 'gos-cp-nav-item';
        item.dataset.id = nav.id;
        item.innerHTML = `<i class="${nav.icon}"></i><span>${nav.label}</span>`;

        // Add tilt/ripple to sidebar items too (tile styling)
        Widgets.registerTileEffect(item);

        item.onclick = () => renderSection(nav.id);
        sidebar.appendChild(item);
    });

    body.append(sidebar, mainContent);
    container.appendChild(body);

    wm.createWindow('Control Panel', container, {
        width: 750,
        height: 500,
        icon: 'hgi-stroke hgi-settings-02',
        appId: 'controlpanel'
    });

    renderSection('personalization');
}

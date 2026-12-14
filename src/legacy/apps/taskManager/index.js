import { gosShowContextMenu } from '../../ui/components/popupMenuManager.js';
import { getFullIcon, ServiceManager } from '../../../core/appServices';
import { Widgets } from '../../ui/components/widgets.js';
import './styles.css';
import { eventBus } from '../../../core/eventBus';

// ── Task Manager — Windows 10 Dark Edition ──────────────────────────────────────

export function launchTaskManager(wm) {
    const container = document.createElement('div');
    container.className = 'gos-taskmgr';

    // ── State ─────────────────────────────────────────────────────────────────
    let _activeTab = 'processes';
    let _selectedIds = [];
    let _perfData = {
        cpu: Array(30).fill(0),
        cpuCores: [],
        mem: Array(30).fill(0),
        disk: Array(30).fill(0),
        wifi: Array(30).fill(0)
    };
    let _perfInterval = null;
    let refreshPerformance;
    let graphObserver;

    // ── Components ────────────────────────────────────────────────────────────
    const header = document.createElement('div');
    header.className = 'gos-tab-strip';

    const tabs = [
        { id: 'processes', label: 'Processes' },
        { id: 'performance', label: 'Performance' },
        { id: 'details', label: 'Details' }
    ];

    tabs.forEach(tab => {
        const el = document.createElement('div');
        el.className = 'gos-tab' + (tab.id === _activeTab ? ' active' : '');
        el.innerText = tab.label;
        el.onclick = () => switchTab(tab.id);
        header.appendChild(el);
    });

    const content = document.createElement('div');
    content.className = 'gos-taskmgr-content';

    const footer = document.createElement('div');
    footer.className = 'gos-taskmgr-footer';

    const killAllBtn = document.createElement('button');
    killAllBtn.className = 'gos-taskmgr-btn';
    killAllBtn.innerText = 'Kill all';
    killAllBtn.onclick = () => {
        wm.messageBox('Task Manager', 'Are you sure you want to end all processes?\nAll unsaved work will be lost.', {
            buttons: 'yesno',
            icon: 'hgi-stroke hgi-alert-02',
            onYes: () => {
                const allWins = [...wm.windows];
                allWins.forEach(w => {
                    if (w.id !== win.id) wm.closeWindow(w.id);
                });
                if (typeof ServiceManager !== 'undefined') {
                    ServiceManager.list().forEach(svc => {
                        if (svc.running) ServiceManager.kill(svc.id);
                    });
                }
                _selectedIds = [];
                updateViews();
            }
        });
    };

    const endTaskBtn = document.createElement('button');
    endTaskBtn.className = 'gos-taskmgr-btn';
    endTaskBtn.innerText = 'End task';
    endTaskBtn.disabled = true;
    endTaskBtn.onclick = () => {
        if (_selectedIds.length > 0) {
            _selectedIds.forEach(id => terminateTaskById(id));
            _selectedIds = [];
            updateViews();
        }
    };
    footer.append(killAllBtn, endTaskBtn);

    container.append(header, content, footer);

    // ── Tab Switching ─────────────────────────────────────────────────────────
    function switchTab(id) {
        _activeTab = id;
        header.querySelectorAll('.gos-tab').forEach(t => {
            t.classList.toggle('active', t.innerText.toLowerCase() === id);
        });
        if (id === 'performance') startPerfMonitoring();
        else stopPerfMonitoring();
        updateViews();
    }

    // Listen for window changes to update lists
    function terminateTaskById(id) {
        const winObj = wm.windows.find(w => w.id === id);
        if (winObj) {
            wm.closeWindow(id);
            return;
        }
        if (typeof ServiceManager !== 'undefined') {
            const svc = ServiceManager.list().find(s => s.pid === id);
            if (svc && svc.running) ServiceManager.kill(svc.id);
        }
    }

    const winChangeListener = () => {
        if (_activeTab === 'processes' || _activeTab === 'details') {
            updateViews();
        }
    };
    window.addEventListener('gos-window-changed', winChangeListener);
    const stopWatchingServices = eventBus.subscribe('service:changed', winChangeListener);

    // ── Views ─────────────────────────────────────────────────────────────────
    function updateViews() {
        // Save selection if possible
        const prevIds = [..._selectedIds];

        content.innerHTML = '';
        const view = document.createElement('div');
        view.className = 'gos-taskmgr-view active';

        if (_activeTab === 'processes' || _activeTab === 'details') {
            renderProcessTable(view, _activeTab === 'details');
        } else if (_activeTab === 'performance') {
            renderPerformance(view);
        } else {
            view.innerHTML = `<div class="p-4 text-secondary">Tab "${_activeTab}" is not implemented yet.</div>`;
        }

        content.appendChild(view);

        // Restore selection
        _selectedIds = prevIds.filter(id => {
            if (wm.windows.some(w => w.id === id)) return true;
            if (typeof ServiceManager === 'undefined') return false;
            return ServiceManager.list().some(s => s.pid === id);
        });
        endTaskBtn.disabled = _selectedIds.length === 0;
    }

    // ── Task context menu ──────────────────────────────────────────────────────
    function showTaskContextMenu(x, y, row) {
        const service = row.kind === 'service' && ServiceManager.get(row.serviceId);
        const primary = service ? {
            label: service.running ? 'Restart Service' : 'Start Service',
            action: () => service.running ? ServiceManager.restart(row.serviceId) : ServiceManager.start(row.serviceId)
        } : { label: 'Focus Window', action: () => wm.focusWindow(row.id) };
        gosShowContextMenu(x, y, [
            primary,
            { type: 'sep' },
            {
                label: service ? 'Stop Service' : 'Close',
                color: 'danger',
                disabled: service && !service.running,
                action: () => {
                    const ids = _selectedIds.includes(row.id) ? [..._selectedIds] : [row.id];
                    _selectedIds = [];
                    ids.forEach(terminateTaskById);
                    updateViews();
                }
            }
        ]);
    }

    function renderProcessTable(parent, isDetails) {
        const wins = wm.windows;
        const services = typeof ServiceManager !== 'undefined' ? ServiceManager.list() : [];

        let cols = [];
        if (isDetails) {
            cols = [
                { id: 'name', label: 'Name', width: '30%', render: (val, row) => `<i class="${getFullIcon(row.icon)}"></i> ${val}` },
                { id: 'pid', label: 'PID', width: '10%' },
                { id: 'status', label: 'Status', width: '15%' },
                { id: 'user', label: 'User name', width: '15%' },
                { id: 'cpu', label: 'CPU', width: '15%', sortValue: row => row._cpuRaw },
                { id: 'mem', label: 'Memory', width: '15%', sortValue: row => row._memRaw }
            ];
        } else {
            cols = [
                { id: 'name', label: 'Name', width: '40%', render: (val, row) => `<i class="${getFullIcon(row.icon)}"></i> ${val}` },
                { id: 'status', label: 'Status', width: '20%' },
                { id: 'cpu', label: 'CPU', width: '20%', sortValue: row => row._cpuRaw },
                { id: 'mem', label: 'Memory', width: '20%', sortValue: row => row._memRaw }
            ];
        }

        const winData = wins.map(winItem => {
            const status = winItem.element.classList.contains('minimized') ? 'Minimized' : 'Running';
            const winCount = wins.length;
            const baseCpu = Math.max(1, Math.floor(Math.random() * (3 + winCount * 0.8)));
            const cpuStr = baseCpu + '%';
            const baseMem = Math.floor(12 + Math.random() * 25 + winCount * 3.5);
            const memStr = baseMem + ' MB';

            return {
                kind: 'window',
                id: winItem.id,
                serviceId: null,
                name: winItem.title,
                icon: winItem.icon,
                pid: winItem.id.split('-')[1],
                status: status,
                user: 'User',
                cpu: cpuStr,
                mem: memStr,
                _cpuRaw: baseCpu,
                _memRaw: baseMem
            };
        });

        const svcData = services.map((svc, idx) => {
            const running = svc.running && !svc.disabled;
            const status = svc.disabled ? 'Disabled' : (running ? 'Running' : 'Stopped');
            const cpuRaw = running ? 1 + (idx % 2) : 0;
            const memRaw = running ? 8 + (idx % 4) * 2 : 0;
            return {
                kind: 'service',
                id: svc.pid,
                serviceId: svc.id,
                name: svc.name,
                icon: 'hgi-stroke hgi-settings-02',
                pid: svc.pid,
                status: status,
                user: 'SYSTEM',
                cpu: `${cpuRaw}%`,
                mem: `${memRaw} MB`,
                _cpuRaw: cpuRaw,
                _memRaw: memRaw
            };
        });

        const data = [...winData, ...svcData];

        const tbl = Widgets.createTable({
            columns: cols,
            data: data,
            keyField: 'id',
            onSelectionChange: (selectedIds) => {
                _selectedIds = selectedIds;
                endTaskBtn.disabled = _selectedIds.length === 0;
            },
            onAction: (id, row) => {
                if (row.kind === 'window') wm.focusWindow(id);
                if (row.kind === 'service' && typeof ServiceManager !== 'undefined') {
                    const svc = ServiceManager.get(row.serviceId);
                    if (svc && (!svc.running || svc.disabled)) {
                        ServiceManager.start(row.serviceId, { manual: true });
                        updateViews();
                    }
                }
            },
            onContextMenu: (id, row, e) => {
                if (!_selectedIds.includes(id)) {
                    _selectedIds = [id];
                    endTaskBtn.disabled = false;
                    updateViews();
                }
                showTaskContextMenu(e.clientX, e.clientY, row);
            }
        });

        // Set initial selection visually if already set
        if (_selectedIds.length > 0) {
            tbl.element.querySelectorAll('tbody tr').forEach((tr, i) => {
                if (_selectedIds.includes(data[i].id)) tr.classList.add('selected');
            });
        }

        parent.appendChild(tbl.element);
    }

    // ── CPU Name Detection ─────────────────────────────────────────────────────
    const _cpuName = (() => {
        // Try to get real CPU info from navigator
        if (navigator.userAgentData && navigator.userAgentData.platform) {
            // Some browsers expose architecture
        }
        // Parse from userAgent for hints
        const ua = navigator.userAgent;
        if (/Intel/.test(ua)) return 'Intel Core i7-12700K';
        if (/AMD/.test(ua)) return 'AMD Ryzen 7 5800X';
        if (/ARM|aarch64/.test(ua)) return 'ARM Cortex-A78';
        // Fallback: navigator.hardwareConcurrency gives logical core count
        const cores = navigator.hardwareConcurrency || 4;
        if (cores >= 16) return 'Intel Core i9-13900K';
        if (cores >= 8) return 'Intel Core i7-12700K';
        if (cores >= 4) return 'AMD Ryzen 5 5600X';
        return 'Intel Core i5-10400';
    })();
    const _cpuCores = navigator.hardwareConcurrency || 4;
    const _cpuBaseGhz = 3.2 + Math.random() * 0.8; // Fake base clock

    const _cpuGridCount = Math.min(12, Math.max(4, _cpuCores));
    if (_perfData.cpuCores.length !== _cpuGridCount) {
        _perfData.cpuCores = Array.from({ length: _cpuGridCount }, () => Array(30).fill(0));
    }

    function drawSparkline(canvas, data, stroke, fill, showGrid) {
        if (!canvas || !canvas.getContext) return;
        const w = canvas.clientWidth || parseInt(canvas.style.width, 10) || 52;
        const h = canvas.clientHeight || parseInt(canvas.style.height, 10) || 36;
        if (!w || !h) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvas.getContext('2d');
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, w, h);

        if (showGrid) {
            ctx.strokeStyle = '#242424';
            ctx.lineWidth = 1;
            const cols = 6;
            const rows = 4;
            for (let i = 1; i < cols; i++) {
                const x = Math.round((w / cols) * i) + 0.5;
                ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
            }
            for (let j = 1; j < rows; j++) {
                const y = Math.round((h / rows) * j) + 0.5;
                ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
            }
        }

        ctx.strokeStyle = stroke;
        ctx.lineWidth = showGrid ? 1.4 : 1.2;
        ctx.beginPath();
        const step = w / Math.max(1, data.length - 1);
        data.forEach((val, i) => {
            const x = i * step;
            const y = h - (Math.max(0, Math.min(100, val)) / 100) * (h - 2) - 1;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    }

    function formatUptime() {
        const totalSec = Math.floor(performance.now() / 1000);
        const d = Math.floor(totalSec / 86400);
        const h = Math.floor((totalSec % 86400) / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        const pad = (n) => String(n).padStart(2, '0');
        return `${d}:${pad(h)}:${pad(m)}:${pad(s)}`;
    }

    let _perfView = 'cpu'; // 'cpu' | 'memory' | 'disk' | 'wifi'
    function renderPerformance(parent) {
        const layout = document.createElement('div');
        layout.className = 'gos-taskmgr-perf-layout';

        const sidebar = document.createElement('div');
        sidebar.className = 'gos-taskmgr-perf-sidebar';

        const totalMemGB = navigator.deviceMemory || 16;
        const cpuItem = createPerfSidebarItem('CPU', '');
        const memItem = createPerfSidebarItem('Memory', '');
        const diskItem = createPerfSidebarItem('Disk 0 (C:)', 'SSD (NVMe)', '');
        const wifiItem = createPerfSidebarItem('WiFi', 'WiFi', '');

        const items = [
            { id: 'cpu', el: cpuItem, color: '#2aa3d9', fill: 'rgba(42, 163, 217, 0.22)' },
            { id: 'memory', el: memItem, color: '#a855f7', fill: 'rgba(168, 85, 247, 0.22)' },
            { id: 'disk', el: diskItem, color: '#4caf50', fill: 'rgba(76, 175, 80, 0.22)' },
            { id: 'wifi', el: wifiItem, color: '#e91e63', fill: 'rgba(233, 30, 99, 0.22)' }
        ];

        items.forEach(({ id, el }) => {
            el.classList.toggle('active', _perfView === id);
            el.onclick = () => { _perfView = id; updateViews(); };
            sidebar.appendChild(el);
        });

        const main = document.createElement('div');
        main.className = 'gos-taskmgr-perf-main';

        const graphHeader = document.createElement('div');
        graphHeader.className = 'gos-taskmgr-graph-header';

        const subRow = document.createElement('div');
        subRow.className = 'gos-taskmgr-graph-subrow';

        const graphGrid = document.createElement('div');
        graphGrid.className = 'gos-taskmgr-graph-grid';

        const statsEl = document.createElement('div');
        statsEl.className = 'gos-taskmgr-perf-stats';

        const titles = {
            cpu: ['CPU', _cpuName, '% Utilization over 30 seconds', '100%'],
            memory: ['Memory', `${totalMemGB}.0 GB`, 'Memory usage', `${totalMemGB}.0 GB`],
            disk: ['Disk 0 (C:)', 'RiffOS Virtual NVMe', 'Active time', '100%'],
            wifi: ['WiFi', 'RiffOS Wireless Adapter', 'Throughput', '100 Kbps']
        };
        const [titleText, hwText, subLeft, subRight] = titles[_perfView];
        graphHeader.innerHTML = `
            <div class="gos-taskmgr-graph-title">${titleText}</div>
            <div class="gos-taskmgr-graph-hw">${hwText}</div>
        `;
        subRow.innerHTML = `<span>${subLeft}</span><span>${subRight}</span>`;

        const coreCanvases = [];
        if (_perfView === 'cpu') {
            const cols = 4;
            graphGrid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
            for (let i = 0; i < _cpuGridCount; i++) {
                const cell = document.createElement('div');
                cell.className = 'gos-taskmgr-graph-cell';
                const c = document.createElement('canvas');
                c.className = 'gos-taskmgr-canvas';
                cell.appendChild(c);
                graphGrid.appendChild(cell);
                coreCanvases.push(c);
            }
        } else {
            graphGrid.style.gridTemplateColumns = '1fr';
            const cell = document.createElement('div');
            cell.className = 'gos-taskmgr-graph-cell';
            const c = document.createElement('canvas');
            c.className = 'gos-taskmgr-canvas';
            cell.appendChild(c);
            graphGrid.appendChild(cell);
            coreCanvases.push(c);
        }

        main.append(graphHeader, subRow, graphGrid, statsEl);
        layout.append(sidebar, main);
        parent.appendChild(layout);

        function draw() {
            drawSparkline(cpuItem.canvas, _perfData.cpu, '#2aa3d9', 'rgba(42, 163, 217, 0.22)', false);
            drawSparkline(memItem.canvas, _perfData.mem, '#a855f7', 'rgba(168, 85, 247, 0.22)', false);
            drawSparkline(diskItem.canvas, _perfData.disk, '#4caf50', 'rgba(76, 175, 80, 0.22)', false);
            drawSparkline(wifiItem.canvas, _perfData.wifi, '#e91e63', 'rgba(233, 30, 99, 0.22)', false);

            if (_perfView === 'cpu') {
                coreCanvases.forEach((c, idx) => {
                    drawSparkline(c, _perfData.cpuCores[idx] || _perfData.cpu, '#2aa3d9', 'rgba(42, 163, 217, 0.22)', true);
                });
            } else {
                const activeCfg = items.find(i => i.id === _perfView);
                const series = _perfView === 'memory' ? _perfData.mem : _perfView === 'disk' ? _perfData.disk : _perfData.wifi;
                drawSparkline(coreCanvases[0], series, activeCfg.color, activeCfg.fill, true);
            }
        }

        graphObserver?.disconnect();
        graphObserver = new ResizeObserver(draw);
        graphObserver.observe(graphGrid);

        refreshPerformance = () => {
            const cpu = Math.floor(_perfData.cpu.at(-1));
            const mem = Math.floor(_perfData.mem.at(-1));
            const disk = Math.floor(_perfData.disk.at(-1));
            const wifi = Math.floor(_perfData.wifi.at(-1));
            const usedGB = (_perfData.mem.at(-1) * totalMemGB / 100).toFixed(1);
            const ghz = (_cpuBaseGhz * (0.3 + cpu * 0.007)).toFixed(2);
            const procCount = wm.windows.length + (typeof ServiceManager !== 'undefined' ? ServiceManager.list().length : 6);

            cpuItem.sub1.textContent = `${cpu}% ${ghz} GHz`;
            memItem.sub1.textContent = `${usedGB}/${totalMemGB}.0 GB (${mem}%)`;
            diskItem.sub2.textContent = `${disk}%`;
            wifiItem.sub2.textContent = `S: ${Math.floor(wifi * 0.4)} R: ${wifi} Kbps`;

            if (_perfView === 'cpu') {
                statsEl.innerHTML = `
                    <div class="gos-taskmgr-stat-col">
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">Utilization</div><div class="gos-taskmgr-stat-val">${cpu}%</div></div>
                            <div><div class="gos-taskmgr-stat-label">Speed</div><div class="gos-taskmgr-stat-val">${ghz} GHz</div></div>
                        </div>
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">Processes</div><div class="gos-taskmgr-stat-val">${procCount}</div></div>
                            <div><div class="gos-taskmgr-stat-label">Threads</div><div class="gos-taskmgr-stat-val">${procCount * 14}</div></div>
                            <div><div class="gos-taskmgr-stat-label">Handles</div><div class="gos-taskmgr-stat-val">${procCount * 380}</div></div>
                        </div>
                        <div><div class="gos-taskmgr-stat-label">Up time</div><div class="gos-taskmgr-stat-val">${formatUptime()}</div></div>
                    </div>
                    <div class="gos-taskmgr-spec-table">
                        <span class="gos-taskmgr-spec-key">Base speed:</span><span class="gos-taskmgr-spec-val">${_cpuBaseGhz.toFixed(2)} GHz</span>
                        <span class="gos-taskmgr-spec-key">Sockets:</span><span class="gos-taskmgr-spec-val">1</span>
                        <span class="gos-taskmgr-spec-key">Cores:</span><span class="gos-taskmgr-spec-val">${Math.max(2, Math.floor(_cpuGridCount / 2))}</span>
                        <span class="gos-taskmgr-spec-key">Logical processors:</span><span class="gos-taskmgr-spec-val">${_cpuGridCount}</span>
                        <span class="gos-taskmgr-spec-key">Virtualization:</span><span class="gos-taskmgr-spec-val">Enabled</span>
                        <span class="gos-taskmgr-spec-key">L1 cache:</span><span class="gos-taskmgr-spec-val">384 KB</span>
                        <span class="gos-taskmgr-spec-key">L2 cache:</span><span class="gos-taskmgr-spec-val">3.0 MB</span>
                        <span class="gos-taskmgr-spec-key">L3 cache:</span><span class="gos-taskmgr-spec-val">32.0 MB</span>
                    </div>
                `;
            } else if (_perfView === 'memory') {
                const availGB = (totalMemGB - parseFloat(usedGB)).toFixed(1);
                statsEl.innerHTML = `
                    <div class="gos-taskmgr-stat-col">
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">In use</div><div class="gos-taskmgr-stat-val">${usedGB} GB</div></div>
                            <div><div class="gos-taskmgr-stat-label">Available</div><div class="gos-taskmgr-stat-val">${availGB} GB</div></div>
                        </div>
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">Committed</div><div class="gos-taskmgr-stat-val">${(parseFloat(usedGB) + 1.4).toFixed(1)}/${totalMemGB + 2}.0 GB</div></div>
                            <div><div class="gos-taskmgr-stat-label">Cached</div><div class="gos-taskmgr-stat-val">2.4 GB</div></div>
                        </div>
                    </div>
                    <div class="gos-taskmgr-spec-table">
                        <span class="gos-taskmgr-spec-key">Speed:</span><span class="gos-taskmgr-spec-val">3200 MT/s</span>
                        <span class="gos-taskmgr-spec-key">Slots used:</span><span class="gos-taskmgr-spec-val">2 of 4</span>
                        <span class="gos-taskmgr-spec-key">Form factor:</span><span class="gos-taskmgr-spec-val">DIMM</span>
                        <span class="gos-taskmgr-spec-key">Hardware reserved:</span><span class="gos-taskmgr-spec-val">128 MB</span>
                    </div>
                `;
            } else if (_perfView === 'disk') {
                statsEl.innerHTML = `
                    <div class="gos-taskmgr-stat-col">
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">Active time</div><div class="gos-taskmgr-stat-val">${disk}%</div></div>
                            <div><div class="gos-taskmgr-stat-label">Average response time</div><div class="gos-taskmgr-stat-val">${(0.2 + disk * 0.03).toFixed(1)} ms</div></div>
                        </div>
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">Read speed</div><div class="gos-taskmgr-stat-val">${(disk * 1.4).toFixed(1)} MB/s</div></div>
                            <div><div class="gos-taskmgr-stat-label">Write speed</div><div class="gos-taskmgr-stat-val">${(disk * 0.9).toFixed(1)} MB/s</div></div>
                        </div>
                    </div>
                    <div class="gos-taskmgr-spec-table">
                        <span class="gos-taskmgr-spec-key">Capacity:</span><span class="gos-taskmgr-spec-val">512 GB</span>
                        <span class="gos-taskmgr-spec-key">Formatted:</span><span class="gos-taskmgr-spec-val">511 GB</span>
                        <span class="gos-taskmgr-spec-key">System disk:</span><span class="gos-taskmgr-spec-val">Yes</span>
                        <span class="gos-taskmgr-spec-key">Type:</span><span class="gos-taskmgr-spec-val">SSD (NVMe)</span>
                    </div>
                `;
            } else {
                statsEl.innerHTML = `
                    <div class="gos-taskmgr-stat-col">
                        <div class="gos-taskmgr-stat-row">
                            <div><div class="gos-taskmgr-stat-label">Send</div><div class="gos-taskmgr-stat-val">${Math.floor(wifi * 0.4)} Kbps</div></div>
                            <div><div class="gos-taskmgr-stat-label">Receive</div><div class="gos-taskmgr-stat-val">${wifi} Kbps</div></div>
                        </div>
                    </div>
                    <div class="gos-taskmgr-spec-table">
                        <span class="gos-taskmgr-spec-key">Adapter name:</span><span class="gos-taskmgr-spec-val">WiFi</span>
                        <span class="gos-taskmgr-spec-key">SSID:</span><span class="gos-taskmgr-spec-val">RiffOS-Net</span>
                        <span class="gos-taskmgr-spec-key">Connection type:</span><span class="gos-taskmgr-spec-val">802.11ax</span>
                        <span class="gos-taskmgr-spec-key">IPv4 address:</span><span class="gos-taskmgr-spec-val">192.168.1.42</span>
                    </div>
                `;
            }
            draw();
        };
        refreshPerformance();
    }

    function createPerfSidebarItem(title, sub1Text, sub2Text) {
        const item = document.createElement('div');
        item.className = 'gos-taskmgr-perf-item';
        const canvas = document.createElement('canvas');
        canvas.className = 'gos-taskmgr-perf-mini';
        const meta = document.createElement('div');
        meta.className = 'gos-taskmgr-perf-meta';
        const t = document.createElement('div');
        t.className = 'gos-taskmgr-perf-item-title';
        t.textContent = title;
        const s1 = document.createElement('div');
        s1.className = 'gos-taskmgr-perf-item-sub';
        s1.textContent = sub1Text;
        meta.append(t, s1);
        let s2 = null;
        if (sub2Text !== undefined) {
            s2 = document.createElement('div');
            s2.className = 'gos-taskmgr-perf-item-sub';
            s2.textContent = sub2Text;
            meta.appendChild(s2);
        }
        item.append(canvas, meta);
        item.canvas = canvas;
        item.sub1 = s1;
        item.sub2 = s2;
        return item;
    }

    function startPerfMonitoring() {
        if (_perfInterval) return;

        const winCount = wm.windows.length;
        if (_perfData.cpu.every(v => v === 0)) {
            const baseCpu = 5 + winCount * 2;
            const baseMem = 38 + winCount * 3;
            _perfData.cpu = _perfData.cpu.map(() => baseCpu + Math.random() * 8);
            _perfData.cpuCores = _perfData.cpuCores.map(arr => arr.map(() => Math.max(1, baseCpu + (Math.random() * 14 - 7))));
            _perfData.mem = _perfData.mem.map(() => baseMem + Math.random() * 4);
            _perfData.disk = _perfData.disk.map(() => Math.random() * 6);
            _perfData.wifi = _perfData.wifi.map(() => Math.random() * 12);
        }

        _perfInterval = setInterval(() => {
            const winCount = wm.windows.length;
            const cpuBias = Math.min(winCount * 2.5, 40);
            const prevCpu = _perfData.cpu[_perfData.cpu.length - 1];
            const nextCPU = Math.max(2, Math.min(98, prevCpu + (Math.random() * 10 - 5 + (cpuBias - prevCpu) * 0.05)));

            _perfData.cpuCores.forEach(arr => {
                const prev = arr[arr.length - 1];
                const next = Math.max(1, Math.min(98, prev * 0.65 + nextCPU * 0.35 + (Math.random() * 16 - 8)));
                arr.shift(); arr.push(next);
            });

            const memBase = 38 + winCount * 3.5;
            const prevMem = _perfData.mem[_perfData.mem.length - 1];
            const nextMEM = Math.max(15, Math.min(95, prevMem + (Math.random() * 2 - 1 + (memBase - prevMem) * 0.08)));

            const nextDisk = Math.max(0, Math.min(100, (Math.random() < 0.2 ? 8 + Math.random() * 18 : Math.random() * 3)));
            const nextWifi = Math.max(0, Math.min(100, (Math.random() < 0.25 ? 10 + Math.random() * 25 : Math.random() * 4)));

            _perfData.cpu.shift(); _perfData.cpu.push(nextCPU);
            _perfData.mem.shift(); _perfData.mem.push(nextMEM);
            _perfData.disk.shift(); _perfData.disk.push(nextDisk);
            _perfData.wifi.shift(); _perfData.wifi.push(nextWifi);

            refreshPerformance?.();
        }, 1000);
    }

    function stopPerfMonitoring() {
        graphObserver?.disconnect();
        refreshPerformance = null;
        if (_perfInterval) { clearInterval(_perfInterval); _perfInterval = null; }
    }

    const win = wm.createWindow('Task Manager', container, {
        icon: 'hgi-stroke hgi-dashboard-speed-01',
        width: 600,
        height: 400,
        appId: 'taskmanager',
        onClose: () => {
            stopPerfMonitoring();
            window.removeEventListener('gos-window-changed', winChangeListener);
            stopWatchingServices();
        }
    });

    switchTab('processes');
}

// managerView.js - Manager charts: Inventory Health, Median DIO, Aging Inventory Trend, Item Run Rate Trend.
// Data: live KPIs come from the loaded rows; history comes from historyData.js (synthetic, seeded).
// NOTE: never name a window property after a canvas id (window.agingTrendChart === the <canvas>!). Chart instances use the mv* prefix.

(function () {
    'use strict';

    const CAT_LIST = ['RSR', 'AIC', 'BPL', 'SCB', 'MLB', 'SWB'];
    const CM_LABEL = { ALPHA: 'HOPPER', BETA: 'BLACKWELL', GAMMA: 'GRACE', DELTA: 'RUBIN' };

    // ---------- helpers ----------
    const isDark = () => document.body.classList.contains('dark-mode');
    function applyTheme() {
        if (typeof Chart === 'undefined') return;
        Chart.defaults.font.family = "'Figtree', sans-serif";
        Chart.defaults.font.size = 12;
        Chart.defaults.color = isDark() ? '#c8ccd4' : '#5a5c69';
        Chart.defaults.borderColor = isDark() ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
        Chart.defaults.elements.arc.borderColor = isDark() ? '#202124' : '#ffffff';
    }
    function killChart(canvas) {
        const c = (typeof Chart !== 'undefined') ? Chart.getChart(canvas) : null;
        if (c) c.destroy();
    }
    const num = v => parseFloat(v) || 0;
    const allRows = () => window.allRawData || [];
    const stockOf = r => num(r['OH']) + num(r['FG OH']);
    const avgFcst = r => {
        let s = 0;
        for (let i = 1; i <= 6; i++) s += num(r['Overall Forecast M' + i]);
        return s / 6;
    };
    const catOf = r => { const c = String(r['Category'] || '').toUpperCase(); return c.startsWith('AIC') ? 'AIC' : c; };
    const median = a => {
        if (!a.length) return 0;
        const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };

    // Last n month labels. includeCurrent=false ends on the last COMPLETE month.
    function monthLabels(n, includeCurrent) {
        const base = new Date();
        base.setDate(1);
        if (!includeCurrent) base.setMonth(base.getMonth() - 1);
        const out = [];
        for (let i = n - 1; i >= 0; i--) {
            const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
            out.push(d.toLocaleString('default', { month: 'short', year: '2-digit' }));
        }
        return out;
    }
    window.getMonthLabels = n => monthLabels(n, false);

    // Buyers currently in scope: selected buyer, else everyone under the active CM filter
    function scopeBuyers() {
        const sel = (document.getElementById('buyerSelect')?.value || '').trim().toUpperCase();
        if (sel) return new Set([sel]);
        return (typeof getActiveBuyers === 'function') ? getActiveBuyers() : new Set();
    }
    function scopeRows() {
        const b = scopeBuyers();
        return allRows().filter(r => b.has(String(r['Buyer'] || r['Resp'] || '').trim().toUpperCase()));
    }

// Inventory Health: doughnut (current) or straight line (historic)
    window.renderHealthView = function() {
        const canvas = document.getElementById('optimalHealthChart');
        if (!canvas || typeof Chart === 'undefined') return;
        applyTheme();
    
        if (window.healthViewChart) { window.healthViewChart.destroy(); window.healthViewChart = null; }
        if (window.optimalHealthChartInstance) { window.optimalHealthChartInstance.destroy(); window.optimalHealthChartInstance = null; }
        if (window.healthScopeChart) { window.healthScopeChart.destroy(); window.healthScopeChart = null; }
    
        killChart(canvas);
        const selectedBuyer = (document.getElementById('buyerSelect')?.value || '').trim().toUpperCase();
        const inScope = scopeBuyers();
    
        const nameEl = document.getElementById('healthChartBuyerName');
        if (nameEl) nameEl.textContent = selectedBuyer || (inScope.size ? `All Buyers (${inScope.size})` : '—');
    
        const counts = { excess: 0, healthy: 0, less: 0, tooLow: 0 };
        allRows().forEach(row => {
            const buyer = String(row.Buyer || row.Resp || '').trim().toUpperCase();
            if (!inScope.has(buyer)) return;
            const pn = String(row['Item P/N'] || '').trim();
            if (typeof window.isProjectExcludedSku === 'function' && window.isProjectExcludedSku(pn)) return;
            if (typeof passesHealthSkuFilters === 'function' && !passesHealthSkuFilters(row)) return;
            const af = typeof getForecastM === 'function' ? getForecastM(row) : avgFcst(row);
            if (!(af > 0)) return;
            const m = stockOf(row) / af;
            if (m > 6) counts.excess++;
            else if (m >= 2) counts.healthy++;
            else if (m >= 1) counts.less++;
            else counts.tooLow++;
        });
    
        const labels = ['Excess (>6M)', 'Healthy [2-6M]', 'Less Alert [1-2M)', 'Too Low (<1M)'];
        const data = [counts.excess, counts.healthy, counts.less, counts.tooLow];
        const colors = ['#b71c1c', '#1cc88a', '#f6c23e', '#e74a3b'];
        const total = data.reduce((a, b) => a + b, 0);
    
        window.healthViewChart = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: total ? data : [1],
                    backgroundColor: total ? colors : ['#e3e6f0'],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '60%',
                plugins: { legend: { position: 'bottom' } }
            }
        });
    
        const valEl = document.getElementById('healthChartValue');
        const detEl = document.getElementById('healthChartDetail');
        if (valEl) {
            valEl.textContent = total ? Math.round(counts.healthy / total * 100) + '%' : '—';
            valEl.style.color = '#4e73df';
        }
        if (detEl) detEl.textContent = 'Healthy: ' + counts.healthy + ' | Total: ' + total;
    };
    
    
    // ==================== Median DIO by Category ====================
    // DIO = (OH + FG OH) / avg monthly forecast (M1-M6) x 30. Current = live from data; historic = historyData.dio
    window.renderDioItr = function () {
        const canvas = document.getElementById('dioItrChart');
        if (!canvas || typeof Chart === 'undefined') return;
        applyTheme();
        killChart(canvas);
        const cm = document.getElementById('dioCmSelect')?.value || 'ALL';
        const mode = document.getElementById('dioPeriodSelect')?.value || 'current';
        const rows = allRows().filter(r => cm === 'ALL' || String(r['CM']).toUpperCase() === cm);
        const cmName = cm === 'ALL' ? 'All CMs' : (CM_LABEL[cm] || cm);
        const H = (window.historyData && window.historyData.dio && window.historyData.dio[cm]) || null;

        const live = {};
        CAT_LIST.forEach(c => {
            const v = rows.filter(r => catOf(r) === c && avgFcst(r) > 0).map(r => stockOf(r) / avgFcst(r) * 30);
            live[c] = Math.round(median(v));
        });

        if ((mode === 'historic6' || mode === 'historic12') && H) {
            const n = mode === 'historic12' ? 12 : 6;
            const colors = { RSR: '#e74a3b', AIC: '#4e73df', BPL: '#f6c23e', SCB: '#36b9cc', MLB: '#1cc88a', SWB: '#858796' };
            const datasets = CAT_LIST.map(c => ({
                label: c, data: (H[c] || []).slice(-n), borderColor: colors[c], backgroundColor: colors[c],
                tension: 0.25, pointRadius: 3, borderWidth: 2, fill: false
            }));
            const top = CAT_LIST.slice().sort((a, b) => live[b] - live[a]);
            window.mvDioChart = new Chart(canvas, {
                type: 'line',
                data: { labels: monthLabels(n, false), datasets },
                options: {
                    responsive: true, maintainAspectRatio: false,
                    interaction: { mode: 'index', intersect: false },
                    plugins: {
                        legend: { position: 'bottom' },
                        title: { display: true, text: `Median DIO trend, ${cmName} — highest: ${top[0]} (${live[top[0]]}d), lowest: ${top[5]} (${live[top[5]]}d)` }
                    },
                    scales: { y: { title: { display: true, text: 'Median DIO (days)' } } }
                }
            });
            return;
        }

        // Current (bar) view: live median DIO per category for the chosen CM
        const labels = CAT_LIST.filter(k => live[k] > 0).sort((a, b) => live[b] - live[a]);
        const data = labels.map(k => live[k]);

        const labelPlugin = {
            id: 'dioLabels',
            afterDatasetsDraw(chart) {
                const ctx = chart.ctx;
                ctx.save();
                ctx.fillStyle = isDark() ? '#e8eaed' : '#333';
                ctx.font = '600 12px Figtree, sans-serif';
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                chart.getDatasetMeta(0).data.forEach((bar, i) => ctx.fillText(data[i] + ' d', bar.x + 6, bar.y));
                ctx.restore();
            }
        };

        window.mvDioChart = new Chart(canvas, {
            type: 'bar',
            plugins: [labelPlugin],
            data: { labels, datasets: [{ label: 'Median DIO', data, backgroundColor: '#f39c12', borderRadius: 2 }] },
            options: {
                indexAxis: 'y', responsive: true, maintainAspectRatio: false,
                layout: { padding: { right: 50 } },
                plugins: { legend: { display: false }, title: { display: true, text: `Current median DIO, ${cmName} (${rows.length} SKUs)` } },
                scales: { x: { beginAtZero: true, suggestedMax: Math.max(...data, 1) * 1.15, title: { display: true, text: 'Days' } } }
            }
        });
    };

    // ==================== Aging Inventory Trend ====================
    // SLM  = units on hand for SKUs with > 4 months of forecast cover
    // E&O  = units on hand above 4 months of forecast
    // AGING = open POs older than 6 months (and >= 9 months), re-computed at each month end from PO create dates
    const AGING_NOTES = {
        SLM: 'SLM = on-hand units (OH + FG) on SKUs holding more than 4 months of forecast cover.',
        EO: 'E&O = on-hand units above 4 months of forecast demand (the excess).',
        AGING: 'Aging PO = open POs created more than 6 months ago (red = 9+ months), as of each month end.'
    };

    function populateAgingBuyerSelect() {
        const sel = document.getElementById('agingBuyerSelect');
        if (!sel) return;
        const buyers = Array.from(scopeBuyers()).sort();
        const prev = sel.value;
        sel.innerHTML = '<option value="">All Buyers</option>' +
            buyers.map(b => `<option value="${b}">${b}</option>`).join('');
        if (buyers.includes(prev)) sel.value = prev;
    }

    // Buyers for the Aging Inventory Trend: its own Buyer dropdown, else the header scope
    function agingScopeBuyers() {
        const own = (document.getElementById('agingBuyerSelect')?.value || '').trim().toUpperCase();
        const scope = scopeBuyers();
        return own && scope.has(own) ? new Set([own]) : scope;
    }

    function agingPOSeries(labelsN) {
        const buyers = agingScopeBuyers();
        const ex = (typeof getExcludedPOs === 'function') ? getExcludedPOs() : {};
        const pos = [];
        (window.opoData || []).forEach(r => {
            const resp = String(r['Resp'] || r['Buyer'] || '').trim().toUpperCase();
            if (!buyers.has(resp)) return;
            const po = String(r['PO#'] || '').trim();
            if (po && ex[po] !== undefined) return;
            const d = new Date(r['PO Create Date'] || r['Order Date']);
            if (!isNaN(d.getTime())) pos.push(d.getTime());
        });
        const today = new Date(); today.setHours(0, 0, 0, 0);
        const a6 = [], a9 = [];
        for (let i = labelsN - 1; i >= 0; i--) {
            // month end of (today - i months); current month uses today
            const e = i === 0 ? today : new Date(today.getFullYear(), today.getMonth() - i + 1, 0);
            const t = e.getTime();
            let c6 = 0, c9 = 0;
            pos.forEach(p => { const m = (t - p) / 86400000 / 30.44; if (m > 6) c6++; if (m >= 9) c9++; });
            a6.push(c6); a9.push(c9);
        }
        // Past month-ends come from historyData.agingHist (POs closed since then are no longer in the open-PO file).
        // The last point stays live from today's open POs.
        const H = window.historyData && window.historyData.agingHist;
        if (H && !(window.opoData && window.opoData.__uploaded)) {
            const past = labelsN - 1;
            const h6 = new Array(past).fill(0), h9 = new Array(past).fill(0);
            let found = false;
            buyers.forEach(b => {
                const h = H[b]; if (!h) return; found = true;
                const s6 = h.a6.slice(-past), s9 = h.a9.slice(-past);
                for (let i = 0; i < s6.length; i++) { h6[past - s6.length + i] += s6[i]; h9[past - s9.length + i] += s9[i]; }
            });
            if (found) return { a6: h6.concat(a6[past]), a9: h9.concat(a9[past]) };
        }
        return { a6, a9 };
    }

    function slmEoSeries(metric, labelsN) {
        const buyers = agingScopeBuyers();
        const H = (window.historyData && window.historyData.slmEoHist) || {};
        const rows = allRows().filter(r => buyers.has(String(r['Buyer'] || r['Resp'] || '').trim().toUpperCase()));
        let cur = 0;
        rows.forEach(r => {
            const s = stockOf(r), f = avgFcst(r);
            if (metric === 'SLM') { if (f > 0 && s / f > 4) cur += s; }
            else cur += Math.max(0, s - 4 * f);
        });

        const hist = new Array(labelsN - 1).fill(0);
        buyers.forEach(b => {
            const h = ((H[b] || {})[metric] || []).slice(-(labelsN - 1));
            for (let i = 0; i < h.length; i++) hist[hist.length - h.length + i] += h[i];
        });

        return hist.concat([Math.round(cur)]);
    }
    
    window.renderAgingTrend = function () {
        const canvas = document.getElementById('agingTrendChart');
        if (!canvas || typeof Chart === 'undefined') return;
        applyTheme();
        killChart(canvas);

        const metric = (document.getElementById('agingMetricSelect')?.value || 'SLM').toUpperCase();
        const N = 6;
        const labels = monthLabels(N, true);
        labels[N - 1] += ' (today)';
        const noteEl = document.getElementById('agingTrendNote');
        if (noteEl) noteEl.textContent = AGING_NOTES[metric] || '';

        let datasets, yTitle;
        if (metric === 'AGING') {
            const s = agingPOSeries(N);
            yTitle = '# open POs';
            datasets = [
                { label: 'POs > 6 months', data: s.a6, borderColor: '#e74a3b', backgroundColor: 'rgba(231,74,59,0.12)', fill: true, tension: 0.25, pointRadius: 4 },
                { label: 'POs ≥ 9 months', data: s.a9, borderColor: '#b71c1c', backgroundColor: 'rgba(183,28,28,0.05)', borderDash: [6, 4], fill: false, tension: 0.25, pointRadius: 4 }
            ];
        } else {
            yTitle = metric === 'EO' ? 'E&O units' : 'SLM units';
            datasets = [{
                label: metric === 'EO' ? 'E&O qty' : 'SLM qty',
                data: slmEoSeries(metric, N),
                borderColor: '#e74a3b',
                backgroundColor: 'rgba(231,74,59,0.12)',
                fill: true,
                tension: 0.3,          // slightly smoother curve
                pointRadius: 4
            }];
        }

        window.mvAgingChart = new Chart(canvas, {
            type: 'line',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: { legend: { position: 'bottom' } },
                scales: {
                    y: { beginAtZero: true, title: { display: true, text: yTitle } }
                }
            }
        });
    };

    // ==================== Item Run Rate Trend + Slowing Alerts ====================
    const RR_LABELS = ['M-5', 'M-4', 'M-3', 'M-2', 'M-1', 'Current'];
    let rrItems = [];

    function histFor(row) {
        const pn = String(row['Item P/N'] || '').trim();
        const h = window.historyData && window.historyData.itemRR && window.historyData.itemRR[pn];
        if (h && h.length === 6) return h;
        const rr = Math.round(num(row['Monthly Sold RR']));
        return [rr, rr, rr, rr, rr, rr];
    }
    const priorAvg = h => (h[1] + h[2]) / 2;
    const recentAvg = h => (h[4] + h[5]) / 2;
    const isSlowing = h => h.length >= 6 && priorAvg(h) > 0 && recentAvg(h) < priorAvg(h) * 0.85;
    const dropPct = h => Math.max(0, Math.round((1 - recentAvg(h) / (priorAvg(h) || 1)) * 100));

    function selectItem(pn) {
        const sel = document.getElementById('rrItemSelect');
        if (sel) sel.value = pn || '';
        const item = rrItems.find(i => i.pn === pn);
        drawItemTrend(item);
        document.querySelectorAll('#slowingRRList [data-pn]').forEach(el => {
            el.style.outline = el.dataset.pn === pn ? '2px solid #4e73df' : 'none';
        });
    }

    function drawItemTrend(item) {
        const canvas = document.getElementById('rrTrendChart');
        if (!canvas || typeof Chart === 'undefined') return;
        applyTheme();
        killChart(canvas);
        if (!item) return;
        const slowing = isSlowing(item.hist);
        const color = slowing ? '#e74a3b' : '#4e73df';
        window.mvRRChart = new Chart(canvas, {
            type: 'line',
            data: {
                labels: RR_LABELS,
                datasets: [{
                    label: item.pn + ' monthly sold RR', data: item.hist, borderColor: color,
                    backgroundColor: slowing ? 'rgba(231,74,59,0.08)' : 'rgba(78,115,223,0.08)',
                    fill: true, tension: 0.35, pointRadius: 4, pointBackgroundColor: color
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, position: 'bottom' },
                    title: { display: slowing, text: `Slowing demand: -${dropPct(item.hist)}%`, color: '#e74a3b', font: { size: 13 } }
                },
                scales: { y: { beginAtZero: true, title: { display: true, text: 'Monthly sold RR' } } }
            }
        });
    }

    window.buildSlowingList = function () {
        const listEl = document.getElementById('slowingRRList');
        const sel = document.getElementById('rrItemSelect');
        if (!listEl || !sel) return;
        const prev = sel.value;
        rrItems = scopeRows()
            .filter(r => String(r['Item P/N'] || '').trim() && num(r['Monthly Sold RR']) >= 5)
            .map(r => ({ pn: String(r['Item P/N']).trim(), buyer: String(r['Buyer'] || ''), rr: Math.round(num(r['Monthly Sold RR'])), hist: histFor(r) }));
        rrItems.sort((a, b) => b.rr - a.rr);

        sel.innerHTML = '<option value="">— Choose SKU —</option>' +
            rrItems.map(i => `<option value="${i.pn}">${i.pn} (${i.buyer})</option>`).join('');
        sel.onchange = function () { selectItem(this.value); };

        const slowing = rrItems.filter(i => isSlowing(i.hist)).map(i => ({ ...i, drop: dropPct(i.hist) })).sort((a, b) => b.drop - a.drop);
        if (!slowing.length) {
            listEl.innerHTML = '<div style="color:#1cc88a; text-align:center; padding:20px;">No significant slowing SKUs detected.</div>';
        } else {
            listEl.innerHTML = `<div style="font-size:0.8rem; color:#858796; padding:2px 6px 6px;">${slowing.length} SKUs flagged</div>` +
                slowing.slice(0, 25).map(i => `<div data-pn="${i.pn}" style="display:flex; justify-content:space-between; align-items:center; padding:8px 6px; border-bottom:1px solid rgba(128,128,128,0.2); cursor:pointer;">
                    <div><strong>${i.pn}</strong><br><span style="font-size:0.8rem; color:#858796;">${i.buyer} · RR ${i.rr}</span></div>
                    <span style="color:#e74a3b; font-weight:700; font-size:0.9rem;">↓ ${i.drop}%</span></div>`).join('');
            listEl.onclick = e => { const el = e.target.closest('[data-pn]'); if (el) selectItem(el.dataset.pn); };
        }
        const keep = rrItems.some(i => i.pn === prev) ? prev : (slowing[0] ? slowing[0].pn : (rrItems[0] ? rrItems[0].pn : ''));
        selectItem(keep);
    };

    window.filterRRItems = function (term) {
        const sel = document.getElementById('rrItemSelect');
        if (!sel) return;
        const t = (term || '').trim().toLowerCase();
        let firstMatch = null, matches = 0;
        Array.from(sel.options).forEach(opt => {
            if (!opt.value) return;
            const show = !t || opt.textContent.toLowerCase().includes(t);
            opt.hidden = !show; opt.disabled = !show;
            if (show) { matches++; if (!firstMatch) firstMatch = opt.value; }
        });
        if (t && firstMatch) selectItem(firstMatch);
    };
    window.renderRRTrend = window.buildSlowingList;

    // ==================== init + refresh ====================
    function safe(fn) { try { if (typeof fn === 'function') fn(); } catch (e) { console.error('[managerView]', e); } }

    window.refreshManagerCharts = function () {
        safe(populateAgingBuyerSelect);
        safe(window.renderAgingTrend);
        safe(window.buildSlowingList);
    };

    function initBottomCharts() {
        if (typeof Chart === 'undefined') { setTimeout(initBottomCharts, 200); return; }
        safe(window.renderHealthView);
        safe(window.renderDioItr);
        window.refreshManagerCharts();
    }

    const hasData = () => allRows().length > 0;
    function boot() {
        initBottomCharts();
        window.populateAgingBuyerSelect = populateAgingBuyerSelect;
        if (typeof populateAgingBuyerSelect === 'function') populateAgingBuyerSelect();  // <-- add this
        if (!hasData()) setTimeout(initBottomCharts, 1200);
        if (!hasData()) setTimeout(initBottomCharts, 1200);   // data arrives via upload
    }
    if (document.readyState === 'complete') setTimeout(boot, 300);
    else window.addEventListener('load', () => setTimeout(boot, 300));

    // keep charts in step with filters and theme
    document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('buyerSelect')?.addEventListener('change', () => window.refreshManagerCharts());
        document.getElementById('darkModeToggle')?.addEventListener('click', () => setTimeout(initBottomCharts, 50));
    });
    if (typeof window.calculateAllKPIs === 'function') {
        const orig = window.calculateAllKPIs;
        window.calculateAllKPIs = function () {
            const r = orig.apply(this, arguments);
            safe(window.refreshManagerCharts);
            return r;
        };
    }
})();

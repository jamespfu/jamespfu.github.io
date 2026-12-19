/**
 * inventoryHealthChart.js
 *
 * Checked against buyer_dashboard/index.html, main.js, ui.js, salesForecast.js.
 * Does not own the bucket rules. Those stay in salesForecast.js:
 *   getForecastM()              reads window.settings.forecastMBasis (m3 / m6 / blend)
 *   classifyInventoryMonths()   Excess >6, Healthy 2-6, Less >=1, else Too Low
 *   passesHealthSkuFilters()    RR filter and optional Category 1 filter
 *
 * Load after salesForecast.js and ui.js:
 *   <script src="inventoryHealthChart.js"></script>
 *
 * Scope, from the existing dropdowns:
 *   #buyerSelect has a value              -> doughnut for that buyer
 *   buyer is "All Buyers" and 1 CM checked -> stacked bar, one bar per buyer
 *   buyer is "All Buyers" and 2+ CMs       -> stacked bar, one bar per CM
 *
 * CM membership is the buyer map in index.html (CM_BUYER_MAP), not the spreadsheet
 * CM column. Checkbox values are the CM codes ALPHA, BETA, GAMMA, DELTA
 * (window.CM_BUYER_MAP, exposed by index.html).
 */
(function () {
    const BUCKETS = [
        { key: 'excess', label: 'Excess (>6M)', color: '#b71c1c' },
        { key: 'healthy', label: 'Healthy [2-6M]', color: '#1cc88a' },
        { key: 'less', label: 'Less Alert [1-2M]', color: '#f6c23e' },
        { key: 'tooLow', label: 'Too Low (<1M)', color: '#e74a3b' }
    ];

    const ALL_BUYERS = new Set(['', 'ALL', 'ALL BUYERS', 'ALL BUYERS (CONSOLIDATED)', 'SELECT BUYER', 'UPLOAD TO SELECT BUYER']);

    function norm(v) {
        return String(v || '').replace(/\s+/g, ' ').trim().toUpperCase();
    }

    function buyerMap() {
        return window.CM_BUYER_MAP || {
            ALPHA: ['ALICE CHEN', 'BOB LEE'],
            BETA: ['CAROL WANG', 'DAVID KIM'],
            GAMMA: ['EMMA PATEL', 'FRANK GARCIA'],
            DELTA: ['GRACE LIU', 'HENRY ZHAO'],
            };
    }

    function cmForBuyer(buyer) {
        const name = norm(buyer);
        const map = buyerMap();
        for (const cm of Object.keys(map)) {
            if ((map[cm] || []).some(b => norm(b) === name)) return cm;
        }
        return '';
    }

    function emptyCounts() {
        return { excess: 0, over: 0, healthy: 0, less: 0, tooLow: 0 };
    }

    window.resolveHealthScope = function (buyerValue, cmValues) {
        const cms = Array.from(new Set((cmValues || []).map(norm).filter(Boolean)));
        if (!ALL_BUYERS.has(norm(buyerValue))) {
            return { level: 'buyer', buyer: norm(buyerValue), cms };
        }
        if (cms.length === 1) return { level: 'cm', buyer: '', cm: cms[0], cms };
        return { level: 'multiCm', buyer: '', cms };
    };

    window.readHealthDropdownScope = function () {
        const buyerValue = document.getElementById('buyerSelect')?.value || '';
        const fromSet = window.selectedCMs ? Array.from(window.selectedCMs) : [];
        const fromDom = Array.from(document.querySelectorAll('.cm-checkbox:checked')).map(el => el.value);
        return window.resolveHealthScope(buyerValue, fromSet.length ? fromSet : fromDom);
    };

    function rowAllowed(row, scope) {
        const buyer = norm(row.Buyer || row.Resp);
        if (scope.level === 'buyer') return buyer === scope.buyer;
        if (scope.cms && scope.cms.length && !scope.cms.includes(cmForBuyer(buyer))) return false;
        if (scope.level === 'cm') return cmForBuyer(buyer) === scope.cm;
        return true;
    }

    function classifyRow(row) {
        if (typeof passesHealthSkuFilters === 'function' && !passesHealthSkuFilters(row)) return null;
        const target = typeof getForecastM === 'function' ? getForecastM(row) : 0;
        if (!(target > 0)) return null;
        const stock = (parseFloat(row.OH || 0) || 0) + (parseFloat(row['FG OH'] || 0) || 0);
        const months = stock / target;
        const cls = classifyInventoryMonths(months);
        const buyer = norm(row.Buyer || row.Resp) || '(BLANK)';
        return {
            bucket: cls.bucket,
            status: cls.status,
            color: cls.color,
            bgColor: cls.bgColor,
            buyer,
            cm: cmForBuyer(buyer) || '(UNMAPPED)',
            stock,
            avgFcst: target,
            monthsOfStock: months,
            rr: typeof pickRowNum === 'function' ? pickRowNum(row, ['Monthly Sold RR', 'Sold RR', 'Monthly RR']) : 0,
            itemPN: typeof getRowPn === 'function' ? getRowPn(row) : String(row['Item P/N'] || '').trim()
        };
    }

    window.aggregateInventoryHealth = function (rows, scope) {
        const groupBy = scope.level === 'multiCm' ? 'cm' : 'buyer';
        const groups = new Map();
        const items = [];
        (rows || []).forEach(row => {
            const pn = String(row['Item P/N'] || '').trim();
            if (typeof window.isProjectExcludedSku === 'function' && window.isProjectExcludedSku(pn)) return;
            if (!rowAllowed(row, scope)) return;
            const hit = classifyRow(row);
            if (!hit) return;
            items.push(hit);
            const key = groupBy === 'cm' ? hit.cm : hit.buyer;
            if (!groups.has(key)) groups.set(key, emptyCounts());
            groups.get(key)[hit.bucket] += 1;
        });
        const labels = Array.from(groups.keys()).sort((a, b) => {
            const total = g => Object.values(g).reduce((s, n) => s + n, 0);
            return total(groups.get(b)) - total(groups.get(a)) || a.localeCompare(b);
        });
        return {
            labels,
            groups,
            items,
            datasets: BUCKETS.map(b => ({
                label: b.label,
                backgroundColor: b.color,
                data: labels.map(k => groups.get(k)[b.key]),
                stack: 'health',
                borderWidth: 0
            }))
        };
    };

    let healthScopeChart = null;
    let lastScope = null;

    function paintCard(groups, scope) {
        const totals = emptyCounts();
        groups.forEach(c => BUCKETS.forEach(b => { totals[b.key] += c[b.key]; }));
        const skuCount = BUCKETS.reduce((s, b) => s + totals[b.key], 0);
        const critical = totals.excess + totals.tooLow;
        const healthy = totals.healthy;
        const overallPct = skuCount ? Math.round((healthy / skuCount) * 100) : null;
        const isAggregated = scope && scope.level !== 'buyer';
        const valueEl = document.getElementById('healthChartValue');
        const detailEl = document.getElementById('healthChartDetail');
        if (valueEl) {
            if (isAggregated) {
                valueEl.textContent = overallPct != null ? overallPct + '%' : '-';
                valueEl.style.color = overallPct != null && overallPct >= 40 ? '#1cc88a' : '#e74a3b';
            } else {
                valueEl.textContent = critical;
                valueEl.style.color = critical > 0 ? '#e74a3b' : '#1cc88a';
            }
        }
        if (detailEl) detailEl.textContent = `Critical: ${critical} | Total SKUs: ${skuCount}`;
        const pctEl = document.getElementById('optimalHealthValue');
        const skuEl = document.getElementById('optimalHealthSKUs');
        if (pctEl) pctEl.textContent = overallPct != null ? overallPct + '%' : '-%';
        if (skuEl) skuEl.textContent = `${healthy} / ${skuCount} SKUs`;
    }

    function healthyPct(counts) {
        const total = BUCKETS.reduce((s, b) => s + (counts[b.key] || 0), 0);
        if (!total) return null;
        return Math.round((counts.healthy / total) * 100);
    }

    const centerHealthyPlugin = {
        id: 'centerHealthy',
        afterDraw(chart) {
            const pct = chart.options.plugins.centerHealthy?.pct;
            if (pct == null) return;
            const { ctx, chartArea } = chart;
            const x = (chartArea.left + chartArea.right) / 2;
            const y = (chartArea.top + chartArea.bottom) / 2;
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#4e73df';
            ctx.font = '700 26px "Source Sans 3", sans-serif';
            ctx.fillText(pct + '%', x, y - 8);
            ctx.fillStyle = '#5a5c69';
            ctx.font = '600 12px "Source Sans 3", sans-serif';
            ctx.fillText('Healthy', x, y + 14);
            ctx.restore();
        }
    };

    const barHealthyPctPlugin = {
        id: 'barHealthyPct',
        afterDraw(chart) {
            const pcts = chart.options.plugins.barHealthyPct?.pcts;
            if (!pcts || !pcts.length) return;
            const { ctx } = chart;
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillStyle = '#4e73df';
            ctx.font = '600 12px "Source Sans 3", sans-serif';
            pcts.forEach((pct, i) => {
                if (pct == null) return;
                let topY = Infinity;
                let xPos = null;
                chart.data.datasets.forEach((ds, dsIndex) => {
                    const meta = chart.getDatasetMeta(dsIndex);
                    if (meta.hidden) return;
                    const bar = meta.data[i];
                    if (!bar) return;
                    if (bar.y < topY) {
                        topY = bar.y;
                        xPos = bar.x;
                    }
                });
                if (xPos != null && topY < Infinity) {
                    ctx.fillText(pct + '%', xPos, topY - 4);
                }
            });
            ctx.restore();
        }
    };

    function showHealthCard() {
        const card = document.getElementById('healthChartCard');
        if (card) card.classList.remove('hidden-card');
    }

    window.renderHealthScopeChart = function (scope) {
        if (typeof window.renderHealthView === 'function') {
            window.renderHealthView();
            return;
        }
    const ctx = document.getElementById('optimalHealthChart');
    if (!ctx || typeof Chart === 'undefined') return;
    const rows = typeof currentData !== 'undefined' ? currentData : [];
    const agg = window.aggregateInventoryHealth(rows, scope);
    lastScope = scope;
    paintCard(agg.groups, scope);
    showHealthCard();
    if (healthScopeChart) healthScopeChart.destroy();
    if (window.optimalHealthChartInstance) {
        window.optimalHealthChartInstance.destroy();
        window.optimalHealthChartInstance = null;
    }

    if (scope.level === 'buyer') {
        const counts = agg.labels.length ? agg.groups.get(agg.labels[0]) : emptyCounts();
        const data = BUCKETS.map(b => counts[b.key]);
        const total = data.reduce((s, n) => s + n, 0);
        healthScopeChart = new Chart(ctx, {
            type: 'doughnut',
            plugins: [centerHealthyPlugin],
            data: {
                labels: total ? BUCKETS.map(b => b.label) : ['No Data'],
                datasets: [{
                    data: total ? data : [1],
                    backgroundColor: total ? BUCKETS.map(b => b.color) : ['#e3e6f0'],
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: { position: 'bottom' },
                    centerHealthy: { pct: healthyPct(counts) }
                }
            }
        });
        return;
    }

    const barPcts = agg.labels.map(k => healthyPct(agg.groups.get(k)));

    healthScopeChart = new Chart(ctx, {
        type: 'bar',
        plugins: [barHealthyPctPlugin],
        data: { labels: agg.labels.length ? agg.labels : ['No Data'], datasets: agg.datasets },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { top: 20 } },
            onClick: (_evt, elements) => {
                if (!elements.length) return;
                window.showHealthScopeDetails(scope, agg.labels[elements[0].index]);
            },
            scales: {
                x: { stacked: true, title: { display: true, text: scope.level === 'cm' ? 'Buyer' : 'CM' } },
                y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }
            },
            plugins: {
                legend: { position: 'bottom' },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    callbacks: {
                        footer: (items) => {
                            if (!items.length) return '';
                            const pct = barPcts[items[0].dataIndex];
                            return pct != null ? `Healthy: ${pct}%` : '';
                        }
                    }
                },
                barHealthyPct: { pcts: barPcts }
            }
        }
    });
};

    window.refreshHealthScopeChart = function () {
        if (typeof currentData === 'undefined' || !currentData || !currentData.length) return;
        window.renderHealthScopeChart(window.readHealthDropdownScope());
    };

    function scheduleRefresh() {
        clearTimeout(window.__healthScopeTimer);
        window.__healthScopeTimer = setTimeout(window.refreshHealthScopeChart, 80);
    }

    window.showHealthScopeDetails = function (scope, clickedLabel) {
        scope = scope || lastScope || window.readHealthDropdownScope();
        const rows = typeof currentData !== 'undefined' ? currentData : [];
        let items = window.aggregateInventoryHealth(rows, scope).items;
        if (clickedLabel) {
            const key = norm(clickedLabel);
            items = items.filter(item => (scope.level === 'multiCm' ? item.cm : item.buyer) === key);
        }
        items.sort((a, b) => b.monthsOfStock - a.monthsOfStock);
        const includeCm = scope.level !== 'buyer';
        const metric = typeof forecastMLabel === 'function' ? forecastMLabel() : 'Avg FCST';
        const titleEl = document.getElementById('modalTitle');
        const who = clickedLabel || (scope.level === 'buyer' ? scope.buyer : (scope.cm || 'All CMs'));
        if (titleEl) titleEl.textContent = `${who} - Inventory Health (${items.length} SKUs)`;
        const tableEl = document.getElementById('detailsTable');
        if (tableEl) {
            let html = `<thead><tr><th>Item P/N</th>${includeCm ? '<th>CM</th>' : ''}<th>Buyer</th>
                <th class="numeric">Stock</th><th class="numeric">${metric}</th><th class="numeric">Monthly RR</th>
                <th class="numeric">Stock / ${metric}</th><th style="text-align:center;">Status</th></tr></thead><tbody>`;
            if (!items.length) {
                html += `<tr><td colspan="${includeCm ? 8 : 7}" style="text-align:center;padding:40px;color:#666;">No items found.</td></tr>`;
            } else {
                items.forEach(item => {
                    html += `<tr><td>${item.itemPN}</td>${includeCm ? `<td>${item.cm}</td>` : ''}<td>${item.buyer}</td>
                        <td class="numeric">${Math.round(item.stock).toLocaleString()}</td>
                        <td class="numeric">${Number(item.avgFcst.toFixed(1)).toLocaleString()}</td>
                        <td class="numeric">${Number(item.rr.toFixed(1)).toLocaleString()}</td>
                        <td class="numeric"><strong>${Number(item.monthsOfStock.toFixed(1))}M</strong></td>
                        <td style="text-align:center;"><span style="background:${item.bgColor};color:${item.color};padding:4px 10px;border-radius:12px;font-weight:600;">${item.status}</span></td></tr>`;
                });
            }
            tableEl.innerHTML = html + '</tbody>';
        }
        const modal = document.getElementById('detailsModal');
        if (modal) modal.style.display = 'block';
        if (typeof injectModalExportButton === 'function') injectModalExportButton(window.exportOptimalHealthToExcel);
    };

    function install() {
        const prior = window.showOptimalHealthDetails;
        window.showOptimalHealthDetails = function () {
            if (typeof window.showHealthScopeDetails === 'function' && typeof currentData !== 'undefined' && currentData.length) {
                window.showHealthScopeDetails(window.readHealthDropdownScope());
                return;
            }
            if (typeof prior === 'function') prior();
        };

        window.renderOptimalHealthChart = function () {
            scheduleRefresh();
        };

        const priorCalc = window.calculateOptimalHealth;
        if (typeof priorCalc === 'function' && !priorCalc.__healthScopeWrapped) {
            const wrapped = function () {
                const result = priorCalc.apply(this, arguments);
                scheduleRefresh();
                return result;
            };
            wrapped.__healthScopeWrapped = true;
            window.calculateOptimalHealth = wrapped;
        }

        const priorFilter = window.applyCMFilter;
        if (typeof priorFilter === 'function' && !priorFilter.__healthScopeWrapped) {
            const wrappedFilter = function () {
                const result = priorFilter.apply(this, arguments);
                scheduleRefresh();
                return result;
            };
            wrappedFilter.__healthScopeWrapped = true;
            window.applyCMFilter = wrappedFilter;
        }

        const buyerEl = document.getElementById('buyerSelect');
        if (buyerEl && !buyerEl.__healthScopeBound) {
            buyerEl.addEventListener('change', scheduleRefresh);
            buyerEl.__healthScopeBound = true;
        }

        document.querySelectorAll('.cm-checkbox, #cmSelectAll').forEach(box => {
            if (box.__healthScopeBound) return;
            box.addEventListener('change', scheduleRefresh);
            box.__healthScopeBound = true;
        });

        const priorRestore = window.restoreBottomCharts;
        if (typeof priorRestore === 'function' && !priorRestore.__healthScopeWrapped) {
            const wrappedRestore = function () {
                const result = priorRestore.apply(this, arguments);
                showHealthCard();
                scheduleRefresh();
                return result;
            };
            wrappedRestore.__healthScopeWrapped = true;
            window.restoreBottomCharts = wrappedRestore;
        }
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
    else install();
    setTimeout(install, 0);
})();
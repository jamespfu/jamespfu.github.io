window.settings = {
    optimalHealthBasis: 'KPI',
    forecastThreshold: 50,
    poCoveragePeriod: 6,
    poCoverageUseCQ3: true,
    invHealthType: 'default',
    rrFilterRange: '>=50',
    forecastMBasis: 'blend',
    category1Only: false,
    projectFilterEnabled: false,
    projectSkus: 'MBD-1001, AOC-2001, RSC-3001, SCC-4001, BPN-5001'
};
 
window.saveViewSelection = function() {
    const select = document.getElementById('buyerSelect');
    localStorage.setItem('lastBuyer', select ? select.value : '');
    localStorage.setItem('lastCMs', JSON.stringify(Array.from(window.selectedCMs || [])));
    if (select) {
        const names = Array.from(select.options).map(o => o.value).filter(v => v);
        localStorage.setItem('lastBuyerOptions', JSON.stringify(names));
    }
};
 
window.restoreViewSelection = function() {
    const savedCMs = JSON.parse(localStorage.getItem('lastCMs') || 'null');
    if (Array.isArray(savedCMs) && savedCMs.length) {
        window.selectedCMs = new Set(savedCMs);
        document.querySelectorAll('.cm-checkbox').forEach(box => {
            box.checked = window.selectedCMs.has(box.value);
        });
        const allOn = document.querySelectorAll('.cm-checkbox:not(:checked)').length === 0;
        const selectAll = document.getElementById('cmSelectAll');
        if (selectAll) selectAll.checked = allOn;
        if (typeof updateCMFilterLabel === 'function') updateCMFilterLabel();
    }
 
    const select = document.getElementById('buyerSelect');
    if (select && select.options.length <= 1) {
        let names = [];
        try { names = JSON.parse(localStorage.getItem('lastBuyerOptions') || '[]'); } catch (e) { names = []; }
        if (Array.isArray(names) && names.length) {
            select.innerHTML = '<option value="">All Buyers (Consolidated)</option>';
            names.forEach(buyer => {
                const opt = document.createElement('option');
                opt.value = buyer;
                opt.textContent = buyer;
                select.appendChild(opt);
            });
        }
    }
 
    const savedBuyer = localStorage.getItem('lastBuyer') || '';
    if (select && savedBuyer && Array.from(select.options).some(o => o.value === savedBuyer)) {
        select.value = savedBuyer;
    }
};
 
window.normalizeRrFilter = function(val) {
    const v = String(val || '').replace(/≥/g, '>=').replace(/≤/g, '<=').trim();
    if (v === '>=0' || v === '0' || v === 'RR>=0') return '>=0';
    if (v === '<50' || v === 'RR<50') return '<50';
    if (v === 'All' || v === 'ALL') return 'All';
    return '>=50';
};
 
window.updateOptimalHealthDesc = function() {
    const rangeEl = document.getElementById('optimalHealthRange');
    const rrEl = document.getElementById('optimalHealthRr');
    const rr = window.normalizeRrFilter(window.settings?.rrFilterRange);
    if (window.healthMetric === 'dio') {
        if (rangeEl) rangeEl.textContent = 'SKUs selling through within 90 days';
        if (rrEl) rrEl.textContent = '| active SKUs';
        return;
    }
    if (rangeEl) rangeEl.textContent = 'Cover 2M to 6M';
    if (rrEl) {
        if (rr === '<50') rrEl.textContent = '| RR < 50';
        else if (rr === '>=0') rrEl.textContent = '| RR ≥ 0';
        else if (rr === 'All') rrEl.textContent = '| All RR';
        else rrEl.textContent = '| RR ≥ 50';
    }
};
 
window.updateForecastMBasis = function(val) {
    window.settings.forecastMBasis = val || 'blend';
    localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
    const card = document.getElementById('forecastMBasisToggle');
    if (card) card.value = window.settings.forecastMBasis;
    const setting = document.getElementById('forecastMBasisSetting');
    if (setting) setting.value = window.settings.forecastMBasis;
    if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
    const hasData = typeof currentData !== 'undefined' && currentData && currentData.length > 0;
    if (hasData && typeof window.calculateOptimalHealth === 'function') {
        window.calculateOptimalHealth();
    } else if (typeof window.applyHealthSnapshot === 'function') {
        window.applyHealthSnapshot(window.settings.forecastMBasis);
    }
    if (typeof saveLastResults === 'function') saveLastResults();
};
 
window.updateHealthBasis = function(val) {
    if (val === 'RR') val = 'KPI';
    window.settings.optimalHealthBasis = val;
    localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
    if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
    if (typeof window.calculateAllKPIs === 'function') {
        window.calculateAllKPIs();
    }
};
 
window.projectSkuSet = new Set();
 
window.updateProjectSkuSet = function() {
    window.projectSkuSet.clear();
    if (!window.settings.projectSkus) return;
    const skus = window.settings.projectSkus.split(/[\n,]+/);
    skus.forEach(s => {
        const trimmed = String(s || "").trim().toUpperCase();
        if (trimmed) window.projectSkuSet.add(trimmed);
    });
};
 
window.isProjectExcludedSku = function(pn) {
    if (!window.settings || !window.settings.projectFilterEnabled) return false;
    if (!window.projectSkuSet || window.projectSkuSet.size === 0) return false;
    const raw = String(pn || "").trim().toUpperCase();
    if (!raw) return false;
    if (window.projectSkuSet.has(raw)) return true;
    const compact = raw.replace(/\s+/g, '');
    if (window.projectSkuSet.has(compact)) return true;
    for (const sku of window.projectSkuSet) {
        if (!sku) continue;
        if (raw === sku || compact === sku) return true;
        if (raw.startsWith(sku) || sku.startsWith(raw)) return true;
    }
    return false;
};
 
let consolidatorWindow = null;
window.openConsolidator = function(e) {
    e.preventDefault();
    const width = 720;
    const height = 780;
    const left = Math.round(window.screenX + (window.outerWidth - width) / 2);
    const top = Math.round(window.screenY + (window.outerHeight - height) / 2);
    const features = `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes,menubar=no,toolbar=no,location=no,status=no`;
 
    if (consolidatorWindow && !consolidatorWindow.closed) {
        consolidatorWindow.focus();
        return;
    }
 
    consolidatorWindow = window.open('/demo/consolidate.html', 'PCBA_Consolidator', features);
    if (consolidatorWindow) consolidatorWindow.focus();
};
 
// ==================== DARK MODE PERSISTENCE ====================
// Chart.js colours follow the theme (text, grid lines, doughnut slice borders)
window.applyChartTheme = function() {
    if (typeof Chart === 'undefined') return;
    const dark = document.body.classList.contains('dark-mode');
    Chart.defaults.color = dark ? '#c8ccd4' : '#5a5c69';
    Chart.defaults.borderColor = dark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
    Chart.defaults.elements.arc.borderColor = dark ? '#202124' : '#ffffff';
};
 
function initDarkMode() {
    const isDark = localStorage.getItem('darkMode') === 'true';
    if (isDark) {
        document.body.classList.add('dark-mode');
        const darkModeText = document.getElementById('darkModeText');
        if (darkModeText) darkModeText.textContent = 'Light mode';
    }
    window.applyChartTheme();
}
 
document.getElementById('darkModeToggle').addEventListener('click', () => {
    const isDark = document.body.classList.toggle('dark-mode');
    const darkModeText = document.getElementById('darkModeText');
    if (darkModeText) {
        darkModeText.textContent = isDark ? 'Light mode' : 'Dark mode';
    }
    localStorage.setItem('darkMode', isDark);
    // Redraw every chart in the new theme (manager charts redraw themselves)
    window.applyChartTheme();
    if (typeof window.calculateAllKPIs === 'function') window.calculateAllKPIs();
});
 
function loadLastResults() {
    try {
        const saved = localStorage.getItem('lastKPIs');
        if (!saved) return;
 
        const last = JSON.parse(saved);
        
        const mappings = {
            'fcstIndexAvg': 'fcstIndexAvgValue',
            'rrIndexAvg': 'rrIndexAvgValue',
            'agingPO': 'agingPOValue',
            'agingPOSKUs': 'agingPOSKUs',
            'avgStock': 'avgValue',
            'rowCount': 'rowCount',
            'salesForecast': 'salesForecastValue',
            'salesSKUs': 'salesForecastSKUs',
            'poCoverageValue': 'poCoverageValue',
            'poCoverageSKUs': 'poCoverageSKUs',
            'boCoverageValue': 'boCoverageValue',
            'boCoverageDetail': 'boCoverageDetail',
            'buyerDisplay': 'buyerNameDisplay',
            'invHealthValue': 'invHealthValue',
            'invHealthSKUs': 'invHealthSKUs',
            'optimalHealthValue': 'optimalHealthValue',
            'optimalHealthSKUs': 'optimalHealthSKUs',
            'unforecastedBO': 'unforecastedBOValue',
            'unforecastedBOSKUs': 'unforecastedBOSKUs',
            'healthChartValue': 'healthChartValue',
            'healthChartDetail': 'healthChartDetail'
        };
 
        for (const [jsonKey, htmlId] of Object.entries(mappings)) {
            if (last[jsonKey] == null || last[jsonKey] === '') continue;
            const el = document.getElementById(htmlId);
            if (!el) continue;
            el.textContent = last[jsonKey];
 
            if (htmlId === 'poCoverageValue' && last[jsonKey] !== "-") {
                const val = parseFloat(String(last[jsonKey]).replace(/,/g, ''));
                el.style.color = val < 0 ? '#e74a3b' : '#1cc88a';
            }
            if (htmlId === 'unforecastedBOValue' && last[jsonKey] !== "-") {
                const val = parseFloat(String(last[jsonKey]).replace(/,/g, ''));
                el.style.color = val > 0 ? '#e74a3b' : '#1cc88a';
            }
            if (htmlId === 'healthChartValue' && last[jsonKey] !== "-") {
                const n = parseFloat(String(last[jsonKey]).replace(/,/g, ''));
                el.style.color = n > 0 ? '#e74a3b' : '#1cc88a';
            }
        }
 
        // Restores complex inner HTML values like Run Rate sub-labels
        if (last.fcstIndexPerc && document.getElementById('fcstIndexPercent')) {
            document.getElementById('fcstIndexPercent').innerHTML = last.fcstIndexPerc;
        }
        if (last.rrIndexPerc && document.getElementById('rrIndexPercent')) {
            document.getElementById('rrIndexPercent').innerHTML = last.rrIndexPerc;
        }
 
        if (last.forecastMBasis) {
            window.settings.forecastMBasis = last.forecastMBasis;
            const mToggle = document.getElementById('forecastMBasisToggle');
            const mSetting = document.getElementById('forecastMBasisSetting');
            if (mToggle) mToggle.value = last.forecastMBasis;
            if (mSetting) mSetting.value = last.forecastMBasis;
        }
        if (last.rrFilterRange) {
            window.settings.rrFilterRange = typeof window.normalizeRrFilter === 'function'
                ? window.normalizeRrFilter(last.rrFilterRange) : last.rrFilterRange;
            const rrSel = document.getElementById('rrCategoryFilterSetting');
            if (rrSel) rrSel.value = window.settings.rrFilterRange;
        }
        if (last.category1Only !== undefined) {
            window.settings.category1Only = !!last.category1Only;
            const catToggle = document.getElementById('category1FilterToggle');
            if (catToggle) catToggle.checked = window.settings.category1Only;
        }
        if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
 
        if (last.selectedBuyer && document.getElementById('buyerSelect')) {
            const select = document.getElementById('buyerSelect');
            if (!Array.from(select.options).some(opt => opt.value === last.selectedBuyer)) {
                const opt = document.createElement('option');
                opt.value = last.selectedBuyer;
                opt.textContent = last.selectedBuyer;
                select.appendChild(opt);
            }
            select.value = last.selectedBuyer;
        }
 
    } catch (e) {
        console.error("Failed to load Last Results", e);
    }
}
 
function saveLastResults() {
    if ((typeof currentData === 'undefined' || currentData.length === 0) && 
        (typeof window.opoData === 'undefined' || window.opoData.length === 0)) {
        return; 
    }
 
    localStorage.setItem('lastKPIs', JSON.stringify({
        avgStock: document.getElementById('avgValue')?.textContent || "-",
        rowCount: document.getElementById('rowCount')?.textContent || "-",
        agingPO: document.getElementById('agingPOValue')?.textContent || "-",
        agingPOSKUs: document.getElementById('agingPOSKUs')?.textContent || "- SKUs ≥ 9M", // <--- Added
        boCoverageValue: document.getElementById('boCoverageValue')?.textContent || "-",
        boCoverageDetail: document.getElementById('boCoverageDetail')?.textContent || "-",
        fcstIndexAvg: document.getElementById('fcstIndexAvgValue')?.textContent || "-",
        rrIndexAvg: document.getElementById('rrIndexAvgValue')?.textContent || "-",
        fcstIndexPerc: document.getElementById('fcstIndexPercent')?.innerHTML || "",
        rrIndexPerc: document.getElementById('rrIndexPercent')?.innerHTML || "", // <--- Saves the Run Rate sub-label properly
        salesForecast: document.getElementById('salesForecastValue')?.textContent || "-",
        salesSKUs: document.getElementById('salesForecastSKUs')?.textContent || "-",
        poCoverageValue: document.getElementById('poCoverageValue')?.textContent || "-",
        poCoverageSKUs: document.getElementById('poCoverageSKUs')?.textContent || "-",
        invHealthValue: document.getElementById('invHealthValue')?.textContent || "-%",
        invHealthSKUs: document.getElementById('invHealthSKUs')?.textContent || "- / - SKUs",
        optimalHealthValue: document.getElementById('optimalHealthValue')?.textContent || "-%",
        optimalHealthSKUs: document.getElementById('optimalHealthSKUs')?.textContent || "- / - SKUs",
        unforecastedBO: document.getElementById('unforecastedBOValue')?.textContent || "-",
        unforecastedBOSKUs: document.getElementById('unforecastedBOSKUs')?.textContent || "-",
        selectedBuyer: document.getElementById('buyerSelect')?.value || "",
        buyerDisplay: document.getElementById('buyerNameDisplay')?.textContent || "-",
        healthChartValue: document.getElementById('healthChartValue')?.textContent || "-",
        healthChartDetail: document.getElementById('healthChartDetail')?.textContent || "Critical SKUs: - | Total SKUs: -",
        forecastMBasis: window.settings?.forecastMBasis || 'blend',
        rrFilterRange: window.settings?.rrFilterRange || '>=50',
        category1Only: !!window.settings?.category1Only
    }));
    if (typeof window.saveHealthSnapshot === 'function') window.saveHealthSnapshot();
}
 
window.calculateAllKPIs = function() {
    // Always try aging PO if data is present
    if (typeof calculateAgingPO === 'function') calculateAgingPO();
 
    if (typeof currentData === 'undefined' || !currentData || currentData.length === 0) {
        return; 
    }
 
    if (typeof calculateStockIndexAverage === 'function') calculateStockIndexAverage();
    // aging already called above
    if (typeof calculateSalesForecastCoverage === 'function') calculateSalesForecastCoverage();
    if (typeof calculatePOCoverage === 'function') calculatePOCoverage();
    if (typeof calculateBOCoverage === 'function') calculateBOCoverage();
    if (typeof calculateInventoryHealth === 'function') calculateInventoryHealth();
    if (typeof calculateOptimalHealth === 'function') calculateOptimalHealth(); 
    if (typeof calculateUnforecastedBO === 'function') calculateUnforecastedBO(); // <--- Make sure this is here!
    
    if (typeof saveLastResults === 'function') saveLastResults();
};
 
 
// ==================== VIEW DETAILS LOGIC ====================
function showBuyerDetails(mode) {
    const selectedBuyer = buyerSelect.value.trim();
    const displayBuyer = window.currentDisplayBuyer || selectedBuyer; 
    let items = [];
 
    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
 
        if (buyerInRow === selectedBuyer || 
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
 
            // Calculate total demand to determine the Top 10/20 list
            const totalDemand = (parseFloat(row["Overall Forecast M1"] || row["M1"] || 0) + 
                                parseFloat(row["Overall Forecast M2"] || row["M2"] || 0) + 
                                parseFloat(row["Overall Forecast M3"] || row["M3"] || 0) + 
                                parseFloat(row["Overall Forecast M4"] || row["M4"] || 0) + 
                                parseFloat(row["Overall Forecast M5"] || row["M5"] || 0) + 
                                parseFloat(row["Overall Forecast M6"] || row["M6"] || 0));
 
            const fcstIndex = parseFloat(row["Index For FCST"] || row["Stock Index (M)"] || 0);
            const rrIndex = parseFloat(row["Index for Sold RR"] || 0);
 
            items.push({
                itemPN: row["Item P/N"] || row["P/N"] || "N/A",
                site: row["Site"] || "N/A",
                totalDemand: Math.round(totalDemand),
                fcstIndex: isNaN(fcstIndex) ? 0 : fcstIndex,
                rrIndex: isNaN(rrIndex) ? 0 : rrIndex,
                oh: parseFloat(row["OH"] || 0) + parseFloat(row["FG OH"] || 0),
                bo: parseFloat(row["Overall B/O Total"] || row["Overall B/O"] || 0) || 0
            });
        }
    });
 
    // === STRICT SORTING: Matches the logic used in the KPI cards ===
    items.sort((a, b) => {
        if (b.totalDemand !== a.totalDemand) return b.totalDemand - a.totalDemand; // Highest Demand first
        if (b.fcstIndex !== a.fcstIndex) return b.fcstIndex - a.fcstIndex;         // Tie-breaker
        return a.itemPN.localeCompare(b.itemPN);                                     // Tie-breaker
    });
 
    // === SLICE BASED ON MODE ===
    // If 'health' mode (FCST/RR cards), slice to 10. Else, show all 20 for Avg Stock Index.
    const displayItems = (mode === 'health') ? items.slice(0, 10) : items.slice(0, 20);
 
    let html = `<thead><tr>
        <th>Item P/N</th>
        <th>Site</th>
        <th>Total Demand</th>
        <th>Stock (OH + FG OH)</th>
        <th>Index FCST</th>
        <th>Index Sold RR</th> 
        <th>Overall B/O</th>
    </tr></thead><tbody>`;
 
    displayItems.forEach(item => {
        // Highlight logic (FCST >= 2, RR >= 3)
        const fcstColor = item.fcstIndex >= 2 ? "#1cc88a" : "#e74a3b";
        const rrColor = item.rrIndex >= 3 ? "#1cc88a" : "#e74a3b"; 
 
        html += `<tr>
            <td>${item.itemPN}</td>
            <td>${item.site}</td>
            <td><strong>${item.totalDemand}</strong></td>
            <td><strong>${item.oh}</strong></td>
            <td style="color: ${fcstColor}; font-weight: bold;">${item.fcstIndex.toFixed(2)}</td>
            <td style="color: ${rrColor}; font-weight: bold;">${item.rrIndex.toFixed(2)}</td>
            <td>${item.bo}</td>
        </tr>`;
    });
 
    if (displayItems.length === 0) {
        html += `<tr><td colspan="7" style="text-align:center;padding:30px;color:#666;">
            No items found for this buyer.
        </td></tr>`;
    }
 
    html += '</tbody>';
 
    // Update modal title dynamically
    document.getElementById('modalTitle').textContent = `${displayBuyer} - ${mode === 'health' ? 'Top 10 Health SKUs' : 'Top 20 Avg Stock SKUs'}`;
    
    document.getElementById('detailsTable').innerHTML = html;
    document.getElementById('detailsModal').style.display = 'block';
    
    if (typeof saveModalTables === 'function') saveModalTables();
}
 
function showAvgStockDetails() {
    const selectedBuyer = buyerSelect.value.trim();
    const displayBuyer = selectedBuyer ? selectedBuyer : "All Buyers";
    let items = [];
 
    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        
        if (!selectedBuyer || 
            buyerInRow === selectedBuyer || 
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            
            const totalDemand = (parseFloat(row["Overall Forecast M1"] || row["M1"] || 0) + 
                                parseFloat(row["Overall Forecast M2"] || row["M2"] || 0) + 
                                parseFloat(row["Overall Forecast M3"] || row["M3"] || 0) + 
                                parseFloat(row["Overall Forecast M4"] || row["M4"] || 0) + 
                                parseFloat(row["Overall Forecast M5"] || row["M5"] || 0) + 
                                parseFloat(row["Overall Forecast M6"] || row["M6"] || 0));
 
            const monthlyRR = parseFloat(row["Monthly Sold RR"] || 0) || 0;
 
            items.push({
                itemPN: row["Item P/N"] || "N/A",
                buyer: buyerInRow || "N/A",
                monthlyRR: monthlyRR,
                totalDemand: totalDemand,
                index: parseFloat(row["Index For FCST"] || row["Stock Index (M)"] || 0),
                stock: parseFloat(row["OH"] || 0) + parseFloat(row["FG OH"] || 0)
            });
        }
    });
 
    items.sort((a, b) => b.totalDemand - a.totalDemand);
    const top20 = items.slice(0, 20).sort((a, b) => a.index - b.index);
 
    let html = `<thead><tr>
        <th>Item P/N</th>
        <th>Buyer</th>
        <th class="numeric">Stock</th>
        <th class="numeric">Monthly R/R</th>
        <th class="numeric">Total Demand</th>
        <th class="numeric">Index (M)</th>
    </tr></thead><tbody>`;
    
    top20.forEach((item, index) => {
        const bgColor = index % 2 === 0 ? "rgba(0,0,0,0.03)" : "transparent";
        html += `<tr style="background:${bgColor};">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric">${item.stock.toLocaleString()}</td>
            <td class="numeric">${parseFloat(item.monthlyRR.toFixed(1)).toLocaleString()}</td>
            <td class="numeric">${item.totalDemand.toLocaleString()}</td>
            <td class="numeric"><strong>${item.index.toFixed(2)}</strong></td>
        </tr>`;
    });
 
    document.getElementById('modalTitle').textContent = selectedBuyer ? 
        `${selectedBuyer} Top 20 Avg Stock Index SKUs` : 
        `Top 20 Avg Stock SKUs`;    
    document.getElementById('detailsTable').innerHTML = html + '</tbody>';
    document.getElementById('detailsModal').style.display = 'block';
}
 
// ==================== LAST UPLOAD DISPLAY ====================
function updateLastUploadDisplay() {
    const lastUploadEl = document.getElementById('lastUploadInfo');
    const savedTime = localStorage.getItem('lastUploadTime');
    
    if (lastUploadEl) {
        if (savedTime) {
            lastUploadEl.textContent = `Last uploaded: ${savedTime}`;
            lastUploadEl.style.color = '#1cc88a'; // green
        } else {
            lastUploadEl.textContent = "Synthetic demo data preloaded";
            lastUploadEl.style.color = '#858796';
        }
    }
}
 
// ==================== INITIALIZATION ====================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Attach button listeners for all 3 cards
    document.getElementById('buyerSelect')?.addEventListener('change', () => {
        if (typeof window.saveViewSelection === 'function') window.saveViewSelection();
    });
    document.getElementById('viewAvgDetails')?.addEventListener('click', (e) => { 
        e.preventDefault(); 
        showAvgStockDetails(); // Calls the specialized Avg Stock Index function
    });
    
    document.getElementById('viewFCSTDetails')?.addEventListener('click', (e) => { 
        e.preventDefault(); 
        window.showFCSTDetails();
    });
    
    document.getElementById('viewRRDetails')?.addEventListener('click', (e) => { 
        e.preventDefault(); 
        window.showRRDetails();
    });
 
    document.getElementById('viewInvHealthDetails')?.addEventListener('click', (e) => { 
        e.preventDefault(); 
        window.showInvHealthDetails();
    });
 
    document.getElementById('healthBasisToggle')?.addEventListener('change', (e) => {
        if (typeof window.updateHealthBasis === 'function') {
            window.updateHealthBasis(e.target.value);
        }
    });
    
    // 2. Settings listeners
    document.getElementById('forecastThreshold')?.addEventListener('input', (e) => {
        document.getElementById('thresholdValue').textContent = e.target.value;
        window.settings.forecastThreshold = parseInt(e.target.value);
        if (typeof currentData !== 'undefined' && currentData.length > 0) calculateAllKPIs();
    });
    
    document.getElementById('poCoveragePeriod')?.addEventListener('input', (e) => {
        window.settings.poCoveragePeriod = parseInt(e.target.value);
        updatePOCoverageSettingsUI();
        if (typeof currentData !== 'undefined' && currentData.length > 0) calculateAllKPIs();
    });
    
    document.getElementById('poCoverageUseCQ3')?.addEventListener('change', (e) => {
        window.settings.poCoverageUseCQ3 = e.target.checked;
        updatePOCoverageSettingsUI();
        if (typeof currentData !== 'undefined' && currentData.length > 0) calculateAllKPIs();
    });
 
    document.getElementById('category1FilterToggle')?.addEventListener('change', (e) => {
        window.settings.category1Only = e.target.checked;
        localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
        if (typeof window.recalcAfterSettings === 'function') window.recalcAfterSettings();
    });
    document.getElementById('projectFilterToggle')?.addEventListener('change', (e) => {
        window.settings.projectFilterEnabled = e.target.checked;
        localStorage.setItem('localProjectFilterEnabled', e.target.checked ? 'true' : 'false');
        localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
        if (typeof window.recalcAfterSettings === 'function') window.recalcAfterSettings();
    });
    document.getElementById('rrCategoryFilterSetting')?.addEventListener('change', (e) => {
        window.settings.rrFilterRange = e.target.value;
        localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
        if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
        if (typeof window.recalcAfterSettings === 'function') window.recalcAfterSettings();
    });
    document.getElementById('forecastMBasisSetting')?.addEventListener('change', (e) => {
        if (typeof window.updateForecastMBasis === 'function') window.updateForecastMBasis(e.target.value);
    });
    document.querySelectorAll('input[name="invHealthType"]').forEach(radio => {
        radio.addEventListener('change', () => {
            if (!radio.checked) return;
            window.settings.invHealthType = radio.value;
            localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
            const desc = document.getElementById('invHealthDesc');
            if (desc) desc.textContent = radio.value === 'mid' ? 'OH < 2M R/R' : 'OH ≥ 6M R/R';
            if (typeof window.recalcAfterSettings === 'function') window.recalcAfterSettings();
        });
    });
 
    // 3. Fire Startup Sequence
    loadSettings();
    if (typeof window.restoreViewSelection === 'function') window.restoreViewSelection();
    if (typeof updateLastUploadDisplay === 'function') updateLastUploadDisplay();
    initDarkMode();
    loadLastResults();
    loadModalTables();
    if (typeof loadPieChartData === 'function') loadPieChartData();
    if (typeof window.restoreBottomCharts === 'function') window.restoreBottomCharts();
});
 
// ==================== SETTINGS WITH LIVE DYNAMIC SLIDERS ====================
function updatePOCoverageSettingsUI() {
    const isCQ3 = window.settings.poCoverageUseCQ3;
    const period = window.settings.poCoveragePeriod;
    
    const labelText = isCQ3 ? "CQ3" : `M${period}`;
    
    const periodValEl = document.getElementById('poPeriodValue');
    if (periodValEl) {
        periodValEl.textContent = labelText;
        periodValEl.style.color = isCQ3 ? "#858796" : "#4e73df"; 
    }
    
    const poSlider = document.getElementById('poCoveragePeriod');
    if (poSlider) {
        poSlider.disabled = isCQ3;
        poSlider.style.opacity = isCQ3 ? "0.4" : "1";
    }
 
    const poDescEl = document.getElementById('poCoverageDesc');
    if (poDescEl) poDescEl.textContent = `Negative ${labelText} values`;
}
 
const SETTINGS_VERSION = 2; // v2: Inventory Health = 2-6M cover on the blended forecast
function loadSettings() {
    const saved = localStorage.getItem('dashboardSettings');
    if (saved) {
        try { window.settings = { ...window.settings, ...JSON.parse(saved) }; } catch(e) {}
    }
    if (window.settings.settingsVersion !== SETTINGS_VERSION) {
        // Older saved views used the 2-4M / M1-M6 health definition: start fresh on the new default
        window.settings.forecastMBasis = 'blend';
        window.settings.settingsVersion = SETTINGS_VERSION;
        ['lastKPIs', 'lastHealthByM', 'lastHealthChart'].forEach(k => localStorage.removeItem(k));
    }
 
    const localToggle = localStorage.getItem('localProjectFilterEnabled');
    if (localToggle !== null) window.settings.projectFilterEnabled = (localToggle === 'true');
    
    const webSkus = localStorage.getItem('webProjectSkus');
    if (webSkus !== null) window.settings.projectSkus = webSkus;
 
    const threshSlider = document.getElementById('forecastThreshold');
    const poSlider = document.getElementById('poCoveragePeriod');
    const cq3Toggle = document.getElementById('poCoverageUseCQ3');
    const projToggle = document.getElementById('projectFilterToggle');
    const projList = document.getElementById('projectSkuList');
    const rrFilterSetting = document.getElementById('rrCategoryFilterSetting');
 
    window.settings.rrFilterRange = window.normalizeRrFilter(window.settings.rrFilterRange || '>=50');
    if (rrFilterSetting) rrFilterSetting.value = window.settings.rrFilterRange;
    localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
    if (!window.settings.forecastMBasis) window.settings.forecastMBasis = 'blend';
    const mToggle = document.getElementById('forecastMBasisToggle');
    const mSetting = document.getElementById('forecastMBasisSetting');
    if (mToggle) mToggle.value = window.settings.forecastMBasis;
    if (mSetting) mSetting.value = window.settings.forecastMBasis;
    const catToggle = document.getElementById('category1FilterToggle');
    if (catToggle) catToggle.checked = !!window.settings.category1Only;
    if (threshSlider) threshSlider.value = window.settings.forecastThreshold;
    if (poSlider) poSlider.value = window.settings.poCoveragePeriod;
    if (cq3Toggle) cq3Toggle.checked = window.settings.poCoverageUseCQ3;
    if (projToggle) projToggle.checked = !!window.settings.projectFilterEnabled;
    if (projList) projList.value = window.settings.projectSkus || '';
    
    if (document.getElementById('healthBasisToggle')) {
        document.getElementById('healthBasisToggle').value = window.settings.optimalHealthBasis || 'KPI';
    }
 
    const healthRadios = document.getElementsByName('invHealthType');
    if (healthRadios) {
        healthRadios.forEach(radio => { radio.checked = (radio.value === window.settings.invHealthType); });
    }
    const invDesc = document.getElementById('invHealthDesc');
    if (invDesc) invDesc.textContent = window.settings.invHealthType === 'mid' ? 'OH < 2M R/R' : 'OH ≥ 6M R/R';
 
    if (typeof updateProjectSkuSet === 'function') updateProjectSkuSet();
    if (document.getElementById('thresholdValue')) document.getElementById('thresholdValue').textContent = window.settings.forecastThreshold;
    if (typeof updatePOCoverageSettingsUI === 'function') updatePOCoverageSettingsUI();
    if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
    const healthBtn = document.getElementById('healthBasisBtn');
    if (healthBtn) {
        const b = window.settings.optimalHealthBasis || 'KPI';
        healthBtn.textContent = b === 'RR' ? 'R/R' : b;
    }
}
 
window.saveSettings = function() {
    const cq3Toggle = document.getElementById('poCoverageUseCQ3');
    if (cq3Toggle) window.settings.poCoverageUseCQ3 = cq3Toggle.checked;
    
    const rrFilterSetting = document.getElementById('rrCategoryFilterSetting');
    if (rrFilterSetting) window.settings.rrFilterRange = window.normalizeRrFilter(rrFilterSetting.value);
    const mSettingSave = document.getElementById('forecastMBasisSetting');
    if (mSettingSave) window.settings.forecastMBasis = mSettingSave.value;
    const catToggleSave = document.getElementById('category1FilterToggle');
    if (catToggleSave) window.settings.category1Only = catToggleSave.checked;
    const mCard = document.getElementById('forecastMBasisToggle');
    if (mCard) mCard.value = window.settings.forecastMBasis;
    if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
 
    const threshSlider = document.getElementById('forecastThreshold');
    if (threshSlider) window.settings.forecastThreshold = parseInt(threshSlider.value, 10);
 
    const healthRadios = document.getElementsByName('invHealthType');
    if (healthRadios) {
        healthRadios.forEach(radio => {
            if (radio.checked) window.settings.invHealthType = radio.value;
        });
    }
 
    const projToggle = document.getElementById('projectFilterToggle');
    const projList = document.getElementById('projectSkuList');
    
    if (projToggle) {
        window.settings.projectFilterEnabled = projToggle.checked;
        localStorage.setItem('localProjectFilterEnabled', projToggle.checked ? 'true' : 'false');
    }
    if (projList) {
        window.settings.projectSkus = projList.value;
        localStorage.setItem('webProjectSkus', projList.value);
    }
 
    if (typeof updateProjectSkuSet === 'function') updateProjectSkuSet();
 
    localStorage.setItem('dashboardSettings', JSON.stringify(window.settings));
    closeSettingsModal();
    
    window.recalcAfterSettings();
};
 
window.recalcAfterSettings = function() {
    if (typeof updateProjectSkuSet === 'function') updateProjectSkuSet();
    if (typeof applyCMFilter === 'function' && window.allRawData && window.allRawData.length) {
        applyCMFilter();
        return;
    }
    if (typeof window.calculateAllKPIs === 'function') window.calculateAllKPIs();
    else if (typeof window.calculateOptimalHealth === 'function') window.calculateOptimalHealth();
};
 
function attachSliderListeners() {
    const threshSlider = document.getElementById('forecastThreshold');
    const poSlider = document.getElementById('poCoveragePeriod');
    const cq3Toggle = document.getElementById('poCoverageUseCQ3');
 
    if (threshSlider) {
        threshSlider.addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            document.getElementById('thresholdValue').textContent = val;
            window.settings.forecastThreshold = val; 
            if (currentData && currentData.length > 0) calculateAllKPIs();
        });
    }
    
    if (poSlider) {
        poSlider.addEventListener('input', (e) => {
            window.settings.poCoveragePeriod = parseInt(e.target.value);
            updatePOCoverageSettingsUI();
            if (currentData && currentData.length > 0) calculateAllKPIs();
        });
    }
 
    if (cq3Toggle) {
        cq3Toggle.addEventListener('change', (e) => {
            window.settings.poCoverageUseCQ3 = e.target.checked;
            updatePOCoverageSettingsUI();
            if (currentData && currentData.length > 0) calculateAllKPIs();
        });
    }
}
 
function openSettingsModal() {
    loadSettings();
    document.getElementById('settingsModal').style.display = 'block';
}
 
function closeSettingsModal() {
    document.getElementById('settingsModal').style.display = 'none';
}
 
if (document.getElementById('settingsBtn')) {
    document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);
}
 
// ==================== RENDER TABLE ====================
function renderTable(data) {
    const table = document.getElementById('dataTable');
    if (!table) return;
    table.innerHTML = '';
    if (!data.length) return;
 
    let html = '<thead><tr>';
    Object.keys(data[0]).forEach(key => html += `<th>${key}</th>`);
    html += '</tr></thead><tbody>';
 
    data.slice(0, 150).forEach(row => {
        html += '<tr>';
        Object.values(row).forEach(val => html += `<td>${val}</td>`);
        html += '</tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
}
 
// ==================== MODAL TABLE PERSISTENCE ====================
function saveModalTables() {
    const tableEl = document.getElementById('detailsTable');
    const titleEl = document.getElementById('modalTitle');
    
    if (tableEl && tableEl.innerHTML) {
        localStorage.setItem('lastModalContent', tableEl.innerHTML);
        localStorage.setItem('lastModalTitle', titleEl ? titleEl.textContent : "");
    }
}
 
function loadModalTables() {
    const savedContent = localStorage.getItem('lastModalContent');
    const savedTitle = localStorage.getItem('lastModalTitle');
    
    if (savedContent) {
        const tableEl = document.getElementById('detailsTable');
        const titleEl = document.getElementById('modalTitle');
        if (tableEl) tableEl.innerHTML = savedContent;
        if (titleEl && savedTitle) titleEl.textContent = savedTitle;
    }
}
 
function closeModal() {
    const modalEl = document.getElementById('detailsModal');
    if (modalEl) modalEl.style.display = 'none';
}
window.closeModal = closeModal;
 
document.addEventListener('mousedown', function(e) {
    document.querySelectorAll('.modal').forEach(modal => {
        if (modal.style.display === 'block' && e.target === modal) {
            modal.style.display = 'none';
        }
    });
});
document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.modal').forEach(modal => {
        if (modal.style.display === 'block') modal.style.display = 'none';
    });
});
 
// ==================== PIE CHART ADD BACK ====================
window.savePieChartData = function(balanced, short, excess) {
    localStorage.setItem('lastPieChart', JSON.stringify({ 
        balanced: balanced, 
        short: short, 
        excess: excess 
    }));
};
 
window.loadPieChartData = function() {
    const saved = localStorage.getItem('lastPieChart');
    if (saved && typeof renderStockBOChart === 'function') {
        const data = JSON.parse(saved);
        // This targets the chart rendering function inside stockIndex.js
        renderStockBOChart(data.balanced, data.short, data.excess);
    }
};
 
window.savePOChartData = function(labels, data, title) {
    localStorage.setItem('lastPOChart', JSON.stringify({ labels: labels || [], data: data || [], title: title || 'Negative PO Coverage' }));
};
 
window.loadPOChartData = function() {
    const saved = localStorage.getItem('lastPOChart');
    if (!saved || typeof renderPOCoverageChart !== 'function') return;
    try {
        const d = JSON.parse(saved);
        renderPOCoverageChart(d.labels || [], d.data || [], d.title || 'Negative PO Coverage');
    } catch (e) {}
};
 
window.saveHealthChartData = function(dataArr, buyerName, basis) {
    localStorage.setItem('lastHealthChart', JSON.stringify({
        dataArr: dataArr || [0, 0, 0, 0, 0],
        buyerName: buyerName || '',
        basis: basis || 'FCST'
    }));
    if (typeof window.saveHealthSnapshot === 'function') {
        window.saveHealthSnapshot(dataArr);
    }
};
 
window.getHealthSnapshots = function() {
    try {
        return JSON.parse(localStorage.getItem('lastHealthByM') || '{}') || {};
    } catch (e) {
        return {};
    }
};
 
window.saveHealthSnapshot = function(dataArr) {
    const key = window.settings?.forecastMBasis || 'blend';
    const all = window.getHealthSnapshots();
    all[key] = {
        optimalHealthValue: document.getElementById('optimalHealthValue')?.textContent || '-%',
        optimalHealthSKUs: document.getElementById('optimalHealthSKUs')?.textContent || '- / - SKUs',
        healthChartValue: document.getElementById('healthChartValue')?.textContent || '-',
        healthChartDetail: document.getElementById('healthChartDetail')?.textContent || 'Critical: - | Total SKUs: -',
        dataArr: dataArr || all[key]?.dataArr || [0, 0, 0, 0, 0],
        buyerName: document.getElementById('buyerSelect')?.value || '',
        rrFilterRange: window.settings?.rrFilterRange || '>=50',
        category1Only: !!window.settings?.category1Only
    };
    localStorage.setItem('lastHealthByM', JSON.stringify(all));
};
 
window.applyHealthSnapshot = function(key) {
    const snap = window.getHealthSnapshots()[key || window.settings?.forecastMBasis || 'blend'];
    if (!snap) return false;
    if (document.getElementById('optimalHealthValue')) document.getElementById('optimalHealthValue').textContent = snap.optimalHealthValue;
    if (document.getElementById('optimalHealthSKUs')) document.getElementById('optimalHealthSKUs').textContent = snap.optimalHealthSKUs;
    if (document.getElementById('healthChartValue')) {
        document.getElementById('healthChartValue').textContent = snap.healthChartValue;
        const n = parseFloat(String(snap.healthChartValue).replace(/,/g, ''));
        document.getElementById('healthChartValue').style.color = n > 0 ? '#e74a3b' : '#1cc88a';
    }
    if (document.getElementById('healthChartDetail')) document.getElementById('healthChartDetail').textContent = snap.healthChartDetail;
    const buyer = document.getElementById('buyerSelect')?.value || '';
    if (buyer && snap.dataArr && typeof window.renderOptimalHealthChart === 'function') {
        window.renderOptimalHealthChart(snap.dataArr, buyer, 'FCST');
    }
    return true;
};
 
window.loadHealthChartData = function() {
    const saved = localStorage.getItem('lastHealthChart');
    if (!saved || typeof window.renderOptimalHealthChart !== 'function') return;
    try {
        const d = JSON.parse(saved);
        window.renderOptimalHealthChart(d.dataArr || [0, 0, 0, 0, 0], d.buyerName || '', d.basis || 'KPI');
    } catch (e) {}
};
 
// window.restoreBottomCharts = function() {
//     const buyer = (document.getElementById('buyerSelect')?.value || localStorage.getItem('lastBuyer') || '').trim();
//     const poChartCard = document.getElementById('poChartCard');
//     const healthChartCard = document.getElementById('healthChartCard');
 
//     if (buyer) {
//         if (poChartCard) poChartCard.classList.add('hidden-card');
//         if (healthChartCard) healthChartCard.classList.remove('hidden-card');
//         if (!(typeof window.applyHealthSnapshot === 'function' && window.applyHealthSnapshot())) {
//             window.loadHealthChartData();
//         }
//     } else {
//         if (poChartCard) poChartCard.classList.remove('hidden-card');
//         if (healthChartCard) healthChartCard.classList.add('hidden-card');
//         window.loadPOChartData();
//     }
// };
window.restoreBottomCharts = function() {
    const poChartCard = document.getElementById('poChartCard');
    const healthChartCard = document.getElementById('healthChartCard');
    if (poChartCard) poChartCard.classList.remove('hidden-card');
    if (healthChartCard) healthChartCard.classList.remove('hidden-card');
    window.loadPOChartData();
    if (!(typeof window.applyHealthSnapshot === 'function' && window.applyHealthSnapshot())) {
        if (typeof window.loadHealthChartData === 'function') window.loadHealthChartData();
    }
};
 
// ==================== RESET DASHBOARD ====================
function resetDashboard() {
    if (confirm("This will clear ALL saved data. Would you like to continue?")) {
        localStorage.clear();
        alert("Dashboard has been reset, please refresh.");
        window.location.reload();
    }
}
 
document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    loadLastResults();      // Load first
    loadModalTables();      // Load saved modals
    initDarkMode();
 
    // Mark initial load complete AFTER loading saved data
    setTimeout(() => {
        isInitialLoad = false;
        if (currentData && currentData.length > 0) {
            calculateAllKPIs();   // Only recalculate if we have real data
        }
    }, 500);
});
 
// ==================== UNIVERSAL SEARCH & SORT ====================
window.attachTableSort = function() {
    const table = document.getElementById('detailsTable');
    if (!table) return;
    const headers = table.querySelectorAll('thead th');
    const tbody = table.querySelector('tbody');
    if (!tbody) return;
 
    let sortCol = -1;
    let sortAsc = true;
    const noSortCols = ['Action', 'Save', 'Remark / Action', 'Reason'];
 
    headers.forEach((th, index) => {
        const headerText = th.textContent.trim();
        if (!noSortCols.includes(headerText) && !th.querySelector('.sort-icon')) {
            th.classList.add('sortable');
            th.innerHTML += ' <span class="sort-icon">↕</span>';
            th.style.cursor = 'pointer';
            th.title = "Click to sort";
            
            th.addEventListener('click', () => {
                const rows = Array.from(tbody.querySelectorAll('tr'));
                if (rows.length === 0 || (rows.length === 1 && rows[0].cells.length === 1)) return;
 
                sortAsc = (sortCol === index) ? !sortAsc : true;
                sortCol = index;
 
                headers.forEach(h => {
                    const icon = h.querySelector('.sort-icon');
                    if (icon) icon.innerHTML = '↕';
                });
                const activeIcon = th.querySelector('.sort-icon');
                if (activeIcon) activeIcon.innerHTML = sortAsc ? '↑' : '↓';
 
                rows.sort((a, b) => {
                    let aText = a.cells[index]?.textContent.trim() || '';
                    let bText = b.cells[index]?.textContent.trim() || '';
                    if (aText === '-' || aText === 'N/A') aText = '';
                    if (bText === '-' || bText === 'N/A') bText = '';
 
                    let aClean = aText.replace(/[^0-9.-]+/g, "");
                    let bClean = bText.replace(/[^0-9.-]+/g, "");
                    let aNum = parseFloat(aClean);
                    let bNum = parseFloat(bClean);
                    let isNum = !isNaN(aNum) && !isNaN(bNum) && aClean !== "" && bClean !== "";
 
                    if (isNum) return sortAsc ? aNum - bNum : bNum - aNum;
                    return sortAsc ? aText.localeCompare(bText) : bText.localeCompare(aText);
                });
 
                tbody.append(...rows);
            });
        }
    });
};
 
window.attachModalSearch = function() {
    const searchInput = document.getElementById('modalSearch');
    if (!searchInput) return;
    searchInput.value = '';
 
    const newSearch = searchInput.cloneNode(true);
    searchInput.parentNode.replaceChild(newSearch, searchInput);
 
    newSearch.addEventListener('input', function(e) {
        const term = e.target.value.toLowerCase();
        const tbody = document.querySelector('#detailsTable tbody');
        if (!tbody) return;
        
        const rows = tbody.querySelectorAll('tr');
        rows.forEach(row => {
            if (row.cells.length === 1) return;
            const text = row.textContent.toLowerCase();
            row.style.display = text.includes(term) ? '' : 'none';
        });
    });
};
 
// Bind observer to auto-apply sort/search when tables are drawn
document.addEventListener('DOMContentLoaded', () => {
    const detailsTable = document.getElementById('detailsTable');
    if (detailsTable) {
        const observer = new MutationObserver(() => {
            if (detailsTable.innerHTML.trim() !== '') {
                window.attachTableSort();
                window.attachModalSearch();
            }
        });
        observer.observe(detailsTable, { childList: true });
    }
});
 
document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('fileInput');
    const dropZone = document.querySelector('.data-control-toolbar') || document.querySelector('.custom-file-upload-btn');
    if (!input || !dropZone) return;
 
    function highlight(on) {
        dropZone.style.outline = on ? '2px dashed #4e73df' : '';
        dropZone.style.outlineOffset = on ? '4px' : '';
    }
 
    ['dragenter', 'dragover'].forEach(evt => {
        dropZone.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            highlight(true);
        });
    });
 
    ['dragleave', 'drop'].forEach(evt => {
        dropZone.addEventListener(evt, (e) => {
            e.preventDefault();
            e.stopPropagation();
            highlight(false);
        });
    });
 
    dropZone.addEventListener('drop', (e) => {
        const file = e.dataTransfer.files && e.dataTransfer.files[0];
        if (!file) return;
        if (!/\.(xlsx|xls)$/i.test(file.name)) {
            alert('Please drop an .xlsx or .xls file.');
            return;
        }
        const dt = new DataTransfer();
        dt.items.add(file);
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
});
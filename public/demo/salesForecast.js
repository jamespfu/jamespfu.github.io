function calculateSalesForecastCoverage() {
    const selectedBuyer = document.getElementById('buyerSelect').value.trim();
    const threshold = window.settings?.forecastThreshold ?? 50;
    const months = 3;
    if (!currentData || currentData.length === 0) {
        if (document.getElementById('salesForecastValue')) {
            document.getElementById('salesForecastValue').textContent = "—";
            document.getElementById('salesForecastSKUs').textContent = "— / — SKUs";
        }
        return;
    }
    let skusThatCover = 0;
    let buyerSKUsWithForecast = 0;
    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        if (buyerInRow === selectedBuyer ||
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            let dynamicForecast = 0;
            for (let i = 1; i <= months; i++) {
                dynamicForecast += parseFloat(row[`Overall Forecast M${i}`] || row[`M${i}`] || 0) || 0;
            }
            if (dynamicForecast >= threshold) {
                buyerSKUsWithForecast++;
                const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
                if (stock >= dynamicForecast) skusThatCover++;
            }
        }
    });
    const coveragePercent = buyerSKUsWithForecast > 0 ? Math.round((skusThatCover / buyerSKUsWithForecast) * 100) + "%" : "—";
    if (document.getElementById('salesForecastValue')) {
        document.getElementById('salesForecastValue').textContent = coveragePercent;
        document.getElementById('salesForecastSKUs').textContent = `${skusThatCover} / ${buyerSKUsWithForecast} SKUs`;
    }
}

function pickRowNum(row, names) {
    for (let i = 0; i < names.length; i++) {
        const v = row[names[i]];
        if (v !== undefined && v !== null && v !== '') {
            const n = parseFloat(String(v).replace(/,/g, ''));
            if (!isNaN(n)) return n;
        }
    }
    const keys = Object.keys(row);
    for (let i = 0; i < names.length; i++) {
        const want = String(names[i]).replace(/\s+/g, '').toUpperCase();
        const hit = keys.find(k => String(k).replace(/\s+/g, '').toUpperCase() === want);
        if (hit) {
            const n = parseFloat(String(row[hit]).replace(/,/g, ''));
            if (!isNaN(n)) return n;
        }
    }
    return 0;
}

function avgForecastMonths(row, fromM, toM) {
    let sum = 0;
    for (let i = fromM; i <= toM; i++) {
        sum += pickRowNum(row, [`Overall Forecast M${i}`, `Forecast M${i}`, `FCST M${i}`, `M${i}`]);
    }
    return sum / (toM - fromM + 1);
}

function avgSdMonths(row, fromM, toM) {
    let sum = 0;
    for (let i = fromM; i <= toM; i++) {
        sum += pickRowNum(row, [
            `SDM${i}`, `SD M${i}`, `SD-M${i}`, `Shortage Demand M${i}`,
            `SD Forecast M${i}`, `Sales Demand M${i}`, `SD ${i}`
        ]);
    }
    return sum / (toM - fromM + 1);
}

function sixMonthAvgFcst(row) {
    return avgForecastMonths(row, 1, 6);
}

function getForecastM(row) {
    const basis = window.settings?.forecastMBasis || 'blend';
    if (basis === 'm3') return avgForecastMonths(row, 1, 3);
    if (basis === 'blend') return 0.5 * avgForecastMonths(row, 1, 3) + 0.5 * avgSdMonths(row, 1, 3);
    return avgForecastMonths(row, 1, 6);
}

function forecastMLabel() {
    const basis = window.settings?.forecastMBasis || 'blend';
    if (basis === 'm3') return '3M Avg FCST';
    if (basis === 'blend') return '0.5 FCST + 0.5 SD';
    return '6M Avg FCST';
}

function getRowCategory(row) {
    const direct = row['SKU Category'] ?? row['SKU Cat'] ?? row['Cat'] ?? row['CAT'] ?? row['Item Category'] ?? row['Category'];
    if (direct !== undefined && direct !== null && String(direct).trim() !== '') {
        return String(direct).trim().toUpperCase();
    }
    const key = Object.keys(row).find(k => /categor/i.test(k));
    if (!key) return '';
    return String(row[key] ?? '').trim().toUpperCase();
}

function isCategory1(row) {
    const cat = getRowCategory(row);
    if (!cat) return false;
    if (cat === '1' || cat === '1.0' || cat === '01') return true;
    if (cat === 'CATEGORY 1' || cat === 'CAT 1' || cat === 'CAT1') return true;
    const n = parseFloat(cat.replace(/[^0-9.]/g, ''));
    return n === 1;
}

function passesHealthSkuFilters(row) {
    const rr = pickRowNum(row, ['Monthly Sold RR', 'Sold RR', 'Monthly RR']);
    const rrFilter = (typeof window.normalizeRrFilter === 'function')
        ? window.normalizeRrFilter(window.settings?.rrFilterRange)
        : (window.settings?.rrFilterRange || '>=50');
    if (rrFilter === '>=50' && rr < 50) return false;
    if (rrFilter === '>=0' && rr < 0) return false;
    if (rrFilter === '<50' && rr >= 50) return false;
    if (window.settings?.category1Only && !isCategory1(row)) return false;
    return true;
}

function classifyInventoryMonths(monthsOfStock) {
    if (monthsOfStock > 6) return { status: "Excess", color: "#ffffff", bgColor: "#b71c1c", bucket: "excess" };
    if (monthsOfStock >= 2) return { status: "Healthy", color: "#ffffff", bgColor: "#1cc88a", bucket: "healthy" };
    if (monthsOfStock >= 1) return { status: "Less Alert", color: "#000000", bgColor: "#f6c23e", bucket: "less" };
    return { status: "Too Low", color: "#ffffff", bgColor: "#e74a3b", bucket: "tooLow" };
}

function isInventoryCoverageHealthy(stock, monthlyRR) {
    const type = window.settings?.invHealthType || 'default';
    if (!(monthlyRR > 0)) return type !== 'mid';
    if (type === 'mid') return stock < (monthlyRR * 2);
    return stock >= (monthlyRR * 6);
}

function getRowPn(row) {
    const direct = row['Item P/N'] || row['P/N'] || row['Item No.'];
    if (direct !== undefined && direct !== null && String(direct).trim() !== '') {
        return String(direct).trim();
    }
    const key = Object.keys(row).find(k => /item.*p\s*\/?\s*n|^p\s*\/\s*n$|item\s*no/i.test(k));
    return key ? String(row[key] || '').trim() : '';
}

function calculateInventoryHealth() {
    const selectedBuyer = document.getElementById('buyerSelect').value.trim();
    if (!currentData || currentData.length === 0) {
        if (document.getElementById('invHealthValue')) {
            document.getElementById('invHealthValue').textContent = "—%";
            document.getElementById('invHealthSKUs').textContent = "— / — SKUs";
        }
        return;
    }
    let totalBuyerSKUs = 0;
    let healthySKUs = 0;
    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        const itemPN = getRowPn(row);
        if (typeof window.isProjectExcludedSku === 'function' && window.isProjectExcludedSku(itemPN)) return;
        if (!selectedBuyer ||
            buyerInRow === selectedBuyer ||
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            const monthlyRR = parseFloat(row["Monthly Sold RR"] || row["Sold RR"] || row["Monthly RR"] || 0) || 0;
            totalBuyerSKUs++;
            const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
            if (isInventoryCoverageHealthy(stock, monthlyRR)) {
                healthySKUs++;
            }
        }
    });
    const healthPercent = totalBuyerSKUs > 0 ? ((healthySKUs / totalBuyerSKUs) * 100).toFixed(1) + "%" : "—%";
    if (document.getElementById('invHealthValue')) {
        document.getElementById('invHealthValue').textContent = healthPercent;
        document.getElementById('invHealthSKUs').textContent = `${healthySKUs} / ${totalBuyerSKUs} SKUs`;
    }
}
let optimalHealthChartInstance = null;

window.renderOptimalHealthChart = function(dataArr, buyerName, basis = 'FCST') {
    setTimeout(() => {
        const ctx = document.getElementById('optimalHealthChart');
        if (!ctx) return;
        const total = dataArr.reduce((a, b) => a + b, 0);
        const hasData = total > 0;
        const bgColors = hasData ? ["#b71c1c", "#1cc88a", "#f6c23e", "#e74a3b"] : ["#e3e6f0"];
        const labels = hasData ? ['Excess (>6M)', 'Healthy [2-6M]', 'Less Alert [1-2M)', 'Too Low (<1M)'] : ['No Data'];
        const plotData = hasData ? dataArr : [1];
        if (optimalHealthChartInstance) optimalHealthChartInstance.destroy();
        optimalHealthChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: { labels: labels, datasets: [{ data: plotData, backgroundColor: bgColors, borderWidth: 2 }] },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: { animateRotate: true, animateScale: false, duration: 800 },
                plugins: {
                    legend: { position: 'bottom', labels: { boxWidth: 12, padding: 15, font: { size: 13 } } },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                if (!hasData) return 'No Data';
                                const val = ctx.raw || 0;
                                const pct = total > 0 ? Math.round((val / total) * 1000) / 10 : 0;
                                return ` ${ctx.label}: ${val} SKUs (${pct}%)`;
                            }
                        }
                    }
                }
            }
        });
    }, 50);
};

window.calculateOptimalHealth = function() {
    const selectedBuyer = document.getElementById('buyerSelect') ? document.getElementById('buyerSelect').value.trim() : "";
    const rrFilter = window.settings?.rrFilterRange || '>=50';
    const basis = 'FCST';
    if (window.settings) window.settings.optimalHealthBasis = basis;
    if (typeof currentData === 'undefined' || !currentData || currentData.length === 0) {
        if (document.getElementById('optimalHealthValue')) {
            document.getElementById('optimalHealthValue').textContent = "—%";
            document.getElementById('optimalHealthSKUs').textContent = "— / — SKUs";
        }
        return;
    }
    let validSKUs = 0, healthyCount = 0;
    let excess = 0, overAlert = 0, healthy = 0, lessAlert = 0, tooLow = 0;
    const filterProjects = window.settings && window.settings.projectFilterEnabled;
    const projectSkus = window.projectSkuSet || new Set();
    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        const itemPN = String(row["Item P/N"] || "").trim();
        if (typeof window.isProjectExcludedSku === 'function' ? window.isProjectExcludedSku(itemPN) : (filterProjects && projectSkus.has(String(itemPN).toUpperCase()))) return;
        if (!selectedBuyer || buyerInRow === selectedBuyer || buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() || buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            if (!passesHealthSkuFilters(row)) return;
            const rr = pickRowNum(row, ['Monthly Sold RR', 'Sold RR', 'Monthly RR']);
            const avgFcst = getForecastM(row);
            const targetValue = avgFcst;
            if (targetValue > 0) {
                validSKUs++;
                const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
                const monthsOfStock = stock / targetValue;
                const cls = classifyInventoryMonths(monthsOfStock);
                if (cls.bucket === 'excess') excess++;
                else if (cls.bucket === 'over') overAlert++;
                else if (cls.bucket === 'healthy') healthy++;
                else if (cls.bucket === 'less') lessAlert++;
                else tooLow++;
                if (cls.bucket === 'healthy') healthyCount++;
            }
        }
    });
    const healthPercent = validSKUs > 0 ? Math.round((healthyCount / validSKUs) * 100) + "%" : "—%";
    if (document.getElementById('optimalHealthValue')) {
        document.getElementById('optimalHealthValue').textContent = healthPercent;
        document.getElementById('optimalHealthSKUs').textContent = `${healthyCount} / ${validSKUs} SKUs`;
    }
    const criticalSKUs = excess + tooLow;
    if (document.getElementById('healthChartValue')) {
        document.getElementById('healthChartValue').textContent = criticalSKUs;
        document.getElementById('healthChartValue').style.color = criticalSKUs > 0 ? '#e74a3b' : '#1cc88a';
    }
    if (document.getElementById('healthChartDetail')) {
        document.getElementById('healthChartDetail').textContent = `Critical: ${criticalSKUs} | Total SKUs: ${validSKUs}`;
    }
    const chartData = [excess, healthy, lessAlert, tooLow];
    if (selectedBuyer) {
        if (typeof window.renderOptimalHealthChart === 'function') {
            window.renderOptimalHealthChart(chartData, selectedBuyer, basis);
        }
        if (typeof window.saveHealthChartData === 'function') {
            window.saveHealthChartData(chartData, selectedBuyer, basis);
        }
    } else if (typeof window.saveHealthSnapshot === 'function') {
        window.saveHealthSnapshot();
    }
};
let _optimalHealthItems = [];
let _optimalHealthBuyer = "";

window.showOptimalHealthDetails = function() {
    const selectedBuyer = document.getElementById('buyerSelect').value.trim();
    const rrFilter = window.settings?.rrFilterRange || '>=50';
    let items = [];
    const filterProjects = window.settings && window.settings.projectFilterEnabled;
    const projectSkus = window.projectSkuSet || new Set();
    if (typeof currentData !== 'undefined' && currentData && currentData.length > 0) {
        currentData.forEach(row => {
            const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
            const itemPN = String(row["Item P/N"] || "").trim();
            if (typeof window.isProjectExcludedSku === 'function' ? window.isProjectExcludedSku(itemPN) : (filterProjects && projectSkus.has(String(itemPN).toUpperCase()))) return;
            if (!selectedBuyer || buyerInRow === selectedBuyer || buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() || buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
                if (!passesHealthSkuFilters(row)) return;
                const rr = pickRowNum(row, ['Monthly Sold RR', 'Sold RR', 'Monthly RR']);
                const avgFcst = getForecastM(row);
                const targetValue = avgFcst;
                if (targetValue > 0) {
                    const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
                    const monthsOfStock = stock / targetValue;
                    const cls = classifyInventoryMonths(monthsOfStock);
                    items.push({ itemPN, buyer: buyerInRow || "N/A", stock, avgFcst, rr, targetValue, monthsOfStock, status: cls.status, color: cls.color, bgColor: cls.bgColor });
                }
            }
        });
    }
    items.sort((a, b) => b.monthsOfStock - a.monthsOfStock);
    _optimalHealthItems = items;
    _optimalHealthBuyer = selectedBuyer;
    document.getElementById('modalTitle').textContent = selectedBuyer ?
    `${selectedBuyer} - Inventory Health (${items.length} SKUs)` :
    `Inventory Health (${items.length} SKUs)`;
    window.renderOptimalHealthTable();
    if (typeof injectModalExportButton === 'function') injectModalExportButton(window.exportOptimalHealthToExcel);
    document.getElementById('detailsModal').style.display = 'block';
};

window.renderOptimalHealthTable = function() {
    const tableEl = document.getElementById('detailsTable');
    if (!tableEl) return;
    let html = `<thead><tr>
        <th>Item P/N</th>
        <th>Buyer</th>
        <th class="numeric">Stock</th>
        <th class="numeric">${forecastMLabel()}</th>
        <th class="numeric">Monthly RR</th>
        <th class="numeric">Stock / ${forecastMLabel()}</th>
        <th style="text-align: center;">Status</th>
    </tr></thead><tbody>`;
    if (_optimalHealthItems && _optimalHealthItems.length > 0) {
        _optimalHealthItems.forEach((item, index) => {
            const rowBg = index % 2 === 0 ? "rgba(0,0,0,0.02)" : "transparent";
            html += `<tr style="background:${rowBg}; border-bottom: 1px solid var(--border-light);">
                <td>${item.itemPN}</td>
                <td>${item.buyer}</td>
                <td class="numeric">${item.stock.toLocaleString()}</td>
                <td class="numeric">${parseFloat(Number(item.avgFcst || item.targetValue || 0).toFixed(1)).toLocaleString()}</td>
                <td class="numeric">${parseFloat(Number(item.rr || 0).toFixed(1)).toLocaleString()}</td>
                <td class="numeric"><strong>${parseFloat(item.monthsOfStock.toFixed(1))}M</strong></td>
                <td style="text-align: center;">
                    <span style="background-color: ${item.bgColor}; color: ${item.color}; padding: 4px 10px; border-radius: 12px; font-weight: 600; font-size: 0.85rem; display: inline-block; min-width: 90px;">
                        ${item.status}
                    </span>
                </td>
            </tr>`;
        });
    } else {
        html += `<tr><td colspan="7" style="text-align:center;padding:40px;color:#666;">No items found.</td></tr>`;
    }
    html += '</tbody>';
    tableEl.innerHTML = html;
};

window.exportOptimalHealthToExcel = async function() {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Inventory Health Forecast');
        const buyer = _optimalHealthBuyer || 'All Buyers';
        const metricName = forecastMLabel();
        const divName = 'Stock/' + metricName + ' (M)';
        const rrFilter = (typeof window.normalizeRrFilter === 'function'
            ? window.normalizeRrFilter(window.settings?.rrFilterRange)
            : (window.settings?.rrFilterRange || '>=50')).replace('>=', '≥').replace('<=', '≤');
        const catNote = window.settings?.category1Only ? ' | Category 1 only' : '';
        window.excelAddTitleBlock(ws, `${buyer} — Inventory Health`, `M basis: ${metricName} | RR: ${rrFilter}${catNote} | ${_optimalHealthItems.length} SKUs`, 6);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', 'Stock', metricName, divName, 'Status']);
        _optimalHealthItems.forEach((item, i) => {
            const row = ws.addRow([item.itemPN, item.buyer, item.stock, parseFloat(item.targetValue.toFixed(1)), parseFloat(item.monthsOfStock.toFixed(1)), item.status]);
            row.height = 18;
            let hexBg = 'FFFFFFFF';
            if (item.status === 'Excess') hexBg = 'FFFFEBEB';
            else if (item.status === 'Over Inventory' || item.status === 'Over Alert') hexBg = 'FFFFF2E6';
            else if (item.status === 'Healthy') hexBg = 'FFECF9F2';
            else if (item.status === 'Less Alert') hexBg = 'FFFFF9E6';
            else if (item.status === 'Too Low') hexBg = 'FFFFF0F0';
            row.eachCell(cell => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: hexBg } }; cell.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } }; cell.alignment = { vertical: 'middle' }; });
            row.getCell(3).numFmt = '#,##0'; row.getCell(4).numFmt = '#,##0.0'; row.getCell(5).numFmt = '#,##0.0';
            let fontColor = 'FF000000';
            if (item.status === 'Excess') fontColor = 'FFB71C1C';
            else if (item.status === 'Over Inventory' || item.status === 'Over Alert') fontColor = 'FFE65100';
            else if (item.status === 'Healthy') fontColor = 'FF1A7A3C';
            else if (item.status === 'Less Alert') fontColor = 'FFB28900';
            else if (item.status === 'Too Low') fontColor = 'FFB71C1C';
            row.getCell(6).font = { bold: true, color: { argb: fontColor } };
        });
        ws.columns = [{width: 30}, {width: 20}, {width: 12}, {width: 16}, {width: 16}, {width: 22}];
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        const mKey = window.settings?.forecastMBasis || 'blend';
        await window.excelDownload(wb, `Inventory_Health_${mKey}_${buyer.replace(/\s+/g, '_')}_${window.excelDateStamp()}.xlsx`);
    } catch (err) { alert('Export failed: ' + err.message); } finally { window.excelExportEnd(origHTML); }
};
let _salesForecastItems = [];
let _salesForecastBuyer = "";
let _invHealthItems = [];
let _invHealthBuyer = "";

window.showSalesForecastDetails = function() {
    const selectedBuyer = document.getElementById('buyerSelect') ? document.getElementById('buyerSelect').value.trim() : "";
    const threshold = window.settings?.forecastThreshold ?? 50;
    const months = 3;
    const items = [];
    if (typeof currentData !== 'undefined' && currentData && currentData.length > 0) {
        currentData.forEach(row => {
            const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
            const itemPN = String(row["Item P/N"] || "").trim();
            if (typeof window.isProjectExcludedSku === 'function' && window.isProjectExcludedSku(itemPN)) return;
            if (!selectedBuyer ||
                buyerInRow === selectedBuyer ||
                buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
                buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
                let dynamicForecast = 0;
                for (let i = 1; i <= months; i++) {
                    dynamicForecast += parseFloat(row[`Overall Forecast M${i}`] || row[`M${i}`] || 0) || 0;
                }
                if (dynamicForecast >= threshold) {
                    const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
                    const coverage = dynamicForecast > 0 ? Math.round((stock / dynamicForecast) * 100) : 0;
                    items.push({
                        itemPN: itemPN || "N/A",
                        buyer: buyerInRow || "N/A",
                        stock: Math.round(stock),
                        fcst3M: Math.round(dynamicForecast),
                        coverage,
                        status: stock >= dynamicForecast ? "Can Cover" : "Cannot Cover"
                    });
                }
            }
        });
    }
    items.sort((a, b) => a.coverage - b.coverage || b.fcst3M - a.fcst3M);
    _salesForecastItems = items;
    _salesForecastBuyer = selectedBuyer;
    let html = `<thead><tr>
        <th>Item P/N</th><th>Buyer</th><th class="numeric">Stock</th><th class="numeric">3M FCST</th><th class="numeric">Coverage %</th><th>Status</th>
    </tr></thead><tbody>`;
    items.forEach(item => {
        const bgColor  = item.status === "Can Cover" ? "rgba(40,167,69,0.1)" : "rgba(220,53,69,0.1)";
        const txtColor = item.status === "Can Cover" ? "#28a745" : "#dc3545";
        html += `<tr style="background:${bgColor};">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric">${item.stock.toLocaleString()}</td>
            <td class="numeric">${item.fcst3M.toLocaleString()}</td>
            <td class="numeric"><strong>${item.coverage}%</strong></td>
            <td style="color:${txtColor};"><strong>${item.status}</strong></td>
        </tr>`;
    });
    if (items.length === 0) {
        html += `<tr><td colspan="6" style="text-align:center;padding:40px;color:#666;">No SKUs with 3M FCST ≥ ${threshold} units for this selection.</td></tr>`;
    }
    html += '</tbody>';
    document.getElementById('modalTitle').textContent = selectedBuyer ?
        `${selectedBuyer} - Sales Forecast Coverage (${items.length} SKUs)` :
        `Sales Forecast Coverage (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    if (typeof injectModalExportButton === 'function') injectModalExportButton(exportSalesForecastToExcel);
    document.getElementById('detailsModal').style.display = 'block';
};

async function exportSalesForecastToExcel() {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Sales Forecast Coverage');
        const buyer = _salesForecastBuyer || 'All Buyers';
        const items = _salesForecastItems;
        const now = new Date().toLocaleString();
        window.excelAddTitleBlock(ws, buyer + ' — Sales Forecast Coverage | Stock vs 3M FCST', 'Exported: ' + now + '  |  ' + items.length + ' SKUs', 6);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', 'Stock', '3M FCST', 'Coverage %', 'Status']);
        items.forEach((item, i) => {
            const canCover = item.status === 'Can Cover';
            const bgColor  = canCover ? (i%2===0 ? 'FFF0FFF4' : 'FFE6F9EC') : (i%2===0 ? 'FFFFF0F0' : 'FFFCE4EC');
            const row = ws.addRow([item.itemPN, item.buyer, item.stock, item.fcst3M, item.coverage, item.status]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } };
                cell.alignment = { vertical: 'middle' };
            });
            row.getCell(3).numFmt = '#,##0';
            row.getCell(4).numFmt = '#,##0';
            const covCell = row.getCell(5);
            covCell.numFmt = '0"%"';
            covCell.font = { bold: true, color: { argb: canCover ? 'FF1A7A3C' : 'FFB71C1C' } };
            row.getCell(6).font = { bold: true, color: { argb: canCover ? 'FF1A7A3C' : 'FFB71C1C' } };
        });
        ws.columns = [{width: 30}, {width: 20}, {width: 12}, {width: 12}, {width: 13}, {width: 14}];
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        await window.excelDownload(wb, 'Sales_Forecast_Coverage_' + buyer.replace(/\s+/g,'_') + '_' + window.excelDateStamp() + '.xlsx');
    } catch(err) { alert('Export failed: ' + err.message); }
    finally { window.excelExportEnd(origHTML); }
}

window.showInvHealthDetails = function() {
    const selectedBuyer = document.getElementById('buyerSelect') ? document.getElementById('buyerSelect').value.trim() : "";
    const type = window.settings?.invHealthType || 'default';
    const items = [];
    if (typeof currentData !== 'undefined' && currentData && currentData.length > 0) {
        currentData.forEach(row => {
            const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
            const itemPN = typeof getRowPn === 'function' ? getRowPn(row) : String(row["Item P/N"] || "").trim();
            if (typeof window.isProjectExcludedSku === 'function' && window.isProjectExcludedSku(itemPN)) return;
            if (!selectedBuyer ||
                buyerInRow === selectedBuyer ||
                buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
                buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
                const monthlyRR = parseFloat(row["Monthly Sold RR"] || row["Sold RR"] || row["Monthly RR"] || 0) || 0;
                const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
                const capMonths = type === 'mid' ? 2 : 6;
                const rrCap = monthlyRR * capMonths;
                const monthsOfRR = monthlyRR > 0 ? stock / monthlyRR : Infinity;
                const healthy = isInventoryCoverageHealthy(stock, monthlyRR);
                items.push({
                    itemPN: itemPN || "N/A",
                    buyer: buyerInRow || "N/A",
                    stock: Math.round(stock),
                    monthlyRR,
                    rrCap,
                    capMonths,
                    monthsOfRR,
                    status: healthy ? "Meets Rule" : "Does Not Meet"
                });
            }
        });
    }
    items.sort((a, b) => a.monthsOfRR - b.monthsOfRR);
    _invHealthItems = items;
    _invHealthBuyer = selectedBuyer;
    const capLabel = type === 'mid' ? '2M RR Cap' : '6M RR Cap';
    let html = `<thead><tr>
        <th>Item P/N</th><th>Buyer</th><th class="numeric">Stock</th><th class="numeric">Monthly RR</th><th class="numeric">${capLabel}</th><th class="numeric">Stock/RR (Months)</th>
    </tr></thead><tbody>`;
    items.forEach(item => {
        const meets = item.status === "Meets Rule";
        const bgColor  = meets ? "rgba(40,167,69,0.08)" : "rgba(220,53,69,0.08)";
        html += `<tr style="background:${bgColor};">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric">${item.stock.toLocaleString()}</td>
            <td class="numeric">${parseFloat(item.monthlyRR.toFixed(1)).toLocaleString()}</td>
            <td class="numeric">${Math.round(item.rrCap).toLocaleString()}</td>
            <td class="numeric"><strong>${isFinite(item.monthsOfRR) ? parseFloat(item.monthsOfRR.toFixed(1)).toLocaleString() : '∞'}</strong></td>
        </tr>`;
    });
    if (items.length === 0) {
        html += `<tr><td colspan="6" style="text-align:center;padding:40px;color:#666;">No SKUs found for this selection.</td></tr>`;
    }
    html += '</tbody>';
    document.getElementById('modalTitle').textContent = selectedBuyer ?
        `${selectedBuyer} - Inventory Coverage (${items.length} SKUs)` :
        `Inventory Coverage (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    if (typeof injectModalExportButton === 'function') injectModalExportButton(exportInvHealthToExcel);
    document.getElementById('detailsModal').style.display = 'block';
};

async function exportInvHealthToExcel() {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Inventory Coverage');
        const buyer = _invHealthBuyer || 'All Buyers';
        const items = _invHealthItems;
        const now = new Date().toLocaleString();
        const type = window.settings?.invHealthType || 'default';
        const ruleLabel = type === 'mid' ? 'OH < 2M R/R' : 'OH ≥ 6M R/R';
        window.excelAddTitleBlock(ws, buyer + ' — Inventory Coverage', 'Rule: ' + ruleLabel + '  |  Exported: ' + now + '  |  ' + items.length + ' SKUs', 6);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', 'Stock', 'Monthly RR', type === 'mid' ? '2M RR Cap' : '6M RR Cap', 'Stock/RR (Months)']);
        items.forEach((item, i) => {
            const meets = item.status === 'Meets Rule';
            const bgColor  = meets ? (i%2===0 ? 'FFF0FFF4' : 'FFE6F9EC') : (i%2===0 ? 'FFFFF0F0' : 'FFFCE4EC');
            const monthsVal = isFinite(item.monthsOfRR) ? parseFloat(item.monthsOfRR.toFixed(1)) : '∞';
            const row = ws.addRow([item.itemPN, item.buyer, item.stock, parseFloat(item.monthlyRR.toFixed(1)), Math.round(item.rrCap || 0), monthsVal]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } };
                cell.alignment = { vertical: 'middle' };
            });
            row.getCell(3).numFmt = '#,##0';
            row.getCell(4).numFmt = '#,##0.0';
            row.getCell(5).numFmt = '#,##0.0';
            row.getCell(6).font = { bold: true, color: { argb: meets ? 'FF1A7A3C' : 'FFB71C1C' } };
        });
        ws.columns = [{width: 30}, {width: 20}, {width: 12}, {width: 14}, {width: 16}, {width: 16}];
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        await window.excelDownload(wb, 'Inventory_Coverage_' + buyer.replace(/\s+/g,'_') + '_' + window.excelDateStamp() + '.xlsx');
    } catch(err) { alert('Export failed: ' + err.message); }
    finally { window.excelExportEnd(origHTML); }
}

document.addEventListener('click', function(e) {
    const salesBtn = e.target.closest('#viewSalesForecastDetails');
    if (salesBtn) {
        e.preventDefault();
        if (typeof showSalesForecastDetails === 'function') {
            showSalesForecastDetails();
        }
    }
    const invHealthBtn = e.target.closest('#viewInvHealthDetails');
    if (invHealthBtn) {
        e.preventDefault();
        if (typeof showInvHealthDetails === 'function') {
            showInvHealthDetails();
        }
    }
    const optimalBtn = e.target.closest('#viewOptimalHealthDetails');
    if (optimalBtn) {
        e.preventDefault();
        if (typeof showOptimalHealthDetails === 'function') {
            showOptimalHealthDetails(false);
        }
    }
    const healthChartBtn = e.target.closest('#viewHealthChartDetails');
    if (healthChartBtn) {
        e.preventDefault();
        if (typeof showOptimalHealthDetails === 'function') {
            showOptimalHealthDetails(false);
        }
    }
});
// DIO vs Percentage for Inventory Health
// DIO = (OH + FG OH) / avg monthly forecast x 30 (same definition as the Median DIO chart).
// The forecast basis follows the M1-M3 / M1-M6 / Blend setting; active SKUs = Monthly RR >= 5.
window.healthMetric = 'pct';
window.setHealthMetric = function(val) {
    window.healthMetric = val || 'pct';
    const rangeEl = document.getElementById('optimalHealthRange');
    const sel = document.getElementById('healthMetricToggle');
    if (sel && sel.value !== window.healthMetric) sel.value = window.healthMetric;
    if (window.healthMetric !== 'dio') {
        const valEl = document.getElementById('optimalHealthValue');
        if (valEl) valEl.style.color = '';
    }
    if (typeof window.updateOptimalHealthDesc === 'function') window.updateOptimalHealthDesc();
    if (typeof window.calculateOptimalHealth === 'function') window.calculateOptimalHealth();
};

(function() {
    const orig = window.calculateOptimalHealth;
    window.calculateOptimalHealth = function() {
        if (orig) orig.apply(this, arguments);
        if (window.healthMetric !== 'dio') return;
        if (typeof currentData === 'undefined' || !currentData.length) return;
        const selectedBuyer = document.getElementById('buyerSelect')?.value.trim() || '';
        let within90 = 0, total = 0;
        const dios = [];
        currentData.forEach(row => {
            const buyer = String(row.Buyer || row.Resp || '').trim();
            if (selectedBuyer && buyer.toUpperCase() !== selectedBuyer.toUpperCase() && !buyer.toUpperCase().includes(selectedBuyer.toUpperCase())) return;
            if (typeof window.isProjectExcludedSku === 'function' && window.isProjectExcludedSku(getRowPn(row))) return;
            const rr = parseFloat(row['Monthly Sold RR'] || 0) || 0;
            if (rr < 5) return;  // active SKUs only
            const fcst = getForecastM(row);
            const stock = (parseFloat(row.OH || 0) || 0) + (parseFloat(row['FG OH'] || 0) || 0);
            if (stock > 0 && fcst > 0) {
                const dio = (stock / fcst) * 30;
                dios.push(dio);
                total++;
                if (dio <= 90) within90++;
            }
        });
        dios.sort((a, b) => a - b);
        const med = dios.length ? Math.round(dios[dios.length >> 1]) : 0;
        const pct = total ? Math.round((within90 / total) * 100) : 0;
        const valEl = document.getElementById('optimalHealthValue');
        const skuEl = document.getElementById('optimalHealthSKUs');
        if (valEl) { valEl.textContent = pct + '%'; valEl.style.color = '#1a73e8'; }
        if (skuEl) skuEl.textContent = `${within90} / ${total} SKUs ≤ 90d | median ${med}d`;
    };
})();

// The page always opens on "% Healthy"; keep the toggle in step if the browser restored an old selection.
document.addEventListener('DOMContentLoaded', () => {
    const sel = document.getElementById('healthMetricToggle');
    if (sel) sel.value = 'pct';
});

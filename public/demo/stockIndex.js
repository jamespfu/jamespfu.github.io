let stockBOChartInstance = null;
let _fcstItems = [];
let _rrItems   = [];

function calculateStockIndexAverage() {
    const selectedBuyer = buyerSelect.value.trim();
    let displayBuyerName = selectedBuyer;
    if (currentData.length === 0) {
        ['buyerNameDisplay','avgValue','rowCount'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = "—";
        });
        if (document.getElementById('fcstIndexAvgValue')) document.getElementById('fcstIndexAvgValue').textContent = "—%";
        if (document.getElementById('fcstIndexPercent'))  document.getElementById('fcstIndexPercent').innerHTML  = "Avg Index: —";
        if (document.getElementById('rrIndexAvgValue'))   document.getElementById('rrIndexAvgValue').textContent = "—%";
        if (document.getElementById('rrIndexPercent'))    document.getElementById('rrIndexPercent').innerHTML    = "— / — SKUs";
        renderStockBOChart(0, 0, 0);
        _fcstItems = [];
        _rrItems   = [];
        return;
    }
    const threshold = window.settings ? Number(window.settings.forecastThreshold) || 0 : 50;
    let itemsAll  = [];
    _fcstItems    = [];
    _rrItems      = [];
    let balanced  = 0, short = 0, excess = 0;
    currentData.forEach(row => {
        const rawBuyerName = String(row["Buyer"] || row["Resp"] || "").trim();
        if (!(rawBuyerName === selectedBuyer ||
              rawBuyerName.toUpperCase() === selectedBuyer.toUpperCase() ||
              rawBuyerName.toUpperCase().includes(selectedBuyer.toUpperCase()))) return;
        if (selectedBuyer && displayBuyerName === selectedBuyer && rawBuyerName) {
            displayBuyerName = rawBuyerName;
        }
        const oh    = parseFloat(row["OH"]    || 0) || 0;
        const fgOH  = parseFloat(row["FG OH"] || 0) || 0;
        const stock = oh + fgOH;
        const fcstM1 = parseFloat(row["Overall Forecast M1"] || row["M1"] || 0) || 0;
        const fcstM2 = parseFloat(row["Overall Forecast M2"] || row["M2"] || 0) || 0;
        const fcstM3 = parseFloat(row["Overall Forecast M3"] || row["M3"] || 0) || 0;
        const fcst3M = fcstM1 + fcstM2 + fcstM3;
        const rrM1 = parseFloat(row["Usage UM1"] || 0) || 0;
        const rrM2 = parseFloat(row["Usage UM2"] || 0) || 0;
        const rrM3 = parseFloat(row["Usage UM3"] || 0) || 0;
        const rr3M = rrM1 + rrM2 + rrM3;
        const m4 = parseFloat(row["Overall Forecast M4"] || row["M4"] || 0) || 0;
        const m5 = parseFloat(row["Overall Forecast M5"] || row["M5"] || 0) || 0;
        const m6 = parseFloat(row["Overall Forecast M6"] || row["M6"] || 0) || 0;
        const totalDemand = fcstM1 + fcstM2 + fcstM3 + m4 + m5 + m6;
        const indexFCST = parseFloat(row["Index For FCST"] || row["Stock Index (M)"] || 0) || 0;
        const indexRR   = parseFloat(row["Index for Sold RR"] || 0) || 0;
        const base = {
            itemPN:     row["Item P/N"] || "N/A",
            buyer:     rawBuyerName || "N/A",
            stock:     Math.round(stock),
            fcstIndex: indexFCST,
            rrIndex:   indexRR,
            demand:    totalDemand
        };
        itemsAll.push(base);
        if (fcst3M >= threshold) {
            const fcst3MR = Math.round(fcst3M);
            _fcstItems.push({
                ...base,
                fcst3M:   fcst3MR,
                coverage: fcst3MR > 0 ? Math.round((stock / fcst3MR) * 100) : 0,
                status:   stock >= fcst3MR ? "Can Cover" : "Cannot Cover"
            });
        }
        if (fcst3M >= threshold && rr3M > 0) {
            const rr3MR = Math.round(rr3M);
            _rrItems.push({
                ...base,
                rr3M:     rr3MR,
                coverage: rr3MR > 0 ? Math.round((stock / rr3MR) * 100) : 0,
                status:   stock >= rr3MR ? "Can Cover" : "Cannot Cover"
            });
        }
        const bo = parseFloat(row["Overall B/O Total"] || row["Overall B/O"] || row["BO"] || 0) || 0;
        if (bo > 0) {
            const diff = stock - bo;
            if (Math.abs(diff) <= 50) balanced++;
            else if (diff < 0) short++;
            else excess++;
        }
    });
    if (document.getElementById('buyerNameDisplay')) {
        document.getElementById('buyerNameDisplay').textContent = displayBuyerName || "All Buyers";
    }
    itemsAll.sort((a, b) => {
        if (b.demand !== a.demand) return b.demand - a.demand;
        if (b.fcstIndex !== a.fcstIndex) return b.fcstIndex - a.fcstIndex;
        return a.itemPN.localeCompare(b.itemPN);
    });
    const top20    = itemsAll.slice(0, 20);
    const avgTop20 = top20.length > 0 ? (top20.reduce((s, i) => s + i.fcstIndex, 0) / top20.length).toFixed(2) : "N/A";
    if (document.getElementById('avgValue'))  document.getElementById('avgValue').textContent  = avgTop20;
    if (document.getElementById('rowCount'))  document.getElementById('rowCount').textContent  = `Based on Top ${top20.length} Demand Items`;
    const okFCST   = _fcstItems.filter(i => i.status === "Can Cover").length;
    const percFCST = _fcstItems.length > 0 ? Math.round((okFCST / _fcstItems.length) * 100) : 0;
    const avgFCST  = _fcstItems.length > 0 ? (_fcstItems.reduce((s, i) => s + i.fcstIndex, 0) / _fcstItems.length).toFixed(2) : "N/A";
    if (document.getElementById('fcstIndexAvgValue')) document.getElementById('fcstIndexAvgValue').textContent = `${percFCST}%`;
    if (document.getElementById('fcstIndexPercent'))  document.getElementById('fcstIndexPercent').innerHTML   = `${okFCST} / ${_fcstItems.length} SKUs covered | Avg Index: ${avgFCST}`;
    const okRR   = _rrItems.filter(i => i.status === "Can Cover").length;
    const percRR = _rrItems.length > 0 ? Math.round((okRR / _rrItems.length) * 100) : 0;
    if (document.getElementById('rrIndexAvgValue')) document.getElementById('rrIndexAvgValue').textContent = `${percRR}%`;
    if (document.getElementById('rrIndexPercent'))  document.getElementById('rrIndexPercent').innerHTML   = `${okRR} / ${_rrItems.length} SKUs`;
    renderStockBOChart(balanced, short, excess);
    if (typeof savePieChartData === 'function') savePieChartData(balanced, short, excess);
}

window.showFCSTDetails = function() {
    const selectedBuyer = buyerSelect.value.trim();
    const threshold = window.settings ? Number(window.settings.forecastThreshold) || 0 : 50;
    const items = [..._fcstItems].sort((a, b) => a.coverage - b.coverage || b.fcst3M - a.fcst3M);
    let html = `<thead><tr>
        <th>Item P/N</th><th>Buyer</th><th class="numeric">Stock</th><th class="numeric">3M FCST</th><th class="numeric">Coverage %</th><th>Status</th>
    </tr></thead><tbody>`;
    items.forEach((item, idx) => {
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
        html += `<tr><td colspan="6" style="text-align:center;padding:40px;color:#666;">
            No SKUs with 3M FCST ≥ ${threshold} units for this buyer.
        </td></tr>`;
    }
    html += '</tbody>';
    document.getElementById('modalTitle').textContent = selectedBuyer ?
    `${selectedBuyer} - FCST Coverage (${items.length} SKUs)` : `FCST Coverage (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    injectModalExportButton(() => exportStockFCSTToExcel(selectedBuyer, items));
    document.getElementById('detailsModal').style.display = 'block';
    if (typeof saveModalTables === 'function') saveModalTables();
};

window.showRRDetails = function() {
    const selectedBuyer = buyerSelect.value.trim();
    const threshold = window.settings ? Number(window.settings.forecastThreshold) || 0 : 50;
    const items = [..._rrItems].sort((a, b) => a.coverage - b.coverage || b.rr3M - a.rr3M);
    let html = `<thead><tr>
        <th>Item P/N</th><th>Buyer</th><th class="numeric">Stock</th><th class="numeric">3M Usage</th><th class="numeric">Coverage %</th><th>Status</th>
    </tr></thead><tbody>`;
    items.forEach((item, idx) => {
        const bgColor  = item.status === "Can Cover" ? "rgba(40,167,69,0.1)" : "rgba(220,53,69,0.1)";
        const txtColor = item.status === "Can Cover" ? "#28a745" : "#dc3545";
        html += `<tr style="background:${bgColor};">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric">${item.stock.toLocaleString()}</td>
            <td class="numeric">${item.rr3M.toLocaleString()}</td>
            <td class="numeric"><strong>${item.coverage}%</strong></td>
            <td style="color:${txtColor};"><strong>${item.status}</strong></td>
        </tr>`;
    });
    if (items.length === 0) {
        html += `<tr><td colspan="6" style="text-align:center;padding:40px;color:#666;">
            No SKUs with 3M FCST ≥ ${threshold} units for this buyer.
        </td></tr>`;
    }
    html += '</tbody>';
    document.getElementById('modalTitle').textContent = selectedBuyer ?
    `${selectedBuyer} - Run Rate Coverage (${items.length} SKUs)` : `Run Rate Coverage (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    injectModalExportButton(() => exportStockRRToExcel(selectedBuyer, items));
    document.getElementById('detailsModal').style.display = 'block';
    if (typeof saveModalTables === 'function') saveModalTables();
};

async function exportStockFCSTToExcel(buyer, items) {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        wb.creator = 'PCBA Team Dashboard';
        const ws = wb.addWorksheet('FCST Coverage');
        const now = new Date().toLocaleString();
        buyer = buyer || 'All Buyers';
        window.excelAddTitleBlock(ws,
            buyer + ' — FCST Coverage | Stock vs 3M Forecast',
            'Exported: ' + now + '  |  ' + items.length + ' SKUs', 6);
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
            covCell.numFmt    = '0"%"';
            covCell.font      = { bold: true, color: { argb: canCover ? 'FF1A7A3C' : 'FFB71C1C' } };
            covCell.alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(6).font = { bold: true, color: { argb: canCover ? 'FF1A7A3C' : 'FFB71C1C' } };
        });
        ws.getColumn(1).width = 30; ws.getColumn(2).width = 20;
        ws.getColumn(3).width = 12; ws.getColumn(4).width = 12;
        ws.getColumn(5).width = 13; ws.getColumn(6).width = 14;
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        await window.excelDownload(wb,
            'FCST_Coverage_' + buyer.replace(/\s+/g,'_') + '_' + window.excelDateStamp() + '.xlsx');
    } catch(err) { console.error(err); alert('Export failed: ' + err.message); }
    finally { window.excelExportEnd(origHTML); }
}

async function exportStockRRToExcel(buyer, items) {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        wb.creator = 'PCBA Team Dashboard';
        const ws = wb.addWorksheet('Run Rate Coverage');
        const now = new Date().toLocaleString();
        buyer = buyer || 'All Buyers';
        window.excelAddTitleBlock(ws,
            buyer + ' — Stock vs 3M Run Rate Coverage',
            'Exported: ' + now + '  |  ' + items.length + ' SKUs', 6);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', 'Stock', '3M Usage', 'Coverage %', 'Status']);
        items.forEach((item, i) => {
            const canCover = item.status === 'Can Cover';
            const bgColor  = canCover ? (i%2===0 ? 'FFF0FFF4' : 'FFE6F9EC') : (i%2===0 ? 'FFFFF0F0' : 'FFFCE4EC');
            const row = ws.addRow([item.itemPN, item.buyer, item.stock, item.rr3M, item.coverage, item.status]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } };
                cell.alignment = { vertical: 'middle' };
            });
            row.getCell(3).numFmt = '#,##0';
            row.getCell(4).numFmt = '#,##0';
            const covCell = row.getCell(5);
            covCell.numFmt    = '0"%"';
            covCell.font      = { bold: true, color: { argb: canCover ? 'FF1A7A3C' : 'FFB71C1C' } };
            covCell.alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(6).font = { bold: true, color: { argb: canCover ? 'FF1A7A3C' : 'FFB71C1C' } };
        });
        ws.getColumn(1).width = 30; ws.getColumn(2).width = 20;
        ws.getColumn(3).width = 12; ws.getColumn(4).width = 12;
        ws.getColumn(5).width = 13; ws.getColumn(6).width = 14;
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        await window.excelDownload(wb,
            'RR_Coverage_' + buyer.replace(/\s+/g,'_') + '_' + window.excelDateStamp() + '.xlsx');
    } catch(err) { console.error(err); alert('Export failed: ' + err.message); }
    finally { window.excelExportEnd(origHTML); }
}

function renderStockBOChart(balanced, short, excess) {
    const ctx = document.getElementById('stockBOChart');
    if (!ctx) return;
    if (stockBOChartInstance) stockBOChartInstance.destroy();
    const total   = balanced + short + excess;
    const hasData = total > 0;
    stockBOChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Balanced (±50)', 'Stock Short', 'Stock Excess'],
            datasets: [{
                data: hasData ? [balanced, short, excess] : [1, 1, 1],
                backgroundColor: hasData ? ['#4e73df', '#e74a3b', '#1cc88a'] : ['#ddd', '#ddd', '#ddd'],
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { animateRotate: true, animateScale: false, duration: 1000 },
            plugins: {
                legend: { position: 'bottom', labels: { boxWidth: 12, padding: 15, font: { size: 13 } } },
                tooltip: { callbacks: { label: (ctx) => hasData ? ctx.label + ': ' + ctx.raw : 'No Data' } }
            }
        }
    });
}
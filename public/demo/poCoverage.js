// poCoverage.js - Web Version (With Bar Chart Toggling for All Buyers vs Individual Buyer)

let poCoverageChartInstance = null;

function getCMFromBuyerName(buyer) {
    const map = window.CM_BUYER_MAP || {
        'ALPHA': ['JAMES FU', 'JOHN DOE'],
        'BETA': ['MICHAEL SALUD', 'NEIL KIM', 'DAVID LOPEZ'],
        'GAMMA': ['ELIZABETH LEE', 'HENRY ZHAO', 'RACHEL BELL', 'JASON SMITH'],
        'DELTA': ['ROHAN SHARMA', 'TAYLOR BRIGGS']
    };
    const names = { ALPHA: 'HOPPER', BETA: 'BLACKWELL', GAMMA: 'GRACE', DELTA: 'RUBIN' };
    const upperBuyer = buyer.toUpperCase();
    for (const [cm, buyers] of Object.entries(map)) {
        if (buyers.map(b => b.toUpperCase()).includes(upperBuyer)) return names[cm] || cm;
    }
    return "Unmapped";
}

function getPOColumnValue(row, period, useCQ3) {
    if (useCQ3) {
        return parseFloat(row["PO Coverage CQ3"] || row["CQ3"] || row["CQ 3"] || row["BK"] || 0);
    } else {
        return parseFloat(row[`PO Coverage CM${period}`] || row[`PO Coverage M${period}`] || row[`M${period}`] || 0);
    }
}

window.renderPOCoverageChart = function(labels, data, title) {
    const ctx = document.getElementById('poCoverageChart');
    if (!ctx) return;
    
    const titleEl = document.getElementById('poChartTitle');
    if (titleEl) titleEl.textContent = title;

    const hasData = data && data.length > 0 && data.some(v => v > 0);
    let sortedLabels = labels, sortedData = data;

    if (hasData) {
        const combined = labels.map((label, index) => ({ label, value: data[index] }));
        combined.sort((a, b) => b.value - a.value);
        sortedLabels = combined.map(item => item.label);
        sortedData = combined.map(item => item.value);
    }

    if (poCoverageChartInstance) poCoverageChartInstance.destroy();

    poCoverageChartInstance = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: hasData ? sortedLabels : ['No Data'],
            datasets: [{
                label: 'Negative SKUs',
                data: hasData ? sortedData : [0],
                backgroundColor: hasData ? '#e74a3b' : '#ddd',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false, animation: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => hasData ? ctx.raw + ' SKUs' : 'No Data' } } },
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
    });
};

// function calculatePOCoverage() {
//     const selectedBuyer = buyerSelect ? buyerSelect.value.trim() : ""; 
//     const poChartCard = document.getElementById('poChartCard');
//     const healthChartCard = document.getElementById('healthChartCard');
//     const boCard = document.querySelector('.bottom-card:not(#poChartCard):not(#healthChartCard)');

//     // Correct toggle: Individual buyer shows Health Chart, All Buyers shows PO Chart
//     // if (selectedBuyer && selectedBuyer !== "") {
//     //     if (poChartCard) poChartCard.classList.add('hidden-card');
//     //     if (healthChartCard) healthChartCard.classList.remove('hidden-card');
//     //     if (boCard) boCard.style.gridColumn = "auto";
//     // } else {
//     //     if (poChartCard) poChartCard.classList.remove('hidden-card');
//     //     if (healthChartCard) healthChartCard.classList.add('hidden-card');
//     //     if (boCard) boCard.style.gridColumn = "auto";
//     // }
//     if (selectedBuyer && selectedBuyer !== "") {
//         if (poChartCard) poChartCard.classList.add('hidden-card');
//         if (boCard) boCard.style.gridColumn = "auto";
//     } else {
//         if (poChartCard) poChartCard.classList.remove('hidden-card');
//         if (boCard) boCard.style.gridColumn = "auto";
//     }
    
//     const period = window.settings ? Number(window.settings.poCoveragePeriod) || 6 : 6;
//     const useCQ3 = window.settings && window.settings.poCoverageUseCQ3 !== undefined ? window.settings.poCoverageUseCQ3 : true;
//     const filterProjects = window.settings && window.settings.projectFilterEnabled;
//     const projectSkus = window.projectSkuSet || new Set();

//     if (currentData.length === 0) {
//         document.getElementById('poCoverageValue').textContent = "-";
//         document.getElementById('poCoverageSKUs').textContent = "- SKUs";
//         if (!selectedBuyer && typeof renderPOCoverageChart === 'function') renderPOCoverageChart(['No Data'], [0], "Negative PO Coverage");
//         return;
//     }

//     let totalNegativeSum = 0;
//     let negativeSKUCount = 0;
//     let cmCounts = {};
//     let buyerCounts = {};

//     currentData.forEach(row => {
//         const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
//         const buyerUpper = buyerInRow.toUpperCase();
//         const itemPN = String(row["Item P/N"] || "").trim();

//         if (typeof window.isProjectExcludedSku === 'function' ? window.isProjectExcludedSku(itemPN) : (filterProjects && projectSkus.has(itemPN))) return;

//         if (!selectedBuyer || buyerInRow === selectedBuyer || buyerUpper === selectedBuyer.toUpperCase() || buyerUpper.includes(selectedBuyer.toUpperCase())) {
//             let targetValue = getPOColumnValue(row, period, useCQ3);
//             if (!isNaN(targetValue) && targetValue < 0) {
//                 totalNegativeSum += targetValue;
//                 negativeSKUCount++;

//                 if (!selectedBuyer) {
//                     const cm = getCMFromBuyerName(buyerUpper);
//                     cmCounts[cm] = (cmCounts[cm] || 0) + 1;
//                     buyerCounts[buyerUpper] = (buyerCounts[buyerUpper] || 0) + 1;
//                 }
//             }
//         }
//     });

//     document.getElementById('poCoverageValue').textContent = totalNegativeSum.toLocaleString();
//     document.getElementById('poCoverageSKUs').textContent = `${negativeSKUCount} SKUs`;
//     const valueEl = document.getElementById('poCoverageValue');
//     valueEl.style.color = totalNegativeSum < 0 ? '#e74a3b' : '#1cc88a';

//     if (!selectedBuyer) {
//         const activeCMsCount = window.selectedCMs ? window.selectedCMs.size : 5;
//         if (activeCMsCount === 1) {
//             const cmName = Array.from(window.selectedCMs)[0];
//             renderPOCoverageChart(Object.keys(buyerCounts), Object.values(buyerCounts), `Negative SKUs by Buyer (${cmName})`);
//             if (typeof window.savePOChartData === 'function') {
//                 window.savePOChartData(Object.keys(buyerCounts), Object.values(buyerCounts), `Negative SKUs by Buyer (${cmName})`);
//             }
//         } else {
//             renderPOCoverageChart(Object.keys(cmCounts), Object.values(cmCounts), "Negative SKUs by CM");
//             if (typeof window.savePOChartData === 'function') {
//                 window.savePOChartData(Object.keys(cmCounts), Object.values(cmCounts), "Negative SKUs by CM");
//             }
//         }
//     }
// }

function calculatePOCoverage() {
    const selectedBuyer = buyerSelect ? buyerSelect.value.trim() : "";
    const period = window.settings ? Number(window.settings.poCoveragePeriod) || 6 : 6;
    const useCQ3 = window.settings && window.settings.poCoverageUseCQ3 !== undefined ? window.settings.poCoverageUseCQ3 : true;
    const filterProjects = window.settings && window.settings.projectFilterEnabled;
    const projectSkus = window.projectSkuSet || new Set();

    if (currentData.length === 0) {
        document.getElementById('poCoverageValue').textContent = "-";
        document.getElementById('poCoverageSKUs').textContent = "- SKUs";
        if (typeof renderPOCoverageChart === 'function') renderPOCoverageChart(['No Data'], [0], "Negative PO Coverage");
        return;
    }

    let totalNegativeSum = 0;
    let negativeSKUCount = 0;
    let cmCounts = {};
    let buyerCounts = {};

    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        const buyerUpper = buyerInRow.toUpperCase();
        const itemPN = String(row["Item P/N"] || "").trim();

        if (typeof window.isProjectExcludedSku === 'function' ? window.isProjectExcludedSku(itemPN) : (filterProjects && projectSkus.has(itemPN))) return;

        if (!selectedBuyer || buyerInRow === selectedBuyer || buyerUpper === selectedBuyer.toUpperCase() || buyerUpper.includes(selectedBuyer.toUpperCase())) {
            let targetValue = getPOColumnValue(row, period, useCQ3);
            if (!isNaN(targetValue) && targetValue < 0) {
                totalNegativeSum += targetValue;
                negativeSKUCount++;
                const cm = getCMFromBuyerName(buyerUpper);
                cmCounts[cm] = (cmCounts[cm] || 0) + 1;
                buyerCounts[buyerUpper] = (buyerCounts[buyerUpper] || 0) + 1;
            }
        }
    });

    document.getElementById('poCoverageValue').textContent = totalNegativeSum.toLocaleString();
    document.getElementById('poCoverageSKUs').textContent = `${negativeSKUCount} SKUs`;
    const valueEl = document.getElementById('poCoverageValue');
    valueEl.style.color = totalNegativeSum < 0 ? '#e74a3b' : '#1cc88a';

    const activeCMsCount = window.selectedCMs ? window.selectedCMs.size : 5;
    if (selectedBuyer) {
        renderPOCoverageChart([selectedBuyer], [negativeSKUCount], `Negative SKUs (${selectedBuyer})`);
    } else if (activeCMsCount === 1) {
        const cmName = Array.from(window.selectedCMs)[0];
        renderPOCoverageChart(Object.keys(buyerCounts), Object.values(buyerCounts), `Negative SKUs by Buyer (${cmName})`);
        if (typeof window.savePOChartData === 'function') {
            window.savePOChartData(Object.keys(buyerCounts), Object.values(buyerCounts), `Negative SKUs by Buyer (${cmName})`);
        }
    } else {
        renderPOCoverageChart(Object.keys(cmCounts), Object.values(cmCounts), "Negative SKUs by CM");
        if (typeof window.savePOChartData === 'function') {
            window.savePOChartData(Object.keys(cmCounts), Object.values(cmCounts), "Negative SKUs by CM");
        }
    }
}

document.getElementById('viewPOCoverageDetails')?.addEventListener('click', function(e) {
    e.preventDefault();
    showPOCoverageDetails();
});

let _poCoverageItems = [];
let _poCoverageColName = "CQ3";
let _poCoverageBuyer = "";

function showPOCoverageDetails() {
    const selectedBuyer = buyerSelect ? buyerSelect.value.trim() : "";
    const period = window.settings ? Number(window.settings.poCoveragePeriod) || 6 : 6;
    const useCQ3 = window.settings && window.settings.poCoverageUseCQ3 !== undefined ? window.settings.poCoverageUseCQ3 : true;
    const colName = useCQ3 ? "CQ3" : `CM${period}`;
    let items = [];

    const filterProjects = window.settings && window.settings.projectFilterEnabled;
    const projectSkus = window.projectSkuSet || new Set();

    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        const itemPN = row["Item P/N"] || "N/A";
        
        if (typeof window.isProjectExcludedSku === 'function' ? window.isProjectExcludedSku(itemPN) : (filterProjects && projectSkus.has(itemPN))) return;

        if (!selectedBuyer || buyerInRow === selectedBuyer || buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() || buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            let targetValue = getPOColumnValue(row, period, useCQ3);
            if (!isNaN(targetValue) && targetValue < 0) {
                const rr = parseFloat(row["Monthly Sold RR"] || 0) || 0;
                items.push({ itemPN: itemPN, buyer: buyerInRow || "N/A", targetVal: targetValue, monthlyRR: rr });
            }
        }
    });

    items.sort((a, b) => a.targetVal - b.targetVal);
    _poCoverageItems  = items;
    _poCoverageColName = colName;
    _poCoverageBuyer  = selectedBuyer;

    let html = `<thead><tr>
        <th>Item P/N</th>
        <th>Buyer</th>
        <th class="numeric">${colName} Value</th>
        <th class="numeric">Monthly RR</th>
    </tr></thead><tbody>`;

    items.forEach((item, index) => {
        const bgColor = index % 2 === 0 ? "rgba(220, 53, 69, 0.05)" : "rgba(220, 53, 69, 0.1)";
        html += `<tr style="background:${bgColor};">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric" style="color:#e74a3b; font-weight:bold;">${item.targetVal.toLocaleString()}</td>
            <td class="numeric">${item.monthlyRR.toLocaleString()}</td>
        </tr>`;
    });

    if (items.length === 0) {
        html += `<tr><td colspan="4" style="text-align:center;padding:30px;color:#666;">No negative ${colName} values found for this buyer.</td></tr>`;
    }
    html += '</tbody>';

    document.getElementById('modalTitle').textContent = selectedBuyer ? 
    `${selectedBuyer} - PO Coverage (${items.length} SKUs)` : 
    `PO Coverage (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    if (typeof injectModalExportButton === 'function') injectModalExportButton(exportPOCoverageToExcel);
    document.getElementById('detailsModal').style.display = 'block';
}

window.injectModalExportButton = function(exportFn) {
    const controls = document.querySelector('#detailsModal .modal-controls');
    if (!controls) return;
    let btn = controls.querySelector('#modalExportBtn');
    if (!btn) {
        btn = document.createElement('button');
        btn.id = 'modalExportBtn';
        btn.style.cssText = `
            padding: 7px 14px; background: #1D6F42; color: white; border: none;
            border-radius: 6px; cursor: pointer; font-size: 0.9rem;
            font-family: 'Source Sans 3', sans-serif; font-weight: 600;
            display: flex; align-items: center; transition: background 0.2s;
        `;
        btn.onmouseover = () => btn.style.background = '#155232';
        btn.onmouseout  = () => btn.style.background = '#1D6F42';
        const closeBtn = controls.querySelector('.close');
        controls.insertBefore(btn, closeBtn);
    }
    btn.innerHTML = `
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="margin-right:6px;vertical-align:middle;">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>Export to Excel`;
    btn.onclick = exportFn;
};

window.loadExcelJS = function() {
    if (window.ExcelJS) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.3.0/exceljs.min.js';
        s.onload = resolve; s.onerror = reject;
        document.head.appendChild(s);
    });
};

window.excelExportStart = function() {
    const btn = document.getElementById('modalExportBtn');
    if (!btn) return null;
    const orig = btn.innerHTML;
    btn.innerHTML = `Exporting...`;
    btn.disabled = true;
    return orig;
};

window.excelExportEnd = function(origHTML) {
    const btn = document.getElementById('modalExportBtn');
    if (!btn) return;
    btn.innerHTML = origHTML;
    btn.disabled = false;
};

window.excelDownload = async function(workbook, filename) {
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
};

window.excelDateStamp = function() {
    return new Date().toISOString().slice(0, 10).replace(/-/g, '');
};

window.excelAddTitleBlock = function(ws, title, subtitle, colCount) {
    const endCol = String.fromCharCode(64 + colCount);
    ws.mergeCells(`A1:${endCol}1`);
    const t = ws.getCell('A1');
    t.value = title;
    t.font  = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
    t.fill  = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF004080' } };
    t.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 32;

    ws.mergeCells(`A2:${endCol}2`);
    const s = ws.getCell('A2');
    s.value = subtitle;
    s.font  = { italic: true, size: 10, color: { argb: 'FF555555' } };
    s.alignment = { horizontal: 'center' };
    ws.getRow(2).height = 18;
    ws.addRow([]); 
};

window.excelAddHeaderRow = function(ws, headers, fgColor) {
    const row = ws.addRow(headers);
    row.height = 22;
    row.eachCell(cell => {
        cell.font  = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
        cell.fill  = { type: 'pattern', pattern: 'solid', fgColor: { argb: fgColor || 'FF4E73DF' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = { bottom: { style: 'medium', color: { argb: 'FF2E59D9' } } };
    });
    return row;
};

async function exportPOCoverageToExcel() {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('PO Coverage');

        const buyer = _poCoverageBuyer || 'All Buyers';
        const items = _poCoverageItems;
        const col   = _poCoverageColName;
        const now   = new Date().toLocaleString();

        window.excelAddTitleBlock(ws, `${buyer} - PO Coverage | ${col} Negative Values`, `Exported: ${now}  |  ${items.length} SKUs`, 4);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', `${col} Value`, 'Monthly RR']);

        items.forEach((item, i) => {
            const bgColor = i % 2 === 0 ? 'FFFFF0F0' : 'FFFCE4EC';
            const row = ws.addRow([item.itemPN, item.buyer, item.targetVal, item.monthlyRR]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFEEBBBB' } } };
                cell.alignment = { vertical: 'middle' };
            });
            const valCell = row.getCell(3);
            valCell.font = { bold: true, color: { argb: 'FFB71C1C' } };
            valCell.numFmt = '#,##0';
            row.getCell(4).numFmt = '#,##0';
        });

        ws.getColumn(1).width = 30; ws.getColumn(2).width = 20;
        ws.getColumn(3).width = 16; ws.getColumn(4).width = 16;
        ws.views = [{ state: 'frozen', ySplit: 4 }];

        await window.excelDownload(wb, `PO_Coverage_${buyer.replace(/\s+/g,'_')}_${window.excelDateStamp()}.xlsx`);
    } catch (err) { alert('Export failed: ' + err.message); } finally { window.excelExportEnd(origHTML); }
}
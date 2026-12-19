// boCoverage.js - Web Version (Fixed Unforecasted BO + View Details Click)

function getBulletproofForecastTotal(row) {
    let total = 0;
    for (let i = 1; i <= 6; i++) {
        let val = row[`Overall Forecast M${i}`] || row[`M${i}`] || row[`FCST M${i}`] || row[`Forecast M${i}`];
        if (val) {
            if (typeof val === 'string') val = val.replace(/,/g, '').trim();
            total += parseFloat(val) || 0;
        }
    }
    // Rolling 12M = M1-M6 + the two following quarters
    ['CQ3', 'CQ4', 'Overall Forecast CQ3', 'Overall Forecast CQ4', 'Overall Forecast Q3', 'Overall Forecast Q4'].forEach(key => {
        let val = row[key];
        if (val) {
            if (typeof val === 'string') val = val.replace(/,/g, '').trim();
            total += parseFloat(val) || 0;
        }
    });
    return total;
}

function calculateBOCoverage() {
    const selectedBuyer = buyerSelect ? buyerSelect.value.trim() : "";

    if (!currentData || currentData.length === 0) {
        document.getElementById('boCoverageValue').textContent = "—";
        document.getElementById('boCoverageDetail').textContent = "Past-due B/O with stock: — | Total BO SKU: —";
        return;
    }

    let needActionCount = 0;
    let totalBOSKUs = 0;
    let overdueWithStock = 0;
    const today = new Date(2026, 11, 13); // demo today

    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        const site = String(row["Site"] || "").trim();
        if (site !== "USA") return;

        if (!selectedBuyer || 
            buyerInRow === selectedBuyer || 
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {

            const stock = (parseFloat(row["OH"] || 0) || 0) + (parseFloat(row["FG OH"] || 0) || 0);
            const bo = parseFloat(row["Overall B/O Total"] || 0) || 0;

            if (bo > 0) {
                totalBOSKUs++;
                if (stock >= bo) {
                    const dueStr = String(row["BO Due Date"] || "").trim();
                    const due = dueStr ? new Date(dueStr) : null;
                    // Signal: PCBA stock >= B/O qty and the B/O is past due
                    if (due && !isNaN(due) && due < today) { needActionCount++; overdueWithStock++; }
                }
            }
        }
    });

    const coveragePercent = totalBOSKUs > 0 ? Math.round((needActionCount / totalBOSKUs) * 100) + "%" : "—";

    const valEl = document.getElementById('boCoverageValue');
    if (valEl) {
        valEl.textContent = coveragePercent;
        valEl.style.color = (totalBOSKUs > 0) ? '#e74a3b' : '#1cc88a';
    }

    const detailEl = document.getElementById('boCoverageDetail');
    if (detailEl) {
        detailEl.innerHTML = `Past-due B/O with stock: <span style="color:#e74a3b; font-weight:bold;">${needActionCount}</span>` +
            `<br>BO SKU Total: <span style="color:#e74a3b; font-weight:bold;">${totalBOSKUs}</span>`;
    }
}

document.getElementById('viewBOCoverageDetails')?.addEventListener('click', function(e) {
    e.preventDefault();
    showBOCoverageDetails();
});

function showBOCoverageDetails() {
    const selectedBuyer = buyerSelect ? buyerSelect.value.trim() : "";
    let items = [];
    const today = new Date(2026, 11, 13); // demo today

    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();
        const site = String(row["Site"] || "").trim();
        if (site !== "USA") return;

        if (!selectedBuyer || 
            buyerInRow === selectedBuyer || 
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {

            const oh = parseFloat(row["OH"] || 0) || 0;
            const fgOH = parseFloat(row["FG OH"] || 0) || 0;
            const stock = Math.round(oh + fgOH);
            const bo = parseFloat(row["Overall B/O Total"] || 0) || 0;

            if (bo > 0 && stock >= bo) {
                const difference = stock - bo;
                const status = "Push Sales";
                const itemPN = row["Item P/N"] || "N/A";

                const l6Key = Object.keys(row).find(k => /L6/i.test(k));
                const l10Key = Object.keys(row).find(k => /L10/i.test(k));
                const tqKey = Object.keys(row).find(k => /TOTAL QT/i.test(k) || /TOTAL QUANTITY/i.test(k));

                const l6 = parseFloat(row["Overall B/O L6"] || (l6Key ? String(row[l6Key]).replace(/,/g, '') : 0)) || 0;
                const l10 = parseFloat(row["Overall B/O L10"] || (l10Key ? String(row[l10Key]).replace(/,/g, '') : 0)) || 0;
                const totalQty = tqKey ? parseFloat(String(row[tqKey]).replace(/,/g, '')) || 0 : 0;

                const dueStr = String(row["BO Due Date"] || "").trim();
                let isOverdue = false;
                if (dueStr) {
                    const due = new Date(dueStr);
                    if (!isNaN(due) && due < today) isOverdue = true;
                }
                if (!isOverdue) return; // only past-due B/O count as push-sales actions

                items.push({ itemPN, buyer: buyerInRow || "N/A", stock, bo, l6, l10, totalQty, difference, status, dueDate: dueStr || "—", isOverdue });
            }
        }
    });

    // Overdue first, then by difference
    items.sort((a, b) => (b.isOverdue - a.isOverdue) || (b.difference - a.difference));

    let html = `<thead><tr>
        <th>Item P/N</th>
        <th>Buyer</th>
        <th class="numeric">Stock</th>
        <th class="numeric">Total B/O</th>
        <th class="numeric">L6 vs L10</th>
        <th class="numeric">Difference</th>
        <th>Due Date</th>
        <th>Status</th>
    </tr></thead><tbody>`;

    items.forEach((item, index) => {
        const isOd = item.isOverdue;
        const bgColor = isOd ? "rgba(231, 74, 59, 0.12)" : (index % 2 === 0 ? "rgba(40, 167, 69, 0.05)" : "rgba(40, 167, 69, 0.1)");
        const diffColor = item.difference >= 0 ? "#1cc88a" : "#e74a3b";
        const dueCell = isOd
            ? `<span style="color:#e74a3b; font-weight:800;">${item.dueDate} OVERDUE</span>`
            : item.dueDate;
        
        html += `<tr style="background:${bgColor};${isOd ? ' font-weight:600;' : ''}">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric">${item.stock.toLocaleString()}</td>
            <td class="numeric" style="color:#e74a3b; font-weight:bold;">${item.bo.toLocaleString()}</td>
            <td class="numeric" style="color:#858796;">${item.l6.toLocaleString()} / ${item.l10.toLocaleString()}</td>
            <td class="numeric"><strong style="color:${diffColor};">${item.difference >= 0 ? '+' : ''}${item.difference.toLocaleString()}</strong></td>
            <td>${dueCell}</td>
            <td><strong>${item.status}</strong></td>
        </tr>`;
    });

    if (items.length === 0) {
        html += `<tr><td colspan="8" style="text-align:center;padding:40px;color:#666;">No past-due backorders with available stock.</td></tr>`;
    }

    html += '</tbody>';

    document.getElementById('modalTitle').textContent = selectedBuyer ? 
    `${selectedBuyer} - BO Take Action (${items.length} SKUs)` : 
    `BO Take Action (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    if (typeof injectModalExportButton === 'function') injectModalExportButton(() => exportBOCoverageToExcel(selectedBuyer, items));
    document.getElementById('detailsModal').style.display = 'block';
}

async function exportBOCoverageToExcel(buyer, items) {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('BO Take Action');
        const now = new Date().toLocaleString();
        buyer = buyer || 'All Buyers';

        window.excelAddTitleBlock(ws, buyer + ' — USA BO Take Action', 'Exported: ' + now + '  |  ' + items.length + ' SKUs', 8);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', 'Stock', 'Total B/O', 'L6 vs L10', 'Difference', 'Status']);

        items.forEach((item, i) => {
            const ready = item.status === 'Ready to Push';
            const bgColor = ready ? (i%2===0 ? 'FFF0FFF4' : 'FFE6F9EC') : (i%2===0 ? 'FFFFF0F0' : 'FFFCE4EC');
            const l6vsL10 = `${item.l6} / ${item.l10}`;

            const row = ws.addRow([item.itemPN, item.buyer, item.stock, item.bo, l6vsL10, item.totalQty, item.difference, item.status]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } };
                cell.alignment = { vertical: 'middle' };
            });
            
            row.getCell(3).numFmt = '#,##0';
            row.getCell(4).numFmt = '#,##0';
            row.getCell(4).font = { bold: true, color: { argb: 'FFB71C1C' } }; 
            row.getCell(5).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(6).numFmt = '#,##0';
            row.getCell(6).font = { bold: true };
            const diffCell = row.getCell(7);
            diffCell.numFmt = '+#,##0;-#,##0;0';
            diffCell.font = { bold: true, color: { argb: item.difference >= 0 ? 'FF1A7A3C' : 'FFB71C1C' } };
            diffCell.alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(8).font = { bold: true, color: { argb: ready ? 'FF1A7A3C' : 'FFB71C1C' } };
        });

        ws.columns = [{width: 30}, {width: 20}, {width: 12}, {width: 12}, {width: 14}, {width: 12}, {width: 14}, {width: 16}];
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        await window.excelDownload(wb, 'BO_TakeAction_' + buyer.replace(/\s+/g,'_') + '_' + window.excelDateStamp() + '.xlsx');
    } catch(err) { alert('Export failed: ' + err.message); } finally { window.excelExportEnd(origHTML); }
}

// ==================== UNFORECASTED BO ====================
let _unforecastedBOItems = [];
let _unforecastedBOBuyer = "";

window.calculateUnforecastedBO = function() {
    const selectedBuyer = document.getElementById('buyerSelect') ? document.getElementById('buyerSelect').value.trim() : "";

    if (typeof currentData === 'undefined' || !currentData || currentData.length === 0) {
        if (document.getElementById('unforecastedBOValue')) {
            document.getElementById('unforecastedBOValue').textContent = "—";
            document.getElementById('unforecastedBOSKUs').textContent = "—";
        }
        return;
    }

    let totalFlaggedBO = 0;
    let flaggedSKUCount = 0;

    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();

        if (!selectedBuyer || 
            buyerInRow === selectedBuyer || 
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            
            let bo = row["Overall B/O Total"] ?? row["Overall B/O"] ?? row["BO"] ?? 0;
            if (typeof bo === 'string') bo = bo.replace(/,/g, '').trim();
            bo = parseFloat(bo) || 0;
            
            if (bo > 0) {
                let totalFcst = getBulletproofForecastTotal(row);
                if (bo > totalFcst) {
                    totalFlaggedBO += bo; 
                    flaggedSKUCount++;
                }
            }
        }
    });

    const valEl = document.getElementById('unforecastedBOValue');
    if (valEl) {
        valEl.textContent = totalFlaggedBO.toLocaleString();
        valEl.style.color = totalFlaggedBO > 0 ? '#e74a3b' : '#1cc88a';
        document.getElementById('unforecastedBOSKUs').textContent = `${flaggedSKUCount} SKUs`;
    }
};

window.showUnforecastedBODetails = function() {
    const selectedBuyer = document.getElementById('buyerSelect') ? document.getElementById('buyerSelect').value.trim() : "";
    let items = [];

    currentData.forEach(row => {
        const buyerInRow = String(row["Buyer"] || row["Resp"] || "").trim();

        if (!selectedBuyer || 
            buyerInRow === selectedBuyer || 
            buyerInRow.toUpperCase() === selectedBuyer.toUpperCase() ||
            buyerInRow.toUpperCase().includes(selectedBuyer.toUpperCase())) {
            
            let bo = row["Overall B/O Total"] ?? row["Overall B/O"] ?? row["BO"] ?? 0;
            if (typeof bo === 'string') bo = bo.replace(/,/g, '').trim();
            bo = parseFloat(bo) || 0;
            
            if (bo > 0) {
                let totalFcst = getBulletproofForecastTotal(row);
                let discrepancy = bo - totalFcst;

                if (discrepancy > 0) {
                    let hasNoFcst = totalFcst === 0;
                    let varianceLabel = hasNoFcst ? "N/A" : `+${Math.round(discrepancy).toLocaleString()} units`;
                    let statusLabel = hasNoFcst ? "No Forecast" : "B/O > Forecast";

                    const l6Key = Object.keys(row).find(k => /L6/i.test(k));
                    const l10Key = Object.keys(row).find(k => /L10/i.test(k));
                    const tqKey = Object.keys(row).find(k => /TOTAL QT/i.test(k) || /TOTAL QUANTITY/i.test(k));

                    const l6 = parseFloat(row["Overall B/O L6"] || (l6Key ? String(row[l6Key]).replace(/,/g, '') : 0)) || 0;
                    const l10 = parseFloat(row["Overall B/O L10"] || (l10Key ? String(row[l10Key]).replace(/,/g, '') : 0)) || 0;
                    const totalQty = tqKey ? parseFloat(String(row[tqKey]).replace(/,/g, '')) || 0 : 0;

                    items.push({
                        itemPN: row["Item P/N"] || "N/A", buyer: buyerInRow || "N/A", bo: bo,
                        forecast: totalFcst, variance: varianceLabel, status: statusLabel,
                        rawExcess: discrepancy, l6: l6, l10: l10, totalQty: totalQty
                    });
                }
            }
        }
    });

    items.sort((a, b) => b.rawExcess - a.rawExcess);
    _unforecastedBOItems = items;
    _unforecastedBOBuyer = selectedBuyer;

    let html = `<thead><tr>
        <th>Item P/N</th>
        <th>Buyer</th>
        <th class="numeric">Total B/O</th>
        <th class="numeric">L6 vs L10</th>
        <th class="numeric">Total M1-CQ4 FCST</th>
        <th class="numeric">B/O vs FCST Variance</th>
        <th>Forecast Status</th>
    </tr></thead><tbody>`;

    items.forEach((item, index) => {
        const bgColor = index % 2 === 0 ? "rgba(231, 74, 59, 0.05)" : "rgba(231, 74, 59, 0.1)";
        html += `<tr style="background:${bgColor};">
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td class="numeric" style="color:#e74a3b; font-weight:bold;">${item.bo.toLocaleString()}</td>
            <td class="numeric" style="color:#858796;">${item.l6.toLocaleString()} / ${item.l10.toLocaleString()}</td>
            <td class="numeric">${item.forecast.toLocaleString()}</td>
            <td class="numeric" style="color:#e74a3b; font-weight:bold;">${item.variance}</td>
            <td><strong style="color: #e74a3b;">${item.status}</strong></td>
        </tr>`;
    });

    if (items.length === 0) {
        html += `<tr><td colspan="8" style="text-align:center;padding:40px;color:#666;">No unforecasted or high B/O variance SKUs found.</td></tr>`;
    }
    html += '</tbody>';

    document.getElementById('modalTitle').textContent = selectedBuyer ? 
    `${selectedBuyer} - Sales Unforecasted B/O (${items.length} SKUs)` : 
    `Sales Unforecasted B/O (${items.length} SKUs)`;
    document.getElementById('detailsTable').innerHTML = html;
    if (typeof injectModalExportButton === 'function') injectModalExportButton(exportUnforecastedBOToExcel);
    document.getElementById('detailsModal').style.display = 'block';
};

window.exportUnforecastedBOToExcel = async function() {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Unforecasted & Variance BO');
        const buyer = _unforecastedBOBuyer || 'All Buyers';
        const items = _unforecastedBOItems;
        const now = new Date().toLocaleString();

        window.excelAddTitleBlock(ws, `${buyer} — Unforecasted & Variance Backorders`, `Exported: ${now}  |  ${items.length} SKUs`, 8);
        window.excelAddHeaderRow(ws, ['Item P/N', 'Buyer', 'Total B/O', 'L6 vs L10', 'Total M1-CQ4 FCST', 'B/O vs FCST Variance', 'Forecast Status']);

        items.forEach((item, i) => {
            const bgColor = i % 2 === 0 ? 'FFFFF0F0' : 'FFFCE4EC';
            const l6vsL10 = `${item.l6} / ${item.l10}`;
            
            const row = ws.addRow([item.itemPN, item.buyer, item.bo, l6vsL10, item.totalQty, item.forecast, item.variance, item.status]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFEEBBBB' } } };
                cell.alignment = { vertical: 'middle' };
            });
            
            row.getCell(3).numFmt = '#,##0';
            row.getCell(4).alignment = { horizontal: 'right', vertical: 'middle' };
            row.getCell(5).numFmt = '#,##0';
            row.getCell(6).numFmt = '#,##0';
            
            row.getCell(3).font = { bold: true, color: { argb: 'FFB71C1C' } };
            row.getCell(7).font = { bold: true, color: { argb: 'FFB71C1C' } };
            row.getCell(8).font = { bold: true, color: { argb: 'FFB71C1C' } };
        });

        ws.columns = [{width: 30}, {width: 20}, {width: 15}, {width: 15}, {width: 15}, {width: 20}, {width: 22}, {width: 22}];
        ws.views = [{ state: 'frozen', ySplit: 4 }];
        await window.excelDownload(wb, `Unforecasted_Variance_BO_${buyer.replace(/\s+/g, '_')}_${window.excelDateStamp()}.xlsx`);
    } catch (err) { alert('Export failed: ' + err.message); } finally { window.excelExportEnd(origHTML); }
};

document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('viewUnforecastedBODetails');
    if (el) {
        el.addEventListener('click', function(e) {
            e.preventDefault();
            if (typeof window.showUnforecastedBODetails === 'function') window.showUnforecastedBODetails();
        });
    }
});
// agingPODetails.js - Fully Robust Web Version (Fixes NaN & undefined keys)
document.getElementById('viewAgingPODetails').addEventListener('click', function(e) {
    e.preventDefault();
    showAgingPODetails();
});

window.getAgingPOMonthKey = function() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
};

function parseExcludedStore() {
    try {
        const raw = JSON.parse(localStorage.getItem('excludedAgingPOs') || '{}');
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch (e) {
        return {};
    }
}

window.resetExcludedPOsIfNewMonth = function() {
    const month = window.getAgingPOMonthKey();
    const raw = parseExcludedStore();
    if (raw.__month === month) return;
    const fresh = JSON.stringify({ __month: month });
    localStorage.setItem('excludedAgingPOs', fresh);
    if (typeof window.pushToNetwork === 'function') {
        window.pushToNetwork('excludedAgingPOs', fresh);
    }
};

function getExcludedPOs() {
    if (typeof window.resetExcludedPOsIfNewMonth === 'function') {
        window.resetExcludedPOsIfNewMonth();
    }
    const raw = parseExcludedStore();
    const out = {};
    Object.keys(raw).forEach(k => {
        if (k !== '__month' && k !== '__fileDate') out[k] = raw[k];
    });
    return out;
}

function showAgingPODetails() {
    const selectedBuyer = buyerSelect.value.trim();
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let filtered = [];

    const activeBuyers = (typeof getActiveBuyers === 'function') ? getActiveBuyers() : null;

    if (!window.opoData || window.opoData.length === 0) {
        alert("Aging PO data has not finished loading. Please try again in a moment.");
        return;
    }

    const excludedPOs = getExcludedPOs();

    window.opoData.forEach(row => {
        // Robust key matchers supporting all common variants
        const respKey = Object.keys(row).find(k => k.match(/buyer|resp/i));
        const dateKey = Object.keys(row).find(k => k.match(/date|created|order.*date/i));
        const poKey   = Object.keys(row).find(k => k.match(/po.*#|po.*num|order.*#/i)) || "PO#";
        const itemKey = Object.keys(row).find(k => k.match(/item|p[\/\s]*n|part/i)) || "Item P/N";

        if (!dateKey) return;

        const respRaw = respKey ? String(row[respKey] || "").trim() : "";
        const resp = respRaw.toUpperCase();
        const dateStr = String(row[dateKey] || "").trim();

        if (!dateStr) return;
        
        // Respect buyer / CM filters if present
        if (activeBuyers && activeBuyers.size > 0 && resp && !activeBuyers.has(resp)) return;
        if (selectedBuyer && resp && resp !== selectedBuyer.toUpperCase() && !resp.includes(selectedBuyer.toUpperCase())) return;

        let poDate = new Date(dateStr);
        if (isNaN(poDate.getTime()) && !isNaN(dateStr)) {
            poDate = new Date((dateStr - (25567 + 2)) * 86400 * 1000);
        }
        if (isNaN(poDate.getTime())) return;

        const sixMonthsLater = new Date(poDate);
        sixMonthsLater.setMonth(sixMonthsLater.getMonth() + 6);

        if (sixMonthsLater < today) {
            const poNum = String(row[poKey] || "").trim();
            if (poNum && excludedPOs[poNum] !== undefined) return;

            const itemVal = itemKey ? String(row[itemKey] || "").trim() : "";

            filtered.push({
                ...row,
                poNum: poNum || "N/A",
                itemPN: itemVal || row["Item P/N"] || row["Item"] || row["Part Number"] || "N/A",
                buyer: resp || "N/A",
                orderDateStr: dateStr,
                isExcluded: false,
                reason: "",
                poTime: poDate.getTime() 
            });
        }
    });

    // Default sort: Oldest to newest (lowest timestamp / oldest order date first)
    filtered.sort((a, b) => a.poTime - b.poTime);

    let html = `<thead><tr>
        <th>PO#</th>
        <th>Item P/N</th>
        <th>Buyer</th>
        <th>Order Date</th>
        <th class="numeric">Months Old</th>
        <th>Reason</th>
        <th>Action</th>
    </tr></thead><tbody>`;

    filtered.forEach((item, index) => {
        const poDate = new Date(item.orderDateStr);
        const timeVal = !isNaN(poDate.getTime()) ? poDate.getTime() : item.poTime;
        const monthsOld = !isNaN(timeVal) ? Math.round((today - timeVal) / (1000*60*60*24*30.44)) : 0;
        const bgColor = index % 2 === 0 ? "rgba(0,0,0,0.03)" : "transparent";
        const monthsDisplay = monthsOld >= 9 ? `<span style="color:#e74a3b; font-weight:800;">${monthsOld}</span>` : monthsOld;

        html += `<tr style="background:${bgColor};">
            <td>${item.poNum}</td>
            <td>${item.itemPN}</td>
            <td>${item.buyer}</td>
            <td>${item.orderDateStr}</td>
            <td class="numeric">${monthsDisplay}</td>
            <td><input type="text" id="reason_${item.poNum}" placeholder="Reason" style="width:160px; padding:5px 8px; border:1px solid #ccc; border-radius:4px; font-family:inherit;"></td>
            <td style="text-align:center;">
                <button class="modal-save-btn" onclick="excludePO('${item.poNum}')" style="font-size: 0.85rem; padding: 4px 12px; background: var(--primary); color: white;">Exclude</button>
            </td>
        </tr>`;
    });

    if (filtered.length === 0) {
        html += `<tr><td colspan="7" style="text-align:center;padding:40px;color:#666;">No Aging POs found for this selection.</td></tr>`;
    }

    html += '</tbody>';
    document.getElementById('modalTitle').textContent = selectedBuyer ? `${selectedBuyer} - Aging POs (${filtered.length} items)` : `Consolidated Aging POs (${filtered.length} items)`;
    document.getElementById('detailsTable').innerHTML = html;
    
    if (typeof injectModalExportButton === 'function') {
        injectModalExportButton(() => exportAgingPOToExcel(filtered, selectedBuyer, today));
    }
    
    document.getElementById('detailsModal').style.display = 'block';
    if (typeof saveModalTables === 'function') saveModalTables();
}

async function exportAgingPOToExcel(items, buyer, today) {
    const origHTML = window.excelExportStart();
    try {
        await window.loadExcelJS();
        const wb = new ExcelJS.Workbook();
        wb.creator = 'PCBA Team Dashboard';
        const ws = wb.addWorksheet('Aging POs');
        const now = new Date().toLocaleString();
        buyer = buyer || 'All Buyers';

        window.excelAddTitleBlock(ws,
            buyer + ' - Aging POs (> 6 Months)',
            'Exported: ' + now + '  |  ' + items.length + ' POs', 7);
            
        window.excelAddHeaderRow(ws, ['PO#', 'Item P/N', 'Buyer', 'Order Date', 'Months Old', 'Reason', 'Action']);

        items.forEach((item, i) => {
            const dateStr = item.orderDateStr || "";
            const poDate = new Date(dateStr);
            const timeVal = !isNaN(poDate.getTime()) ? poDate.getTime() : item.poTime;
            const monthsOld = !isNaN(timeVal) ? Math.round((today - timeVal) / (1000*60*60*24*30.44)) : 0;
            const itemPN = item.itemPN || "N/A";
            
            const bgColor = i % 2 === 0 ? 'FFF8F9FC' : 'FFFFFFFF'; 
            
            const row = ws.addRow([
                item.poNum,
                itemPN,
                item.buyer,
                dateStr,
                monthsOld,
                item.reason || '',
                ''
            ]);
            row.height = 18;
            row.eachCell(cell => {
                cell.fill   = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
                cell.border = { bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } } };
                cell.alignment = { vertical: 'middle' };
            });
            row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        });

        ws.getColumn(1).width = 18; ws.getColumn(2).width = 25;
        ws.getColumn(3).width = 20; ws.getColumn(4).width = 14;
        ws.getColumn(5).width = 12; ws.getColumn(6).width = 25;
        ws.getColumn(7).width = 14;
        ws.views = [{ state: 'frozen', ySplit: 4 }];

        await window.excelDownload(wb,
            'Aging_PO_' + buyer.replace(/\s+/g,'_') + '_' + window.excelDateStamp() + '.xlsx');
    } catch(err) { console.error(err); alert('Export failed: ' + err.message); }
    finally { window.excelExportEnd(origHTML); }
}

window.excludePO = function(poNum) {
    const reason = document.getElementById(`reason_${poNum}`)?.value.trim() || "Manually excluded";
    const month = window.getAgingPOMonthKey();
    if (typeof window.updateNetworkDictionary === 'function') {
        window.updateNetworkDictionary('excludedAgingPOs', poNum, reason);
        window.updateNetworkDictionary('excludedAgingPOs', '__month', month);
    } else {
        const currentExclusions = getExcludedPOs();
        currentExclusions[poNum] = reason;
        currentExclusions.__month = month;
        localStorage.setItem('excludedAgingPOs', JSON.stringify(currentExclusions));
        if (typeof window.pushToNetwork === 'function') window.pushToNetwork();
    }
    showAgingPODetails();
    if (typeof window.calculateAgingPO === 'function') window.calculateAgingPO();
};

window.removeExclusion = function(poNum) {
    if (typeof window.updateNetworkDictionary === 'function') {
        window.updateNetworkDictionary('excludedAgingPOs', poNum, null);
    } else {
        const currentExclusions = getExcludedPOs();
        delete currentExclusions[poNum];
        localStorage.setItem('excludedAgingPOs', JSON.stringify(currentExclusions));
        if (typeof window.pushToNetwork === 'function') window.pushToNetwork();
    }
    showAgingPODetails();
    if (typeof window.calculateAgingPO === 'function') window.calculateAgingPO();
};
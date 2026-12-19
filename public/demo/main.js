// ==================== FULL main.js - FIXED FOR AGING PO + CM FILTER ====================

let currentData = [];
const buyerSelect = document.getElementById('buyerSelect');

// ===================== FILE UPLOAD =====================
document.getElementById('fileInput').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;

    localStorage.setItem('lastUploadTime', new Date().toLocaleString());
    if (typeof updateLastUploadDisplay === 'function') updateLastUploadDisplay();

    const reader = new FileReader();
    reader.onload = function(event) {
        try {
            const fileName = file.name.toLowerCase();

            if (/aging|globalpcba|(^|[^a-z])po([^a-z]|$)/.test(fileName) || fileName.endsWith('.json')) {
                // Aging PO data
                if (fileName.endsWith('.json')) {
                    window.opoData = JSON.parse(event.target.result);
                } else {
                    const workbook = XLSX.read(new Uint8Array(event.target.result), { type: 'array' });
                    const sheet = workbook.Sheets[workbook.SheetNames[0]];
                    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
                    const headers = rows[0] ? rows[0].map(h => h ? h.toString().trim() : "") : [];
                    
                    window.opoData = rows.slice(1).map(row => {
                        let obj = {};
                        headers.forEach((h, i) => {
                            if (h) obj[h] = row[i] !== undefined ? row[i] : "";
                        });
                        return obj;
                    }).filter(row => row["PO#"] || row["PO Create Date"] || row["Buyer"] || row["Resp"]);
                }
                window.opoData.__uploaded = true; // uploaded file: trend is rebuilt from its PO dates
                console.log(`✅ Aging PO data loaded: ${window.opoData.length} rows`);
            } else {
                // Main dashboard data
                const workbook = XLSX.read(new Uint8Array(event.target.result), { type: 'array' });
                const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: "" });
                const mainHeaders = rows[1] ? rows[1].map(h => h ? h.toString().trim() : "") : [];

                currentData = rows.slice(3).map(row => {
                    let obj = {};
                    mainHeaders.forEach((h, i) => {
                        if (h) obj[h] = row[i] !== undefined ? row[i] : "";
                    });
                    return obj;
                }).filter(row => row["Item P/N"] || row["P/N"] || Object.values(row).some(v => v !== "" && v != null));
                window.allRawData = currentData;
                populateBuyerDropdown();
                if (typeof applyCMFilter === 'function') applyCMFilter();
            }

            renderTable(currentData);
            calculateAllKPIs();

        } catch (err) {
            console.error(err);
            alert('Error loading file: ' + err.message + '\n\nCheck the browser console (F12) for details.'); console.error(err);
        }
    };

    if (file.name.toLowerCase().endsWith('.json')) {
        reader.readAsText(file);
    } else {
        reader.readAsArrayBuffer(file);
    }
});

// ===================== BUYER DROPDOWN =====================
function populateBuyerDropdown() {
    if (!currentData || currentData.length === 0) return;
    const buyerSet = new Set();
    currentData.forEach(row => {
        const buyer = String(row["Buyer"] || row["Resp"] || "").trim();
        if (buyer) buyerSet.add(buyer.toUpperCase());
    });

    const select = document.getElementById('buyerSelect');
    select.innerHTML = '<option value="">Select Buyer</option>';

    Array.from(buyerSet).sort().forEach(buyer => {
        const option = document.createElement('option');
        option.value = buyer;
        option.textContent = buyer;
        select.appendChild(option);
    });
    if (typeof window.restoreViewSelection === 'function') window.restoreViewSelection();
}

// ===================== AGING PO - RESPECTS CM FILTER =====================
function calculateAgingPO() {
    const selectedBuyer = (buyerSelect.value || "").trim().toUpperCase();
    let agingCount6M = 0;
    let agingCount9M = 0;
    const skus9M = new Set();

    if (typeof window.opoData === "undefined" || !window.opoData || window.opoData.length === 0) {
        console.warn("opoData not loaded");
        document.getElementById('agingPOValue').textContent = "-";
        const skuEl = document.getElementById('agingPOSKUs');
        if (skuEl) skuEl.textContent = "- SKUs ≥ 9M";
        return;
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Get active buyers from CM filter
    const activeBuyers = (typeof getActiveBuyers === 'function') ? getActiveBuyers() : null;
    
    // Get excluded POs so they aren't counted
    const excludedPOs = (typeof getExcludedPOs === 'function') ? getExcludedPOs() : {};

    window.opoData.forEach(row => {
        const respKey = Object.keys(row).find(k => k.match(/buyer|resp/i)) || "Resp";
        const dateKey = Object.keys(row).find(k => k.match(/date|created|order.*date/i)) || "Order Date";
        const poKey   = Object.keys(row).find(k => k.match(/po.*#|po.*num|order.*#/i)) || "PO#";

        const respRaw = String(row[respKey] || row["Resp"] || row["Buyer"] || "").trim();
        const resp = respRaw.toUpperCase();
        const dateStr = row[dateKey] || row["Order Date"] || row["PO Create Date"] || row["PO Date"] || "";
        const poNum = String(row[poKey] || "").trim();

        if (!resp || !dateStr) return;
        if (poNum && excludedPOs[poNum] !== undefined) return;

        // CM filter (lenient)
        if (activeBuyers && activeBuyers.size > 0) {
            const ok = activeBuyers.has(resp) || Array.from(activeBuyers).some(b => resp.includes(b) || b.includes(resp));
            if (!ok) return;
        }

        // Filter by selected buyer if one is chosen
        if (selectedBuyer && resp !== selectedBuyer && !resp.includes(selectedBuyer)) {
            return;
        }

        let poDate = new Date(dateStr);
        if (isNaN(poDate.getTime()) && !isNaN(dateStr)) {
            poDate = new Date((dateStr - (25567 + 2)) * 86400 * 1000);
        }
        if (isNaN(poDate.getTime())) return;

        const diffDays = (today - poDate) / (1000 * 60 * 60 * 24);
        const diffMonths = diffDays / 30.44;

        if (diffMonths > 6) {
            agingCount6M++;
        }
        if (diffMonths >= 9) {
            agingCount9M++;
            skus9M.add(String(row["Item P/N"] || row["Item P/N"] || poNum).trim().toUpperCase());
        }
    });

    document.getElementById('agingPOValue').textContent = agingCount6M;
    const skuEl = document.getElementById('agingPOSKUs');
    if (skuEl) {
        skuEl.textContent = `${skus9M.size} SKUs ≥ 9M (${agingCount9M} POs)`;
    }
}

function renderTable(data) {
    const table = document.getElementById('dataTable');
    if (!table) return;
    table.innerHTML = '';
    if (!data || !data.length) return;

    let html = '<thead><tr>';
    Object.keys(data[0]).forEach(key => html += `<th>${key}</th>`);
    html += '</tr></thead><tbody>';

    data.slice(0, 100).forEach(row => {
        html += '<tr>';
        Object.values(row).forEach(val => html += `<td>${val}</td>`);
        html += '</tr>';
    });
    html += '</tbody>';
    table.innerHTML = html;
}

// ===================== INIT =====================
window.addEventListener('load', () => {
    console.log("Dashboard initialized");

    if (buyerSelect) {
        buyerSelect.addEventListener('change', () => {
            if (typeof window.saveViewSelection === 'function') window.saveViewSelection();
            if (typeof calculateAllKPIs === 'function') calculateAllKPIs();
        });
    }

    setTimeout(() => {
        populateBuyerDropdown();
        calculateAllKPIs();
    }, 300);
});
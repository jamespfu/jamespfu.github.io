function calculateAgingPO() {
    // Ensure we are accessing the data correctly
    const data = window.opoData || []; 
    
    let agingCount = 0;
    const now = new Date(); // Today's date (2026-05-29)

    data.forEach(row => {
        // Ensure "PO Create Date" matches the exact header name in your Excel
        if (row["PO Create Date"]) {
            // CRITICAL: Convert string date to JS Date object
            const poDate = new Date(row["PO Create Date"]);
            
            // Calculate difference in months (approx 30.44 days per month)
            const diffInDays = (now - poDate) / (1000 * 60 * 60 * 24);
            
            // Check if older than 6 months (approx 180 days)
            if (diffInDays > 180) {
                agingCount++;
            }
        }
    });

    document.getElementById('agingPOValue').textContent = agingCount;
}

// debug logs removed

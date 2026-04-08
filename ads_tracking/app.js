// NexTrack Ads Dashboard Application Logic

// Initial State
let rawData = [];
let chartInstances = {};

// Default Chart.js Config
Chart.defaults.color = '#a1a1aa';
Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.borderColor = '#27272a';

// DOM Elements
const els = {
    // Buttons
    btnUploadTrigger: document.getElementById('btn-upload-trigger'),
    csvUpload: document.getElementById('csv-upload'),
    btnLoadSample: document.getElementById('btn-load-sample'),
    btnClearData: document.getElementById('btn-clear-data'),
    btnApplyFilters: document.getElementById('btn-apply-filters'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    
    // Filters
    filterDateStart: document.getElementById('filter-date-start'),
    filterDateEnd: document.getElementById('filter-date-end'),
    filterChannel: document.getElementById('filter-channel'),
    filterCampaign: document.getElementById('filter-campaign'),
    
    // KPIs
    kpiSpend: document.getElementById('kpi-spend'),
    kpiRevenue: document.getElementById('kpi-revenue'),
    kpiRoas: document.getElementById('kpi-roas'),
    kpiConversions: document.getElementById('kpi-conversions'),
    kpiCpa: document.getElementById('kpi-cpa'),
    
    // Areas
    insightsContainer: document.getElementById('insights-container'),
    tableBody: document.getElementById('table-body')
};

// Utilities
const formatCurrency = (val) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
const formatNumber = (val) => new Intl.NumberFormat('en-US').format(val);
const formatPercent = (val) => (val * 100).toFixed(2) + '%';
const generateId = () => Math.random().toString(36).substr(2, 9);

// Init
function init() {
    setupEventListeners();
    const stored = localStorage.getItem('nextrack_data');
    if (stored) {
        rawData = JSON.parse(stored);
        populateCampaignFilter();
        updateDashboard();
    }
}

// Event Listeners
function setupEventListeners() {
    // Upload CSV
    els.btnUploadTrigger.addEventListener('click', () => els.csvUpload.click());
    els.csvUpload.addEventListener('change', handleFileUpload);
    
    // Sample / Clear / Export
    els.btnLoadSample.addEventListener('click', loadSampleData);
    els.btnClearData.addEventListener('click', () => {
        if(confirm('Are you sure you want to clear all data?')) {
            rawData = [];
            saveData();
            updateDashboard();
        }
    });
    els.btnExportCsv.addEventListener('click', exportCsv);
    
    // Filters
    els.btnApplyFilters.addEventListener('click', updateDashboard);
}

// Data Management
function saveData() {
    try {
        localStorage.setItem('nextrack_data', JSON.stringify(rawData));
    } catch (e) {
        console.warn("LocalStorage save error (might be restricted by browser on file:// protocol): ", e);
    }
    populateCampaignFilter();
}

function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    Papa.parse(file, {
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: function(results) {
            processImportedData(results.data);
            els.csvUpload.value = ''; // Reset
        }
    });
}

function loadSampleData() {
    Papa.parse('sample.csv', {
        download: true,
        header: true,
        dynamicTyping: true,
        skipEmptyLines: true,
        complete: function(results) {
            processImportedData(results.data);
        },
        error: function(err) {
            alert('Failed to load sample data. Ensure sample.csv exists in the exact path.');
        }
    });
}

function processImportedData(data) {
    const mapped = data.map(row => {
        // Handle varying column names across different CSVs
        const date = row.Date || row.date;
        const campaign = row['Campaign Name'] || row.Campaign || row.campaign;
        const channel = row.Channel || row.channel;
        const objective = row.Objective || row.objective || 'Unknown';
        const spend = parseFloat(row.Spend || row.Budget || row.spend || row.budget || 0);
        const impressions = parseInt(row.Impressions || row.impressions || 0);
        const clicks = parseInt(row.Clicks || row.clicks || 0);
        const conversions = parseInt(row.Conversions || row.conversions || 0);
        const revenue = parseFloat(row.Revenue || row.revenue || 0);
        
        return {
            id: generateId(),
            date,
            campaign,
            channel,
            objective,
            spend,
            impressions,
            clicks,
            conversions,
            revenue
            // Other metrics calculated on the fly
        };
    }).filter(r => r.date && r.campaign); // Basic validation

    rawData = [...rawData, ...mapped];
    saveData();
    updateDashboard();
}

function exportCsv() {
    const dataToExport = getFilteredData().map(row => {
        return {
            Date: row.date,
            'Campaign Name': row.campaign,
            Channel: row.channel,
            Spend: row.spend,
            Impressions: row.impressions,
            Clicks: row.clicks,
            Conversions: row.conversions,
            Revenue: row.revenue,
            ROAS: (row.revenue / (row.spend || 1)).toFixed(2)
        }
    });

    const csv = Papa.unparse(dataToExport);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "nextrack_export.csv");
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Form logic
function populateCampaignFilter() {
    const campaigns = [...new Set(rawData.map(d => d.campaign))].sort();
    const currentVal = els.filterCampaign.value;
    
    els.filterCampaign.innerHTML = '<option value="All">All Campaigns</option>';
    campaigns.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        els.filterCampaign.appendChild(opt);
    });
    
    if (campaigns.includes(currentVal)) {
        els.filterCampaign.value = currentVal;
    }
}

function getFilteredData() {
    const startDate = els.filterDateStart.value;
    const endDate = els.filterDateEnd.value;
    const channel = els.filterChannel.value;
    const campaign = els.filterCampaign.value;
    
    return rawData.filter(d => {
        if (startDate && d.date < startDate) return false;
        if (endDate && d.date > endDate) return false;
        if (channel !== 'All' && d.channel !== channel) return false;
        if (campaign !== 'All' && d.campaign !== campaign) return false;
        return true;
    });
}

// Core Update Logic
function updateDashboard() {
    const data = getFilteredData();
    
    if (data.length === 0) {
        resetDashboard();
        return;
    }
    
    updateKPIs(data);
    updateCharts(data);
    updateTable(data);
    generateInsights(data);
}

function resetDashboard() {
    els.kpiSpend.textContent = '$0.00';
    els.kpiRevenue.textContent = '$0.00';
    els.kpiRoas.textContent = '0.00x';
    els.kpiConversions.textContent = '0';
    els.kpiCpa.textContent = '$0.00';
    
    ['trendChart', 'roasChart', 'allocationChart'].forEach(id => {
        if (chartInstances[id]) chartInstances[id].destroy();
    });
    
    els.tableBody.innerHTML = '<tr><td colspan="9" class="empty-state text-center">No data available</td></tr>';
    els.insightsContainer.innerHTML = '<p class="empty-state">Load data to generate AI insights.</p>';
}

// KPI Calculation
function updateKPIs(data) {
    const totalSpend = data.reduce((sum, d) => sum + d.spend, 0);
    const totalRevenue = data.reduce((sum, d) => sum + d.revenue, 0);
    const totalConversions = data.reduce((sum, d) => sum + d.conversions, 0);
    
    const overallRoas = totalSpend > 0 ? (totalRevenue / totalSpend) : 0;
    const avgCpa = totalConversions > 0 ? (totalSpend / totalConversions) : 0;
    
    els.kpiSpend.textContent = formatCurrency(totalSpend);
    els.kpiRevenue.textContent = formatCurrency(totalRevenue);
    els.kpiRoas.textContent = overallRoas.toFixed(2) + 'x';
    els.kpiConversions.textContent = formatNumber(totalConversions);
    els.kpiCpa.textContent = formatCurrency(avgCpa);
}

// Charts Generation
function updateCharts(data) {
    // 1. Spend vs Revenue over time
    const dateMap = {};
    data.forEach(d => {
        if (!dateMap[d.date]) dateMap[d.date] = { spend: 0, revenue: 0 };
        dateMap[d.date].spend += d.spend;
        dateMap[d.date].revenue += d.revenue;
    });
    const sortedDates = Object.keys(dateMap).sort();
    
    renderLineChart('trendChart', {
        labels: sortedDates,
        datasets: [
            {
                label: 'Revenue',
                data: sortedDates.map(date => dateMap[date].revenue),
                borderColor: '#6366f1',
                backgroundColor: 'rgba(99, 102, 241, 0.1)',
                fill: true,
                tension: 0.4
            },
            {
                label: 'Spend',
                data: sortedDates.map(date => dateMap[date].spend),
                borderColor: '#10b981',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                borderDash: [5, 5],
                tension: 0.4
            }
        ]
    });

    // 2. ROAS by Campaign
    const campMap = {};
    data.forEach(d => {
        if (!campMap[d.campaign]) campMap[d.campaign] = { spend: 0, revenue: 0 };
        campMap[d.campaign].spend += d.spend;
        campMap[d.campaign].revenue += d.revenue;
    });
    
    const campLabels = Object.keys(campMap);
    const campRoas = campLabels.map(c => {
        return campMap[c].spend > 0 ? campMap[c].revenue / campMap[c].spend : 0;
    });

    renderBarChart('roasChart', {
        labels: campLabels,
        datasets: [{
            label: 'ROAS',
            data: campRoas,
            backgroundColor: campRoas.map(r => r >= 2 ? '#8b5cf6' : '#ef4444'),
            borderRadius: 6
        }]
    });

    // 3. Spend by Channel
    const channelMap = {};
    data.forEach(d => {
        channelMap[d.channel] = (channelMap[d.channel] || 0) + d.spend;
    });

    renderPieChart('allocationChart', {
        labels: Object.keys(channelMap),
        datasets: [{
            data: Object.values(channelMap),
            backgroundColor: [
                '#3b82f6', // Facebook Blueish
                '#ec4899', // TikTok Pinkish
                '#f59e0b', // Google Yellowish
                '#10b981', 
                '#8b5cf6'
            ],
            borderWidth: 0
        }]
    });
}

function renderLineChart(canvasId, chartData) {
    if (chartInstances[canvasId]) chartInstances[canvasId].destroy();
    const ctx = document.getElementById(canvasId).getContext('2d');
    chartInstances[canvasId] = new Chart(ctx, {
        type: 'line',
        data: chartData,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top' } },
            scales: { y: { beginAtZero: true } }
        }
    });
}

function renderBarChart(canvasId, chartData) {
    if (chartInstances[canvasId]) chartInstances[canvasId].destroy();
    const ctx = document.getElementById(canvasId).getContext('2d');
    chartInstances[canvasId] = new Chart(ctx, {
        type: 'bar',
        data: chartData,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: true } }
        }
    });
}

function renderPieChart(canvasId, chartData) {
    if (chartInstances[canvasId]) chartInstances[canvasId].destroy();
    const ctx = document.getElementById(canvasId).getContext('2d');
    chartInstances[canvasId] = new Chart(ctx, {
        type: 'doughnut',
        data: chartData,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: { legend: { position: 'bottom' } }
        }
    });
}

// Table Generation
function updateTable(data) {
    // Sort by date desc
    const sorted = [...data].sort((a, b) => new Date(b.date) - new Date(a.date));
    
    els.tableBody.innerHTML = sorted.map(row => {
        const roas = row.spend > 0 ? (row.revenue / row.spend).toFixed(2) : '0.00';
        const roasClass = roas >= 2.0 ? 'badge-good' : (roas < 1.0 ? 'badge-bad' : '');
        
        return `
            <tr>
                <td>${row.date}</td>
                <td><strong>${row.campaign}</strong></td>
                <td>${row.channel}</td>
                <td>${formatCurrency(row.spend)}</td>
                <td>${formatNumber(row.impressions)}</td>
                <td>${formatNumber(row.clicks)}</td>
                <td>${formatNumber(row.conversions)}</td>
                <td>${formatCurrency(row.revenue)}</td>
                <td class="${roasClass}">${roas}x</td>
            </tr>
        `;
    }).join('');
}


// Insight Engine Logic (CRITICAL COMPONENT)
function generateInsights(data) {
    els.insightsContainer.innerHTML = '';
    const insights = [];

    // Aggregate by Campaign
    const campStats = {};
    // Aggregate by Channel
    const chanStats = {};
    
    let totalSpend = 0;

    data.forEach(d => {
        totalSpend += d.spend;

        if (!campStats[d.campaign]) {
            campStats[d.campaign] = { spend: 0, revenue: 0, conversions: 0, clicks: 0, impressions: 0 };
        }
        campStats[d.campaign].spend += d.spend;
        campStats[d.campaign].revenue += d.revenue;
        campStats[d.campaign].conversions += d.conversions;
        campStats[d.campaign].clicks += d.clicks;
        campStats[d.campaign].impressions += d.impressions;

        if (!chanStats[d.channel]) {
            chanStats[d.channel] = { spend: 0, revenue: 0, conversions: 0, clicks: 0 };
        }
        chanStats[d.channel].spend += d.spend;
        chanStats[d.channel].revenue += d.revenue;
        chanStats[d.channel].conversions += d.conversions;
        chanStats[d.channel].clicks += d.clicks;
    });

    // Determine thresholds based on data averages to be dynamic
    const avgRoasTotal = totalSpend > 0 ? (data.reduce((acc, d)=>acc+d.revenue,0)/totalSpend) : 0;
    
    // Campaign level insights
    const campaigns = Object.keys(campStats);
    
    let highestRoasCamp = null;
    let highestRoasVal = 0;
    
    let worstWasteCamp = null;
    let worstWasteVal = 0;

    campaigns.forEach(c => {
        const stat = campStats[c];
        const roas = stat.spend > 0 ? stat.revenue / stat.spend : 0;
        const cr = stat.clicks > 0 ? stat.conversions / stat.clicks : 0;
        
        // Find highest ROAS with meaningful spend (e.g. > 5% of total spend)
        if (stat.spend > (totalSpend * 0.05) && roas > highestRoasVal && roas > 2.0) {
            highestRoasVal = roas;
            highestRoasCamp = c;
        }

        // Find worst waste: high spend, terrible ROAS (< 1.0)
        if (stat.spend > (totalSpend * 0.1) && roas < 1.0) {
            if (stat.spend > worstWasteVal) {
                worstWasteVal = stat.spend;
                worstWasteCamp = c;
            }
        }
        
        // Low conversion rate warning
        if (stat.spend > (totalSpend * 0.05) && cr < 0.01 && stat.clicks > 100) {
            insights.push({
                type: 'negative',
                icon: 'ph-warning-circle',
                title: `Low Conversion Rate on ${c}`,
                desc: `Driving traffic but struggling to convert (${formatPercent(cr)} CR).`,
                action: 'Action: Review landing page experience and audience targeting.'
            });
        }
    });

    if (highestRoasCamp) {
        insights.push({
            type: 'positive',
            icon: 'ph-trend-up',
            title: `Scale Opportunity: ${highestRoasCamp}`,
            desc: `This campaign is generating an exceptional ${highestRoasVal.toFixed(2)}x ROAS. It maintains strong performance at current spend levels.`,
            action: 'Action: Increment daily budget by 15-20% and monitor CPA.'
        });
    }

    if (worstWasteCamp) {
        insights.push({
            type: 'negative',
            icon: 'ph-siren',
            title: `Budget Drain: ${worstWasteCamp}`,
            desc: `High spend (${formatCurrency(campStats[worstWasteCamp].spend)}) with negative return (` + (campStats[worstWasteCamp].revenue / campStats[worstWasteCamp].spend).toFixed(2) + `x ROAS).`,
            action: 'Action: Pause campaign immediately or radically adjust creatives/bids.'
        });
    }

    // Channel level insights (Example: TikTok vs Facebook CPC/CR dynamic comparison)
    if (chanStats['TikTok'] && chanStats['Facebook']) {
        const tk = chanStats['TikTok'];
        const fb = chanStats['Facebook'];
        
        const tkCpc = tk.clicks > 0 ? tk.spend / tk.clicks : 0;
        const fbCpc = fb.clicks > 0 ? fb.spend / fb.clicks : 0;
        
        const tkCr = tk.clicks > 0 ? tk.conversions / tk.clicks : 0;
        const fbCr = fb.clicks > 0 ? fb.conversions / fb.clicks : 0;

        if (tkCpc < fbCpc && tkCr < fbCr) {
            insights.push({
                type: 'neutral',
                icon: 'ph-scales',
                title: 'Channel Efficiency Split (TikTok vs Facebook)',
                desc: `TikTok has cheaper clicks (${formatCurrency(tkCpc)} vs ${formatCurrency(fbCpc)}) but weaker conversion rates (${formatPercent(tkCr)} vs ${formatPercent(fbCr)}).`,
                action: 'Recommendation: Use TikTok for top-of-funnel reach, use Facebook for retargeting/conversion.'
            });
        }
    }

    if (insights.length === 0) {
        insights.push({
            type: 'neutral',
            icon: 'ph-info',
            title: 'Steady Performance',
            desc: 'Campaigns are operating under normal variance. Accumulate more data for deeper insights.',
            action: 'Keep monitoring.'
        });
    }

    // Render logic
    insights.forEach(ins => {
        const el = document.createElement('div');
        el.className = `insight-item ${ins.type}`;
        el.innerHTML = `
            <div class="insight-icon"><i class="ph ${ins.icon}"></i></div>
            <div class="insight-content">
                <h4>${ins.title}</h4>
                <p>${ins.desc}</p>
                <div class="insight-action">${ins.action}</div>
            </div>
        `;
        els.insightsContainer.appendChild(el);
    });
}

// Start
document.addEventListener('DOMContentLoaded', init);

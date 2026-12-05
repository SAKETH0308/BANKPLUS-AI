// ========================================
// MANAGER AUTHENTICATION
// ========================================

// Do not allow the dashboard to open without a login token.
const accessToken = sessionStorage.getItem("access_token");

if (!accessToken) {
    window.location.replace("login.html");
}

// Add the JWT token to protected API requests.
async function authenticatedFetch(url, options = {}) {

    const token = sessionStorage.getItem("access_token");

    if (!token) {
        window.location.replace("login.html");
        throw new Error("Please log in again.");
    }

    const requestOptions = { ...options };

    requestOptions.headers = {
        ...(options.headers || {}),
        "Authorization": "Bearer " + token
    };

    const response = await fetch(url, requestOptions);

    if (response.status === 401) {
        sessionStorage.clear();
        window.location.replace("login.html");
        throw new Error("Your session has expired. Please log in again.");
    }

    return response;
}

// Display the logged-in manager's name.
document.addEventListener("DOMContentLoaded", function() {

    const managerName = sessionStorage.getItem("manager_name");
    const userInfo = document.querySelector(".user-info strong");

    if (managerName && userInfo) {
        userInfo.textContent = managerName;
    }

    const userProfile = document.querySelector(".user-profile");

    if (userProfile && !document.getElementById("logoutButton")) {
        const logoutButton = document.createElement("button");
        logoutButton.id = "logoutButton";
        logoutButton.type = "button";
        logoutButton.textContent = "Logout";

        logoutButton.addEventListener("click", function() {
            sessionStorage.clear();
            window.location.replace("login.html");
        });

        userProfile.appendChild(logoutButton);
    }
});


// ========================================
// BANKPULSE AI - FRONTEND JAVASCRIPT
// ========================================


// ========================================
// 1. SIDEBAR NAVIGATION
// ========================================

const navigationItems = document.querySelectorAll(".nav-item");

const pages = {
    dashboard: document.getElementById("dashboardPage"),
    prediction: document.getElementById("predictionPage"),
    bulkPredictions: document.getElementById("bulkPredictionsPage"),
    history: document.getElementById("historyPage"),
    reports: document.getElementById("reportsPage"),
    users: document.getElementById("usersPage")
};

function showPage(pageName) {

    Object.values(pages).forEach(function(page) {
        if (page) {
            page.classList.add("hidden");
        }
    });

    navigationItems.forEach(function(item) {
        item.classList.remove("active");
    });

    if (pages[pageName]) {
        pages[pageName].classList.remove("hidden");
    }

    navigationItems.forEach(function(item) {
        if (item.dataset.page === pageName) {
            item.classList.add("active");
        }
    });

    if (pageName === "dashboard") {
        loadDashboardData();
    }
    if (pageName === "history") {
    loadCustomerHistoryData();
}
if (pageName === "reports") {
    loadReportsData();
}
}

navigationItems.forEach(function(item) {

    item.addEventListener("click", function(event) {

        event.preventDefault();

        showPage(this.dataset.page);

    });

});

const goToPredictionButton = document.getElementById("goToPrediction");

if (goToPredictionButton) {

    goToPredictionButton.addEventListener("click", function() {

        showPage("prediction");

    });

}


// ========================================
// 2. DASHBOARD DATA AND CHARTS
// ========================================

let dashboardLoaded = false;

let dashboardCharts = {};

function formatNumber(value) {

    return Number(value).toLocaleString("en-IN");

}

function createChart(canvasId, config) {

    const canvas = document.getElementById(canvasId);

    if (!canvas || typeof Chart === "undefined") return;

    if (dashboardCharts[canvasId]) {
        dashboardCharts[canvasId].destroy();
    }

    dashboardCharts[canvasId] = new Chart(canvas, config);

}

async function loadDashboardData() {

    if (dashboardLoaded) return;

    const status = document.getElementById("dashboardStatus");

    if (status) {
        status.textContent = "Loading dataset insights...";
        status.className = "dataset-status";
    }

    try {

        const response = await fetch("./dashboard-data.json");

        if (!response.ok) {
            throw new Error(
                "Could not load dashboard-data.json. Make sure it is inside the frontend folder."
            );
        }

        const data = await response.json();

        document.getElementById("totalCustomers").textContent =
            formatNumber(data.records);

        document.getElementById("subscribedCustomers").textContent =
            formatNumber(data.subscribed);

        document.getElementById("subscriptionRate").textContent =
            data.subscription_rate.toFixed(2) + "%";

        document.getElementById("campaignContacts").textContent =
            formatNumber(data.campaign_contacts);

        const yesRate = data.subscription_rate;

        document.getElementById("dashboardInsight").textContent =
            `${formatNumber(data.subscribed)} out of ${formatNumber(data.records)} customers subscribed (${yesRate.toFixed(2)}%). ` +
            `The average customer age is ${data.average_age} years. The charts below compare subscription outcomes across customer and campaign groups.`;

        const colors = {
            navy: "#1d4ed8",
            green: "#059669",
            pale: "#cbd5e1",
            orange: "#d97706",
            purple: "#7c3aed"
        };

        createChart("subscriptionChart", {
            type: "doughnut",
            data: {
                labels: data.charts.subscription.labels,
                datasets: [{
                    data: data.charts.subscription.values,
                    backgroundColor: [colors.pale, colors.green],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: "bottom"
                    }
                }
            }
        });

        createChart("contactChart", {
            type: "bar",
            data: {
                labels: data.charts.contact.labels,
                datasets: [{
                    label: "Subscription rate (%)",
                    data: data.charts.contact.values,
                    backgroundColor: [colors.green, colors.navy],
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: "y",
                scales: {
                    x: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: "Subscription rate (%)"
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });

        createChart("jobChart", {
            type: "bar",
            data: {
                labels: data.charts.job.labels,
                datasets: [{
                    label: "Subscription rate (%)",
                    data: data.charts.job.values,
                    backgroundColor: colors.green,
                    borderRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                indexAxis: "y",
                scales: {
                    x: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: "Subscription rate (%)"
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });

        createChart("monthChart", {
            type: "line",
            data: {
                labels: data.charts.month.labels,
                datasets: [{
                    label: "Subscription rate (%)",
                    data: data.charts.month.values,
                    borderColor: colors.navy,
                    backgroundColor: "rgba(29,78,216,0.12)",
                    fill: true,
                    tension: 0.3,
                    pointRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: "Subscription rate (%)"
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });

        createChart("outcomeChart", {
            type: "bar",
            data: {
                labels: data.charts.outcome.labels,
                datasets: [{
                    label: "Subscription rate (%)",
                    data: data.charts.outcome.values,
                    backgroundColor: [
                        colors.orange,
                        colors.pale,
                        colors.green
                    ],
                    borderRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: "Subscription rate (%)"
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });

        createChart("ageChart", {
            type: "bar",
            data: {
                labels: data.charts.age.labels,
                datasets: [{
                    label: "Customers",
                    data: data.charts.age.values,
                    backgroundColor: colors.purple,
                    borderRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: "Number of customers"
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: false
                    }
                }
            }
        });

        dashboardLoaded = true;

        if (status) {
            status.textContent =
                "Dataset loaded • " + formatNumber(data.records) + " records";

            status.className = "dataset-status loaded";
        }

    } catch (error) {

        console.error("Dashboard loading error:", error);

        if (status) {
            status.textContent = "Dataset could not be loaded";
            status.className = "dataset-status error";
        }

        const insight = document.getElementById("dashboardInsight");

        if (insight) {
            insight.textContent = error.message;
        }

    }

}


// ========================================
// 3. AI PREDICTION
// ========================================

const predictionForm = document.getElementById("predictionForm");

const predictButton = document.getElementById("predictButton");

const resultContent = document.getElementById("resultContent");

const resultDisplay = document.getElementById("resultDisplay");

if (predictionForm) {

    predictionForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        // Check required fields and valid numeric values before sending data.
        if (!predictionForm.checkValidity()) {
            predictionForm.reportValidity();
            return;
        }

        const numericFieldIds = [
            "age", "campaign", "pdays", "previous",
            "emp_var_rate", "cons_price_idx", "cons_conf_idx",
            "euribor3m", "nr_employed"
        ];

        for (const fieldId of numericFieldIds) {
            const field = document.getElementById(fieldId);
            if (field.value.trim() === "" || !Number.isFinite(Number(field.value))) {
                field.setCustomValidity("Please enter a valid number.");
                field.reportValidity();
                field.setCustomValidity("");
                return;
            }
        }

        const customerData = {

            age: Number(document.getElementById("age").value),

            job: document.getElementById("job").value,

            marital: document.getElementById("marital").value,

            education: document.getElementById("education").value,

            default: document.getElementById("default").value,

            housing: document.getElementById("housing").value,

            loan: document.getElementById("loan").value,

            contact: document.getElementById("contact").value,

            month: document.getElementById("month").value,

            day_of_week: document.getElementById("day_of_week").value,

            campaign: Number(document.getElementById("campaign").value),

            pdays: Number(document.getElementById("pdays").value),

            previous: Number(document.getElementById("previous").value),

            poutcome: document.getElementById("poutcome").value,

            "emp.var.rate": Number(document.getElementById("emp_var_rate").value),

            "cons.price.idx": Number(document.getElementById("cons_price_idx").value),

            "cons.conf.idx": Number(document.getElementById("cons_conf_idx").value),

            euribor3m: Number(document.getElementById("euribor3m").value),

            "nr.employed": Number(document.getElementById("nr_employed").value)

        };

        predictButton.disabled = true;

        predictButton.textContent = "Predicting...";

        resultContent.classList.remove("hidden");

        resultDisplay.classList.add("hidden");

        resultContent.querySelector("h3").textContent =
            "Processing Prediction";

        resultContent.querySelector("p").textContent =
            "Analysing the customer information...";

        try {

            const response = await authenticatedFetch(
                "https://bankplus-ai.onrender.com/predict",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(customerData)
                }
            );

            const result = await response.json();

            if (!response.ok) {

                let errorMessage = result.detail || "Prediction failed.";

                if (typeof errorMessage !== "string") {
                    errorMessage = JSON.stringify(errorMessage);
                }

                throw new Error(errorMessage);

            }

            const prediction = result.prediction;

            const probability = Number(result.probability);

            const threshold = Number(result.threshold);
            if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new Error("The API returned an invalid decision threshold.");
}
            const probabilityPercentage =
                result.probability_percentage !== undefined
                    ? Number(result.probability_percentage)
                    : probability * 100;

            if (
                !Number.isFinite(probabilityPercentage) ||
                probabilityPercentage < 0 ||
                probabilityPercentage > 100
            ) {
                throw new Error("The API returned an invalid probability.");
            }

            const isYes =
                prediction === 1 ||
                String(prediction).toLowerCase() === "yes";

            resultContent.classList.add("hidden");

            resultDisplay.classList.remove("hidden");

            const predictionText =
                document.getElementById("predictionText");

            const predictionMessage =
                document.getElementById("predictionMessage");

            const probabilityText =
                document.getElementById("probabilityText");

            const probabilityBar =
                document.getElementById("probabilityBar");

            const potentialText =
                document.getElementById("potentialText");
            const thresholdText =
                 document.getElementById("thresholdText");

            predictionText.textContent = isYes ? "YES" : "NO";

            predictionMessage.textContent = isYes
                ? "Customer is likely to subscribe."
                : "Customer is unlikely to subscribe.";

            predictionText.style.color =
                isYes ? "#059669" : "#dc2626";

            probabilityText.textContent =
                probabilityPercentage.toFixed(2) + "%";

            probabilityBar.style.width =
                probabilityPercentage + "%";

            potentialText.textContent =
                isYes ? "High Potential" : "Low Potential";
            if (thresholdText) {
    thresholdText.textContent =
        (threshold * 100).toFixed(0) + "%";
}
            potentialText.style.color =
                isYes ? "#059669" : "#dc2626";

            

        } catch (error) {

            resultDisplay.classList.add("hidden");

            resultContent.classList.remove("hidden");

            resultContent.querySelector("h3").textContent =
                "Prediction Failed";

            resultContent.querySelector("p").textContent =
                error.message;

            console.error("Prediction error:", error);

        } finally {

            predictButton.disabled = false;

            predictButton.textContent =
                "⚡ Predict Subscription";

        }

    });

}


// ========================================
// 4. BULK CSV CUSTOMER PREDICTION
// ========================================

const csvFile = document.getElementById("csvFile");

const csvFileName = document.getElementById("csvFileName");

const uploadCsvButton = document.getElementById("uploadCsvButton");

const csvUploadMessage = document.getElementById("csvUploadMessage");

const csvResults = document.getElementById("csvResults");

const downloadCsvButton = document.getElementById("downloadCsvButton");

let bulkPredictionResults = [];


// Display selected CSV filename

if (csvFile) {

    csvFile.addEventListener("change", function() {

        if (csvFile.files.length > 0) {

            const file = csvFile.files[0];

            if (csvFileName) {
                csvFileName.textContent = file.name;
            }

            if (csvUploadMessage) {
                csvUploadMessage.textContent = "";
            }

            if (csvResults) {
                csvResults.classList.add("hidden");
            }

        } else {

            if (csvFileName) {
                csvFileName.textContent = "No file selected";
            }

        }

    });

}


// Upload CSV and generate predictions

if (uploadCsvButton) {

    uploadCsvButton.addEventListener("click", async function() {

        if (!csvFile || csvFile.files.length === 0) {

            if (csvUploadMessage) {
                csvUploadMessage.textContent =
                    "Please select a CSV file first.";

                csvUploadMessage.style.color = "#dc2626";
            }

            return;

        }

        const file = csvFile.files[0];

        if (!file.name.toLowerCase().endsWith(".csv")) {

            csvUploadMessage.textContent =
                "Please select a valid CSV file.";

            csvUploadMessage.style.color = "#dc2626";

            return;

        }

        const formData = new FormData();

        formData.append("file", file);

        // Your backend accepts manager_id.
        formData.append("manager_id", "1");

        uploadCsvButton.disabled = true;

        uploadCsvButton.textContent =
            "Processing Customers...";

        csvUploadMessage.textContent =
            "Uploading CSV and generating predictions...";

        csvUploadMessage.style.color = "#1d4ed8";

        if (csvResults) {
            csvResults.classList.add("hidden");
        }

        try {

            const response = await authenticatedFetch(
                "https://bankplus-ai.onrender.com/predict-csv",
                {
                    method: "POST",
                    body: formData
                }
            );

            const result = await response.json();

            if (!response.ok) {

                let message = result.detail || "CSV prediction failed.";

                if (typeof message !== "string") {
                    message = JSON.stringify(message);
                }

                throw new Error(message);

            }

            // Store results for downloading.

            bulkPredictionResults = result.results || [];

            // Get the table body.

            const resultsBody =
                document.getElementById("bulkResultsBody");

            if (!resultsBody) {
                throw new Error(
                    "Bulk results table is missing from the HTML."
                );
            }

            resultsBody.innerHTML = "";


            // Display each customer's prediction.

            bulkPredictionResults.forEach(function(customer) {

                const row = document.createElement("tr");

                const customerCell = document.createElement("td");

                customerCell.textContent = customer.customer_id;

                const predictionCell = document.createElement("td");

                predictionCell.textContent = customer.prediction;

                predictionCell.style.color =
                    customer.prediction === "Yes"
                        ? "#059669"
                        : "#dc2626";

                predictionCell.style.fontWeight = "bold";

                const probabilityCell = document.createElement("td");

                probabilityCell.textContent =
                    (Number(customer.probability) * 100).toFixed(2) + "%";


                row.appendChild(customerCell);

                row.appendChild(predictionCell);

                row.appendChild(probabilityCell);
                
                resultsBody.appendChild(row);

            });


            // Calculate summary values.

            const total = Number(result.total_records);

            const yesCount = Number(result.yes_count);

            const noCount = Number(result.no_count);

            let totalProbability = 0;

            bulkPredictionResults.forEach(function(customer) {

                totalProbability += Number(customer.probability);

            });

            const averageProbability =
                bulkPredictionResults.length > 0
                    ? (totalProbability / bulkPredictionResults.length) * 100
                    : 0;


            // Display summary.

            document.getElementById("csvTotal").textContent =
                formatNumber(total);

            document.getElementById("csvYes").textContent =
                formatNumber(yesCount);

            document.getElementById("csvNo").textContent =
                formatNumber(noCount);

            document.getElementById("csvAverage").textContent =
                averageProbability.toFixed(2) + "%";

            document.getElementById("csvBatch").textContent =
                result.batch_id;


            // Show results card.

            if (csvResults) {
                csvResults.classList.remove("hidden");
            }

            csvUploadMessage.textContent =
                "Predictions completed and saved successfully!";

            csvUploadMessage.style.color = "#059669";

        } catch (error) {

            csvUploadMessage.textContent = error.message;

            csvUploadMessage.style.color = "#dc2626";

            console.error("Bulk prediction error:", error);

        } finally {

            uploadCsvButton.disabled = false;

            uploadCsvButton.textContent = "Upload and Predict";

        }

    });

}


// ========================================
// 5. DOWNLOAD BULK PREDICTION RESULTS
// ========================================

if (downloadCsvButton) {

    downloadCsvButton.addEventListener("click", function() {

        if (bulkPredictionResults.length === 0) {

            alert("No prediction results available to download.");

            return;

        }

        const headers = [
            "customer_id",
            "prediction",
            "probability",
            "threshold"
        ];

        const csvRows = [headers.join(",")];

        bulkPredictionResults.forEach(function(customer) {

            const row = headers.map(function(header) {

                let value = customer[header] ?? "";

                value = String(value).replace(/"/g, '""');

                return '"' + value + '"';

            });

            csvRows.push(row.join(","));

        });

        const csvContent = csvRows.join("\n");

        const blob = new Blob(
            [csvContent],
            {
                type: "text/csv;charset=utf-8;"
            }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;

        link.download = "BankPulse_Prediction_Results.csv";

        document.body.appendChild(link);

        link.click();

        document.body.removeChild(link);

        URL.revokeObjectURL(url);

    });

}

// --------------------------------------
// CUSTOMER HISTORY
// --------------------------------------

// Pagination and sorting settings.
const historyPageSize = 10;
let historyCurrentPage = 1;
let historyRecords = [];
let historySortNewestFirst = true;

// Load customer history from FastAPI.
async function loadCustomerHistoryData() {

    const search = document.getElementById("historySearch").value.trim();

    const prediction = document.getElementById(
        "historyPredictionFilter"
    ).value;

    const tableBody = document.getElementById("historyTableBody");
    const totalElement = document.getElementById("historyTotal");
    const message = document.getElementById("historyMessage");

    tableBody.innerHTML = `
        <tr>
            <td colspan="10">Loading customer history...</td>
        </tr>
    `;

    message.textContent = "";

    try {

        // Create API URL with search and filter values.
        const params = new URLSearchParams();

        if (search !== "") {
            params.append("search", search);
        }

        if (prediction !== "") {
            params.append("prediction", prediction);
        }

        const response = await authenticatedFetch(
            `https://bankplus-ai.onrender.com/history?${params.toString()}`
        );

        if (!response.ok) {
            throw new Error("Unable to load customer history.");
        }

        const data = await response.json();

        historyRecords = Array.isArray(data.results) ? data.results : [];
        historyCurrentPage = 1;

        totalElement.textContent = data.total_records ?? historyRecords.length;

        // Show a message when no matching records are available.
        if (historyRecords.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="10">No customer history found.</td>
                </tr>
            `;

            updateHistoryPagination();
            return;
        }

        displayHistoryPage();

    } catch (error) {

        console.error("Customer history error:", error);

        historyRecords = [];

        tableBody.innerHTML = `
            <tr>
                <td colspan="10">Failed to load customer history.</td>
            </tr>
        `;

        totalElement.textContent = "0";
        document.getElementById("historyShowing").textContent = "";
        message.textContent =
            "Please check whether your FastAPI backend is running.";

        updateHistoryPagination();

    }

}


// Display the current page of customer history records.
function displayHistoryPage() {

    const tableBody = document.getElementById("historyTableBody");

    // Sort records by prediction date and time.
    historyRecords.sort(function(first, second) {

        const firstDate = first.predicted_at
            ? new Date(first.predicted_at).getTime()
            : 0;

        const secondDate = second.predicted_at
            ? new Date(second.predicted_at).getTime()
            : 0;

        return historySortNewestFirst
            ? secondDate - firstDate
            : firstDate - secondDate;

    });

    const startIndex = (historyCurrentPage - 1) * historyPageSize;
    const endIndex = startIndex + historyPageSize;

    const pageRecords = historyRecords.slice(startIndex, endIndex);

    tableBody.innerHTML = pageRecords.map(record => {

        const probability = (
            Number(record.probability) * 100
        ).toFixed(2);

        const predictionDate = record.predicted_at
    ? new Date(
        record.predicted_at.replace(" ", "T") + "Z"
      ).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
      })
    : "N/A";

        const prediction = String(record.prediction ?? "N/A");
        const predictionColor = prediction.toLowerCase() === "yes"
            ? "#059669"
            : "#dc2626";

        return `
            <tr>
                <td>${escapeHistoryValue(record.prediction_id)}</td>
                <td>${escapeHistoryValue(record.customer_id)}</td>
                <td>${escapeHistoryValue(record.age)}</td>
                <td>${escapeHistoryValue(record.job)}</td>
                <td>${escapeHistoryValue(record.education)}</td>
                <td style="color: ${predictionColor}; font-weight: 600;">
                    ${escapeHistoryValue(prediction)}
                </td>
                <td>${probability}%</td>
                <td>${escapeHistoryValue(record.batch_id ?? "N/A")}</td>
                <td>${escapeHistoryValue(record.file_name ?? "N/A")}</td>
                <td>${escapeHistoryValue(predictionDate)}</td>
            </tr>
        `;

    }).join("");

    updateHistoryPagination();

}


// Update Previous/Next buttons and page information.
function updateHistoryPagination() {

    const totalPages = Math.max(
        1,
        Math.ceil(historyRecords.length / historyPageSize)
    );

    const previousButton = document.getElementById(
        "historyPreviousButton"
    );

    const nextButton = document.getElementById(
        "historyNextButton"
    );

    const pageInfo = document.getElementById("historyPageInfo");
    const showingInfo = document.getElementById("historyShowing");

    previousButton.disabled = historyCurrentPage <= 1;
    nextButton.disabled = historyCurrentPage >= totalPages;

    pageInfo.textContent = `Page ${historyCurrentPage} of ${totalPages}`;

    if (historyRecords.length === 0) {
        showingInfo.textContent = "(Showing 0 records)";
    } else {
        const firstRecord = (historyCurrentPage - 1) * historyPageSize + 1;
        const lastRecord = Math.min(
            historyCurrentPage * historyPageSize,
            historyRecords.length
        );

        showingInfo.textContent =
            `(Showing ${firstRecord}-${lastRecord} of ${historyRecords.length})`;
    }

}


// Safely display values inside the HTML table.
function escapeHistoryValue(value) {

    if (value === null || value === undefined) {
        return "N/A";
    }

    return String(value).replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });

}


// Search button.
document.getElementById("historySearchButton")
    .addEventListener("click", function () {
        loadCustomerHistoryData();
    });


// Reset button.
document.getElementById("historyResetButton")
    .addEventListener("click", function () {

        document.getElementById("historySearch").value = "";

        document.getElementById(
            "historyPredictionFilter"
        ).value = "";

        loadCustomerHistoryData();

    });


// Press Enter to search.
document.getElementById("historySearch")
    .addEventListener("keypress", function (event) {

        if (event.key === "Enter") {
            loadCustomerHistoryData();
        }

    });


// Filter when Yes or No is selected.
document.getElementById("historyPredictionFilter")
    .addEventListener("change", function () {
        loadCustomerHistoryData();
    });


// Sort records by prediction date and time.
document.getElementById("historySortButton")
    .addEventListener("click", function () {

        historySortNewestFirst = !historySortNewestFirst;
        historyCurrentPage = 1;

        this.textContent = historySortNewestFirst
            ? "Sort: Oldest First"
            : "Sort: Newest First";

        displayHistoryPage();

    });


// Previous page button.
document.getElementById("historyPreviousButton")
    .addEventListener("click", function () {

        if (historyCurrentPage > 1) {
            historyCurrentPage--;
            displayHistoryPage();
        }

    });


// Next page button.
document.getElementById("historyNextButton")
    .addEventListener("click", function () {

        const totalPages = Math.ceil(
            historyRecords.length / historyPageSize
        );

        if (historyCurrentPage < totalPages) {
            historyCurrentPage++;
            displayHistoryPage();
        }

    });


// ==========================================
// REPORTS AND ANALYTICS
// ==========================================

// Store chart objects so we can destroy old charts
// before creating new ones.

let distributionChart = null;
let percentageChart = null;


// Load Reports Data from FastAPI

async function loadReportsData() {

    const message = document.getElementById("reportsMessage");

    const batchBody = document.getElementById("reportsBatchBody");

    message.textContent = "Loading reports...";

    try {

        const response = await authenticatedFetch(
            "https://bankplus-ai.onrender.com/reports"
        );

        if (!response.ok) {
            throw new Error("Unable to load reports.");
        }

        const data = await response.json();


        // --------------------------------
        // 1. UPDATE SUMMARY CARDS
        // --------------------------------

        document.getElementById("reportTotal").textContent =
            data.total_predictions;

        document.getElementById("reportYes").textContent =
            data.yes_count;

        document.getElementById("reportNo").textContent =
            data.no_count;

        document.getElementById("reportAverage").textContent =
            Number(data.average_probability).toFixed(2) + "%";


        // --------------------------------
        // 2. UPDATE PREDICTION CHARTS
        // --------------------------------

        const yesCount = Number(data.yes_count);
        const noCount = Number(data.no_count);

        const distributionCanvas = document.getElementById(
            "predictionDistributionChart"
        );

        const percentageCanvas = document.getElementById(
            "predictionPercentageChart"
        );

        // Remove previous charts

        if (distributionChart) {
            distributionChart.destroy();
        }

        if (percentageChart) {
            percentageChart.destroy();
        }

        if (typeof Chart === "undefined") {
            throw new Error(
                "Chart.js is not loaded. Please check your HTML script imports."
            );
        }

        // Doughnut Chart

        distributionChart = new Chart(distributionCanvas, {

            type: "doughnut",

            data: {
                labels: ["Yes Predictions", "No Predictions"],

                datasets: [{
                    data: [yesCount, noCount],

                    backgroundColor: [
                        "#16a34a",
                        "#dc2626"
                    ],

                    borderWidth: 2,
                    borderColor: "#ffffff"
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        position: "bottom"
                    }
                }
            }

        });


        // Pie Chart

        percentageChart = new Chart(percentageCanvas, {

            type: "pie",

            data: {
                labels: ["Yes Predictions", "No Predictions"],

                datasets: [{
                    data: [yesCount, noCount],

                    backgroundColor: [
                        "#2563eb",
                        "#f59e0b"
                    ],

                    borderWidth: 2,
                    borderColor: "#ffffff"
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                plugins: {
                    legend: {
                        position: "bottom"
                    }
                }
            }

        });


        // --------------------------------
        // 3. DISPLAY CSV BATCH REPORTS
        // --------------------------------

        if (!data.batches || data.batches.length === 0) {

            batchBody.innerHTML = `
                <tr>
                    <td colspan="7">No CSV batch records found.</td>
                </tr>
            `;

        } else {

            batchBody.innerHTML = data.batches.map(batch => {

                const uploadDate = batch.uploaded_at
    ? new Date(
        String(batch.uploaded_at).replace(" ", "T") + "Z"
      ).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
      })
    : "N/A";

                return `
                    <tr>
                        <td>${escapeHistoryValue(batch.batch_id)}</td>

                        <td>${escapeHistoryValue(batch.file_name)}</td>

                        <td>${escapeHistoryValue(batch.total_records)}</td>

                        <td>${escapeHistoryValue(batch.prediction_count)}</td>

                        <td>${escapeHistoryValue(batch.yes_count ?? 0)}</td>

                        <td>${escapeHistoryValue(batch.no_count ?? 0)}</td>

                        <td>${escapeHistoryValue(uploadDate)}</td>
                    </tr>
                `;

            }).join("");

        }

        message.textContent = "Reports loaded successfully.";

    } catch (error) {

        console.error("Reports Error:", error);

        message.textContent =
            "Unable to load reports. Please check your backend.";

        batchBody.innerHTML = `
            <tr>
                <td colspan="7">Failed to load batch reports.</td>
            </tr>
        `;

    }

}


// ------------------------------------------
// REFRESH REPORTS BUTTON
// ------------------------------------------

document.getElementById("refreshReportsButton")
    .addEventListener("click", function () {

        loadReportsData();

    });

// ========================================
// 6. INITIAL PAGE
// ========================================

showPage("dashboard");

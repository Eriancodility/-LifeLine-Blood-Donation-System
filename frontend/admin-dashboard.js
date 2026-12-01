const API_URL = "http://localhost:3000/api";

const token = localStorage.getItem("lifeline_token");
const user = JSON.parse(localStorage.getItem("lifeline_user") || "{}");

// Protect the dashboard
if (!token) {
    window.location.href = "login.html";
}

// Check administrator role
if (user.role !== "admin") {
    alert("Access denied. Administrator privileges required.");
    window.location.href = "index.html";
}

// API REQUEST HELPER
async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// LOAD HOSPITALS
async function loadHospitals() {
    const tableBody = document.getElementById("hospitalTableBody");

    tableBody.innerHTML = `
<tr>
<td colspan="6">Loading hospitals...</td>
</tr>
`;

    try {
        const data = await apiRequest("/admin/hospitals/pending");

        const hospitals = data.hospitals || [];

        // UPDATE STATISTICS
        document.getElementById("totalHospitals").textContent =
            hospitals.length;

        document.getElementById("pendingHospitals").textContent =
            hospitals.length;

        document.getElementById("verifiedHospitals").textContent = "—";

        document.getElementById("rejectedHospitals").textContent = "—";

        // DISPLAY HOSPITALS
        if (hospitals.length === 0) {
            tableBody.innerHTML = `
<tr>
<td colspan="6">No pending hospitals found.</td>
</tr>
`;
            return;
        }

        tableBody.innerHTML = "";

        hospitals.forEach(hospital => {
            const row = document.createElement("tr");

            row.innerHTML = `
<td>${hospital.hospital_id}</td>
<td>${hospital.hospital_name}</td>
<td>${hospital.email || "N/A"}</td>
<td>${hospital.county || "N/A"}</td>
<td>
                    <span class="status pending">
                        ${hospital.verification_status}
                    </span>
</td>
<td>
    <button class="action-btn approve-btn"
            onclick="approveHospital(${hospital.hospital_id})">
        Approve
    </button>

    <button class="action-btn reject-btn"
            onclick="rejectHospital(${hospital.hospital_id})">
        Reject
    </button>
</td>
    `;

            tableBody.appendChild(row);
        });

    } catch (error) {
        console.error("Hospital loading error:", error);

        tableBody.innerHTML = `
<tr>
<td colspan="6">
    Failed to load hospitals: ${error.message}
</td>
</tr>
`;
    }
}

// LOAD ADMIN STATISTICS
async function loadStatistics() {
    try {
        const data = await apiRequest("/admin/dashboard");

        const stats = data.statistics;

        document.getElementById("totalHospitals").textContent =
            stats.total_hospitals;

        document.getElementById("pendingHospitals").textContent =
            stats.pending_hospitals;

        document.getElementById("verifiedHospitals").textContent =
            stats.verified_hospitals;

        // Rejected count will be added later
        document.getElementById("rejectedHospitals").textContent = "—";

    } catch (error) {
        console.error("Statistics error:", error);
    }
}

// APPROVE HOSPITAL
async function approveHospital(hospitalId) {
    const confirmed = confirm(
        "Are you sure you want to approve this hospital?"
    );

    if (!confirmed) return;

    try {
        const data = await apiRequest(
            `/admin/hospitals/${hospitalId}/approve`,
{
    method: "PATCH"
}
);

alert(data.message || "Hospital approved successfully!");

await loadHospitals();
await loadStatistics();

} catch (error) {
    alert("Approval failed: " + error.message);
    console.error(error);
}
}

// REJECT HOSPITAL
async function rejectHospital(hospitalId) {
    const confirmed = confirm(
        "Are you sure you want to reject this hospital?"
    );

    if (!confirmed) return;

    try {
        const data = await apiRequest(
            `/admin/hospitals/${hospitalId}/reject`,
            {
                method: "PATCH"
            }
        );

        alert(data.message || "Hospital rejected successfully!");

        await loadHospitals();
        await loadStatistics();

    } catch (error) {
        alert("Rejection failed: " + error.message);
        console.error(error);
    }
}

// LOGOUT
document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("lifeline_token");
    localStorage.removeItem("lifeline_user");

    window.location.href = "login.html";
});

// REFRESH
document.getElementById("refreshBtn").addEventListener("click", async () => {
    await loadHospitals();
    await loadStatistics();
});

// INITIALIZE DASHBOARD
async function initializeDashboard() {
    await loadStatistics();
    await loadHospitals();
    await loadBloodRequests();
}
// ==========================================
// LOAD BLOOD REQUESTS
// ==========================================

async function loadBloodRequests() {
    const tableBody = document.getElementById("requestsTableBody");

    tableBody.innerHTML = `
        <tr>
            <td colspan="8">Loading blood requests...</td>
        </tr>
    `;

    try {
        const data = await apiRequest("/admin/blood-requests");

        const requests = data.requests || [];

        if (requests.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="8">No blood requests found.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = "";

        requests.forEach(request => {
            const row = document.createElement("tr");

            if (request.urgency === "emergency") {
                row.classList.add("emergency-row");
            }

            const status = request.status;
            const urgency = request.urgency;

            let actions = "";

            if (status === "pending") {
                actions = `
                    <button class="request-action request-approve"
                        onclick="approveRequest(${request.request_id})">
                        Approve
                    </button>

                    <button class="request-action request-reject"
                        onclick="rejectRequest(${request.request_id})">
                        Reject
                    </button>
                `;
            } else if (status === "approved") {
                actions = `
                    <button class="request-action request-fulfill"
                        onclick="fulfillRequest(${request.request_id})">
                        Fulfill
                    </button>

                    <button class="request-action request-reject"
                        onclick="rejectRequest(${request.request_id})">
                        Reject
                    </button>
                `;
            } else {
                actions = `<span>Completed</span>`;
            }

            row.innerHTML = `
                <td>${request.request_id}</td>

                <td>${request.hospital_name || "Unknown Hospital"}</td>

                <td>
                    <strong>${request.blood_group}</strong>
                </td>

                <td>${request.units_requested}</td>

                <td>${request.patient_reference || "N/A"}</td>

                <td>
                    <span class="urgency ${urgency}">
                        ${urgency}
                    </span>
                </td>

                <td>
                    <span class="status ${status}">
                        ${status}
                    </span>
                </td>

                <td>${actions}</td>
            `;

            tableBody.appendChild(row);
        });

    } catch (error) {
        console.error("Blood requests error:", error);

        tableBody.innerHTML = `
            <tr>
                <td colspan="8">
                    Failed to load blood requests: ${error.message}
                </td>
            </tr>
        `;
    }
}


// ==========================================
// APPROVE BLOOD REQUEST
// ==========================================

async function approveRequest(requestId) {
    if (!confirm("Approve this blood request?")) {
        return;
    }

    try {
        const data = await apiRequest(
            `/admin/blood-requests/${requestId}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    status: "approved"
                })
            }
        );

        alert(data.message || "Blood request approved!");

        await loadBloodRequests();

    } catch (error) {
        alert("Approval failed: " + error.message);
    }
}


// ==========================================
// REJECT BLOOD REQUEST
// ==========================================

async function rejectRequest(requestId) {
    if (!confirm("Reject this blood request?")) {
        return;
    }

    try {
        const data = await apiRequest(
            `/admin/blood-requests/${requestId}/status`,
            {
                method: "PATCH",
                body: JSON.stringify({
                    status: "rejected"
                })
            }
        );

        alert(data.message || "Blood request rejected!");

        await loadBloodRequests();

    } catch (error) {
        alert("Rejection failed: " + error.message);
    }
}


// ==========================================
// FULFILL BLOOD REQUEST
// ==========================================

async function fulfillRequest(requestId) {
    if (!confirm(
        "Fulfill this request? Blood units will be deducted from inventory."
    )) {
        return;
    }

    try {
        const data = await apiRequest(
            `/admin/blood-requests/${requestId}/fulfill`,
            {
                method: "PATCH"
            }
        );

        alert(data.message || "Blood request fulfilled successfully!");

        await loadBloodRequests();

    } catch (error) {
        alert("Fulfillment failed: " + error.message);
    }
}


// ==========================================
// REFRESH BLOOD REQUESTS
// ==========================================

document.getElementById("refreshRequestsBtn")
    .addEventListener("click", loadBloodRequests);

initializeDashboard();
// ==========================================
// BLOOD INVENTORY MANAGEMENT
// ==========================================

const inventoryTableBody = document.getElementById("inventoryTableBody");
const inventorySearch = document.getElementById("inventorySearch");
const inventoryBloodGroupFilter = document.getElementById("inventoryBloodGroupFilter");
const refreshInventoryBtn = document.getElementById("refreshInventoryBtn");
const lowStockList = document.getElementById("lowStockList");

let inventoryData = [];

// Blood group card ID mapping
const bloodGroupCardIds = {
    "O+": "stock-O-positive",
    "O-": "stock-O-negative",
    "A+": "stock-A-positive",
    "A-": "stock-A-negative",
    "B+": "stock-B-positive",
    "B-": "stock-B-negative",
    "AB+": "stock-AB-positive",
    "AB-": "stock-AB-negative"
};


// LOAD INVENTORY
async function loadInventory() {

    try {

        const data = await apiRequest("/donations/inventory");

        inventoryData = data.inventory || [];

        renderInventoryTable(inventoryData);
        loadInventorySummary();
        renderLowStockAlerts(inventoryData);

    } catch (error) {

        console.error("Inventory loading error:", error);

        inventoryTableBody.innerHTML = `
            <tr>
                <td colspan="5">Failed to load inventory.</td>
            </tr>
        `;

        lowStockList.innerHTML = `
            <p>Unable to load stock alerts.</p>
        `;

    }

}


// LOAD INVENTORY SUMMARY
async function loadInventorySummary() {

    try {

        const data = await apiRequest("/donations/inventory-summary");

        const summary = data.summary || [];

        // Reset cards
        Object.values(bloodGroupCardIds).forEach(id => {
            const card = document.getElementById(id);

            if (card) {
                card.textContent = "0";
            }
        });

        // Update cards
        summary.forEach(item => {

            const cardId = bloodGroupCardIds[item.blood_group];
            const card = document.getElementById(cardId);

            if (card) {
                card.textContent = Number(item.total_units);
            }

        });

    } catch (error) {

        console.error("Inventory summary error:", error);

    }

}


// RENDER INVENTORY TABLE
function renderInventoryTable(data) {

    if (!data || data.length === 0) {

        inventoryTableBody.innerHTML = `
            <tr>
                <td colspan="5">No inventory records found.</td>
            </tr>
        `;

        return;

    }

    inventoryTableBody.innerHTML = data.map(item => {

        const units = Number(item.units_available);

        let status;
        let statusClass;

        if (units === 0) {

            status = "Out of Stock";
            statusClass = "status-empty";

        } else if (units <= 5) {

            status = "Low Stock";
            statusClass = "status-low";

        } else {

            status = "Available";
            statusClass = "status-available";

        }

        return `
            <tr>

                <td>${item.hospital_name}</td>

                <td>
                    <strong>${item.blood_group}</strong>
                </td>

                <td>${units}</td>

                <td>
                    ${item.last_updated
            ? new Date(item.last_updated).toLocaleString()
            : "N/A"}
                </td>

                <td>
                    <span class="inventory-status ${statusClass}">
                        ${status}
                    </span>
                </td>

            </tr>
        `;

    }).join("");

}


// LOW STOCK ALERTS
function renderLowStockAlerts(data) {

    const lowStock = data.filter(item =>
        Number(item.units_available) <= 5
    );

    if (lowStock.length === 0) {

        lowStockList.innerHTML = `
            <p class="no-alerts">
                No low-stock alerts. All inventory is adequately stocked.
            </p>
        `;

        return;

    }

    lowStockList.innerHTML = lowStock.map(item => `

        <div class="low-stock-item">

            <div>
                <strong>${item.hospital_name}</strong>
                <span> - ${item.blood_group}</span>
            </div>

            <strong>
                ${item.units_available} units remaining
            </strong>

        </div>

    `).join("");

}


// SEARCH INVENTORY
function filterInventory() {

    const searchText = inventorySearch.value.toLowerCase();
    const selectedBloodGroup = inventoryBloodGroupFilter.value;

    const filteredData = inventoryData.filter(item => {

        const matchesHospital =
            item.hospital_name.toLowerCase().includes(searchText);

        const matchesBloodGroup =
            selectedBloodGroup === "" ||
            item.blood_group === selectedBloodGroup;

        return matchesHospital && matchesBloodGroup;

    });

    renderInventoryTable(filteredData);

}


// EVENT LISTENERS
if (inventorySearch) {
    inventorySearch.addEventListener("input", filterInventory);
}

if (inventoryBloodGroupFilter) {
    inventoryBloodGroupFilter.addEventListener("change", filterInventory);
}

if (refreshInventoryBtn) {
    refreshInventoryBtn.addEventListener("click", loadInventory);
}


// INITIAL LOAD
loadInventory();
// ==================================================
// ADMIN DONOR MANAGEMENT
// ==================================================

const donorTableBody = document.getElementById("donorTableBody");

const totalDonorsElement = document.getElementById("totalDonors");
const eligibleDonorsElement = document.getElementById("eligibleDonors");
const pendingDonorsElement = document.getElementById("pendingDonors");

const donorSearch = document.getElementById("donorSearch");
const donorBloodGroupFilter = document.getElementById("donorBloodGroupFilter");
const donorEligibilityFilter = document.getElementById("donorEligibilityFilter");
const refreshDonorsBtn = document.getElementById("refreshDonorsBtn");

let donorData = [];


// ==================================================
// LOAD DONORS
// ==================================================

async function loadDonors() {

    try {

        donorTableBody.innerHTML = `
            <tr>
                <td colspan="9">Loading donors...</td>
            </tr>
        `;

        const data = await apiRequest("/admin/donors");

        donorData = data.donors || [];

        updateDonorStatistics();

        renderDonors();

    } catch (error) {

        console.error("Donor loading error:", error);

        donorTableBody.innerHTML = `
            <tr>
                <td colspan="9">Failed to load donors.</td>
            </tr>
        `;

    }

}


// ==================================================
// DONOR STATISTICS
// ==================================================

function updateDonorStatistics() {

    totalDonorsElement.textContent = donorData.length;

    const eligible = donorData.filter(
        donor => donor.eligibility_status === "eligible"
    ).length;

    const pending = donorData.filter(
        donor => donor.eligibility_status === "pending"
    ).length;

    eligibleDonorsElement.textContent = eligible;

    pendingDonorsElement.textContent = pending;

}


// ==================================================
// DISPLAY DONORS
// ==================================================

function renderDonors() {

    const searchTerm = donorSearch.value.toLowerCase().trim();

    const selectedBloodGroup = donorBloodGroupFilter.value;

    const selectedEligibility = donorEligibilityFilter.value;

    const filteredDonors = donorData.filter(donor => {

        const matchesSearch =
            (donor.full_name || "").toLowerCase().includes(searchTerm) ||
            (donor.email || "").toLowerCase().includes(searchTerm) ||
            (donor.phone || "").toLowerCase().includes(searchTerm) ||
            (donor.county || "").toLowerCase().includes(searchTerm);

        const matchesBloodGroup =
            !selectedBloodGroup ||
            donor.blood_group === selectedBloodGroup;

        const matchesEligibility =
            !selectedEligibility ||
            donor.eligibility_status === selectedEligibility;

        return matchesSearch && matchesBloodGroup && matchesEligibility;

    });


    if (filteredDonors.length === 0) {

        donorTableBody.innerHTML = `
            <tr>
                <td colspan="9">No donors found.</td>
            </tr>
        `;

        return;

    }


    donorTableBody.innerHTML = filteredDonors.map(donor => {

        const lastDonation = donor.last_donation_date
            ? new Date(donor.last_donation_date).toLocaleDateString()
            : "Never";

        return `
            <tr>

                <td>${donor.donor_id}</td>

                <td>${donor.full_name}</td>

                <td>
                    <strong>${donor.blood_group}</strong>
                </td>

                <td>${donor.phone || "N/A"}</td>

                <td>${donor.email || "N/A"}</td>

                <td>${donor.county || "N/A"}</td>

                <td>
                    <span class="status-badge ${donor.eligibility_status}">
                        ${donor.eligibility_status || "Unknown"}
                    </span>
                </td>

                <td>${lastDonation}</td>

               <td>
                     <button
                             class="view-donor-btn"
                             onclick="viewDonor(${donor.donor_id})"
                     >
                            View
                     </button>

                     <button
                          class="manage-eligibility-btn"
                           onclick="manageEligibility(${donor.donor_id})"
                     >
                           Manage Eligibility
                     </button>
                     </td> 

            </tr>
        `;

    }).join("");

}

// ==================================================
// VIEW DONOR DETAILS MODAL
// ==================================================

function viewDonor(donorId) {

    const donor = donorData.find(
        donor => donor.donor_id === donorId
    );

    if (!donor) {
        alert("Donor not found.");
        return;
    }

    const donorModal = document.getElementById("donorModal");
    const donorModalBody = document.getElementById("donorModalBody");

    const lastDonation = donor.last_donation_date
        ? new Date(donor.last_donation_date).toLocaleDateString()
        : "Never donated";

    const dateOfBirth = donor.date_of_birth
        ? new Date(donor.date_of_birth).toLocaleDateString()
        : "Not provided";

    donorModalBody.innerHTML = `

        <div class="donor-blood-display">
            <h3>${donor.blood_group}</h3>
            <p>Donor Blood Group</p>
        </div>

        <div class="donor-details-grid">

            <div class="donor-detail-item">
                <label>Donor ID</label>
                <p>${donor.donor_id}</p>
            </div>

            <div class="donor-detail-item">
                <label>Full Name</label>
                <p>${donor.full_name || "N/A"}</p>
            </div>

            <div class="donor-detail-item">
                <label>Phone Number</label>
                <p>${donor.phone || "N/A"}</p>
            </div>

            <div class="donor-detail-item">
                <label>Email Address</label>
                <p>${donor.email || "N/A"}</p>
            </div>

            <div class="donor-detail-item">
                <label>County</label>
                <p>${donor.county || "N/A"}</p>
            </div>

            <div class="donor-detail-item">
                <label>Address</label>
                <p>${donor.address || "N/A"}</p>
            </div>

            <div class="donor-detail-item">
                <label>Gender</label>
                <p>${donor.gender || "N/A"}</p>
            </div>

            <div class="donor-detail-item">
                <label>Date of Birth</label>
                <p>${dateOfBirth}</p>
            </div>

            <div class="donor-detail-item">
                <label>Eligibility Status</label>
                <p>${donor.eligibility_status || "Unknown"}</p>
            </div>

            <div class="donor-detail-item">
                <label>Last Donation</label>
                <p>${lastDonation}</p>
            </div>

        </div>

    `;

    donorModal.classList.add("active");

}
// ==================================================
// MANAGE DONOR ELIGIBILITY
// ==================================================

function manageEligibility(donorId) {

    const donor = donorData.find(
        donor => donor.donor_id === donorId
    );

    if (!donor) {
        alert("Donor not found.");
        return;
    }

    document.getElementById("eligibilityDonorId").value =
        donor.donor_id;

    document.getElementById("eligibilityStatus").value =
        donor.eligibility_status || "pending";

    document.getElementById("eligibilityReason").value =
        donor.eligibility_reason || "";

    document.getElementById("nextEligibleDate").value =
        donor.next_eligible_date
            ? String(donor.next_eligible_date).substring(0, 10)
            : "";

    document.getElementById("eligibilityModal").classList.add("active");
}


// CLOSE ELIGIBILITY MODAL

document.getElementById("closeEligibilityModal")
    .addEventListener("click", function () {

        document.getElementById("eligibilityModal")
            .classList.remove("active");

    });


// CLOSE WHEN CLICKING OUTSIDE

document.getElementById("eligibilityModal")
    .addEventListener("click", function (event) {

        if (event.target === this) {
            this.classList.remove("active");
        }

    });


// SAVE ELIGIBILITY CHANGES

document.getElementById("saveEligibilityBtn")
    .addEventListener("click", async function () {

        const donorId =
            document.getElementById("eligibilityDonorId").value;

        const eligibilityStatus =
            document.getElementById("eligibilityStatus").value;

        const eligibilityReason =
            document.getElementById("eligibilityReason").value.trim();

        const nextEligibleDate =
            document.getElementById("nextEligibleDate").value;

        if (eligibilityStatus === "ineligible" && !eligibilityReason) {
            alert("Please provide a reason for ineligibility.");
            return;
        }

        try {

            const data = await apiRequest(
                `/admin/donors/${donorId}/eligibility`,
                {
                    method: "PATCH",
                    body: JSON.stringify({
                        eligibility_status: eligibilityStatus,
                        eligibility_reason: eligibilityReason,
                        next_eligible_date: nextEligibleDate || null
                    })
                }
            );

            alert(data.message || "Donor eligibility updated successfully.");

            document.getElementById("eligibilityModal")
                .classList.remove("active");

            await loadDonors();

        } catch (error) {

            console.error("Eligibility update error:", error);

            alert("Failed to update eligibility: " + error.message);

        }

    });

// ==================================================
// CLOSE DONOR MODAL
// ==================================================

const closeDonorModalBtn = document.getElementById("closeDonorModal");

closeDonorModalBtn.addEventListener("click", function () {

    document.getElementById("donorModal").classList.remove("active");

});


// CLOSE MODAL WHEN CLICKING OUTSIDE

document.getElementById("donorModal").addEventListener("click", function (event) {

    if (event.target === this) {
        this.classList.remove("active");
    }

});


// CLOSE MODAL WITH ESCAPE KEY

document.addEventListener("keydown", function (event) {

    if (event.key === "Escape") {
        document.getElementById("donorModal").classList.remove("active");
    }

});



// ==================================================
// SEARCH AND FILTER
// ==================================================

donorSearch.addEventListener("input", renderDonors);

donorBloodGroupFilter.addEventListener("change", renderDonors);

donorEligibilityFilter.addEventListener("change", renderDonors);


// ==================================================
// REFRESH DONORS
// ==================================================

refreshDonorsBtn.addEventListener("click", loadDonors);


// ==================================================
// INITIALIZE DONOR MANAGEMENT
// ==================================================

loadDonors();

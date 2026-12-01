// ==========================================
// LIFELINE HOSPITAL DASHBOARD
// ==========================================

const API_URL = "http://localhost:3000/api";

const token = localStorage.getItem("lifeline_token");
const user = JSON.parse(localStorage.getItem("lifeline_user") || "{}");


// Protect dashboard
if (!token) {
    window.location.href = "login.html";
}


// ==========================================
// API REQUEST HELPER
// ==========================================

async function apiRequest(endpoint, options = {}) {

    const response = await fetch(`${API_URL}${endpoint}`, {

        ...options,

        headers: {

            "Content-Type": "application/json",

            "Authorization": `Bearer ${token}`,

            ...options.headers

        }

    });

    const data = await response.json();

    if (!response.ok) {

        throw new Error(data.message || "Request failed");

    }

    return data;

}


// ==========================================
// LOAD HOSPITAL PROFILE
// ==========================================

async function loadHospitalProfile() {

    try {

        const result = await apiRequest("/hospitals/profile");

        const hospital = result.hospital;

        document.getElementById("hospitalName").textContent =
            hospital.hospital_name || "Hospital";

        document.getElementById("profileHospitalName").textContent =
            hospital.hospital_name || "-";

        document.getElementById("profileEmail").textContent =
            hospital.email || "-";

        document.getElementById("profilePhone").textContent =
            hospital.phone || "-";

        document.getElementById("profileCounty").textContent =
            hospital.county || "-";

        document.getElementById("profileLocation").textContent =
            hospital.location || "-";

        document.getElementById("profileVerification").textContent =
            hospital.verification_status || "Pending";

        document.getElementById("verificationStatus").textContent =
            hospital.verification_status || "Pending Verification";

    } catch (error) {

        console.error("Hospital profile error:", error);

        document.getElementById("hospitalName").textContent =
            "Hospital";

        document.getElementById("verificationStatus").textContent =
            "Unable to load status";

    }

}


// ==========================================
// LOAD REQUEST STATISTICS
// ==========================================

async function loadRequestStatistics() {

    try {

        const result = await apiRequest("/hospitals/my-requests");

        const requests = result.requests || [];

        document.getElementById("totalRequests").textContent =
            requests.length;

        document.getElementById("pendingRequests").textContent =
            requests.filter(request =>
                request.status?.toLowerCase() === "pending"
            ).length;

        document.getElementById("approvedRequests").textContent =
            requests.filter(request =>
                request.status?.toLowerCase() === "approved"
            ).length;

        document.getElementById("fulfilledRequests").textContent =
            requests.filter(request =>
                request.status?.toLowerCase() === "fulfilled"
            ).length;

        document.getElementById("emergencyRequests").textContent =
            requests.filter(request =>
                request.urgency?.toLowerCase() === "emergency"
            ).length;

    } catch (error) {

        console.error("Statistics error:", error);

    }

}


// ==========================================
// LOAD HOSPITAL REQUESTS
// ==========================================

async function loadHospitalRequests() {

    const tableBody = document.getElementById("requestsTableBody");

    try {

        const result = await apiRequest("/hospitals/my-requests");

        const requests = result.requests || [];

        tableBody.innerHTML = "";

        if (requests.length === 0) {

            const row = document.createElement("tr");

            const cell = document.createElement("td");

            cell.colSpan = 7;

            cell.textContent = "No blood requests submitted yet.";

            row.appendChild(cell);

            tableBody.appendChild(row);

            return;

        }

        requests.forEach(request => {

            const row = document.createElement("tr");

            const values = [

                request.request_id,

                request.patient_name,

                request.blood_group,

                request.units_requested,

                request.urgency,

                request.status,

                request.created_at
                    ? new Date(request.created_at).toLocaleDateString()
                    : "-"

            ];

            values.forEach(value => {

                const cell = document.createElement("td");

                cell.textContent = value ?? "-";

                row.appendChild(cell);

            });

            tableBody.appendChild(row);

        });

    } catch (error) {

        console.error("Requests error:", error);

        tableBody.innerHTML = "";

        const row = document.createElement("tr");

        const cell = document.createElement("td");

        cell.colSpan = 7;

        cell.textContent = "Failed to load requests.";

        row.appendChild(cell);

        tableBody.appendChild(row);

    }

}


// ==========================================
// LOAD BLOOD INVENTORY
// ==========================================

async function loadInventory() {

    const tableBody = document.getElementById("inventoryTableBody");

    try {

        const result = await apiRequest("/donations/inventory");

        const inventory = result.inventory || [];

        tableBody.innerHTML = "";

        if (inventory.length === 0) {

            const row = document.createElement("tr");

            const cell = document.createElement("td");

            cell.colSpan = 3;

            cell.textContent = "No inventory available.";

            row.appendChild(cell);

            tableBody.appendChild(row);

            return;

        }

        inventory.forEach(item => {

            const row = document.createElement("tr");

            const bloodCell = document.createElement("td");

            const unitsCell = document.createElement("td");

            const statusCell = document.createElement("td");

            bloodCell.textContent = item.blood_group;

            unitsCell.textContent = item.units_available;

            if (item.units_available > 10) {

                statusCell.textContent = "Available";

            } else if (item.units_available > 0) {

                statusCell.textContent = "Low Stock";

            } else {

                statusCell.textContent = "Out of Stock";

            }

            row.appendChild(bloodCell);

            row.appendChild(unitsCell);

            row.appendChild(statusCell);

            tableBody.appendChild(row);

        });

    } catch (error) {

        console.error("Inventory error:", error);

        tableBody.innerHTML = "";

        const row = document.createElement("tr");

        const cell = document.createElement("td");

        cell.colSpan = 3;

        cell.textContent = "Failed to load inventory.";

        row.appendChild(cell);

        tableBody.appendChild(row);

    }

}


// ==========================================
// SUBMIT BLOOD REQUEST
// ==========================================

document.getElementById("bloodRequestForm")
    .addEventListener("submit", async function(event) {

        event.preventDefault();

        const message = document.getElementById("requestMessage");

        const submitButton =
            document.getElementById("submitRequestBtn");

        const requestData = {

            blood_group:
            document.getElementById("bloodGroup").value,

            units_requested:
                Number(document.getElementById("units").value),

            patient_name:
                document.getElementById("patientName").value.trim(),

            urgency:
            document.getElementById("urgency").value,

            notes:
                document.getElementById("hospitalNotes").value.trim()

        };

        try {

            submitButton.disabled = true;

            submitButton.textContent = "Submitting...";

            const result = await apiRequest(
                "/hospitals/request-blood",
                {
                    method: "POST",
                    body: JSON.stringify(requestData)
                }
            );

            message.textContent =
                result.message || "Blood request submitted successfully!";

            message.style.color = "green";

            this.reset();

            await loadHospitalRequests();

            await loadRequestStatistics();

        } catch (error) {

            message.textContent = error.message;

            message.style.color = "red";

        } finally {

            submitButton.disabled = false;

            submitButton.textContent = "Submit Blood Request";

        }

    });


// ==========================================
// LOGOUT
// ==========================================

document.getElementById("logoutBtn")
    .addEventListener("click", function() {

        localStorage.removeItem("lifeline_token");

        localStorage.removeItem("lifeline_user");

        window.location.href = "login.html";

    });


// ==========================================
// INITIALIZE
// ==========================================

async function initializeHospitalDashboard() {

    await loadHospitalProfile();

    await loadHospitalRequests();

    await loadRequestStatistics();

    await loadInventory();

}

initializeHospitalDashboard();
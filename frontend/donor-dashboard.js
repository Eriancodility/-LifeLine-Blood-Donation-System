const API_URL = "http://localhost:3000/api";

const token = localStorage.getItem("lifeline_token");
const user = JSON.parse(localStorage.getItem("lifeline_user") || "{}");

if (!token) {
    window.location.href = "login.html";
}

// Display username
document.getElementById("userName").textContent =
    user.full_name || user.name || "Donor";

// API request helper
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


// =============================
// LOAD DONOR PROFILE
// =============================

async function loadProfile() {

    try {

        const result = await apiRequest("/donors/profile");

        const donor = result.donor;

        // Profile information
        document.getElementById("profileName").textContent =
            donor.full_name || "-";

        document.getElementById("profileEmail").textContent =
            donor.email || "-";

        document.getElementById("profilePhone").textContent =
            donor.phone || "-";

        document.getElementById("profileBloodGroup").textContent =
            donor.blood_group || "-";

        document.getElementById("profileCounty").textContent =
            donor.county || "-";

        document.getElementById("profileAddress").textContent =
            donor.address || "-";

        // Dashboard cards
        document.getElementById("bloodGroup").textContent =
            donor.blood_group || "-";

        document.getElementById("eligibility").textContent =
            donor.eligibility_status || "Unknown";

        document.getElementById("lastDonation").textContent =
            donor.last_donation_date
                ? new Date(donor.last_donation_date).toLocaleDateString()
                : "Never";

        // Update username
        document.getElementById("userName").textContent =
            donor.full_name || "Donor";

        // Fill edit form
        document.getElementById("editName").value =
            donor.full_name || "";

        document.getElementById("editPhone").value =
            donor.phone || "";

        document.getElementById("editCounty").value =
            donor.county || "";

        document.getElementById("editAddress").value =
            donor.address || "";

    } catch (error) {

        console.error("Profile error:", error);

        alert("Failed to load donor profile: " + error.message);
    }
}


// =============================
// LOAD DONATION STATISTICS
// =============================

async function loadStatistics() {

    try {

        const result = await apiRequest("/donors/statistics");

        const stats = result.statistics;

        document.getElementById("totalDonations").textContent =
            stats.total_donations || 0;

        document.getElementById("totalUnits").textContent =
            stats.total_units || 0;

        if (stats.last_donation) {

            document.getElementById("lastDonation").textContent =
                new Date(stats.last_donation).toLocaleDateString();

        }

    } catch (error) {

        console.error("Statistics error:", error);

    }
}


// =============================
// LOAD DONATION HISTORY
// =============================

async function loadDonationHistory() {

    const tableBody = document.getElementById("donationHistoryBody");

    try {

        const result = await apiRequest("/donors/donation-history");

        const donations = result.donations;

        tableBody.innerHTML = "";

        if (!donations || donations.length === 0) {

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 5;
            cell.textContent = "You have not made any donations yet.";

            row.appendChild(cell);
            tableBody.appendChild(row);

            return;
        }

        donations.forEach(donation => {

            const row = document.createElement("tr");

            const dateCell = document.createElement("td");
            const bloodCell = document.createElement("td");
            const unitsCell = document.createElement("td");
            const hospitalCell = document.createElement("td");
            const statusCell = document.createElement("td");

            dateCell.textContent =
                donation.donation_date
                    ? new Date(donation.donation_date).toLocaleDateString()
                    : "-";

            bloodCell.textContent =
                donation.blood_group || "-";

            unitsCell.textContent =
                donation.units_donated || 0;

            hospitalCell.textContent =
                donation.hospital_name || "Not specified";

            statusCell.textContent =
                donation.status || "Completed";

            row.appendChild(dateCell);
            row.appendChild(bloodCell);
            row.appendChild(unitsCell);
            row.appendChild(hospitalCell);
            row.appendChild(statusCell);

            tableBody.appendChild(row);

        });

    } catch (error) {

        console.error("Donation history error:", error);

        tableBody.innerHTML = "";

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent = "Failed to load donation history.";

        row.appendChild(cell);
        tableBody.appendChild(row);

    }

}


// =============================
// EDIT PROFILE
// =============================

const editProfileBtn = document.getElementById("editProfileBtn");

const editProfileForm = document.getElementById("editProfileForm");

const profileDisplay = document.getElementById("profileDisplay");

const cancelEditBtn = document.getElementById("cancelEditBtn");

editProfileBtn.addEventListener("click", function () {

    profileDisplay.style.display = "none";

    editProfileForm.style.display = "block";

});


cancelEditBtn.addEventListener("click", function () {

    editProfileForm.style.display = "none";

    profileDisplay.style.display = "block";

    loadProfile();

});


editProfileForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    const updatedProfile = {

        full_name: document.getElementById("editName").value.trim(),

        phone: document.getElementById("editPhone").value.trim(),

        county: document.getElementById("editCounty").value.trim(),

        address: document.getElementById("editAddress").value.trim()

    };

    try {

        const result = await apiRequest("/donors/profile", {

            method: "PUT",

            body: JSON.stringify(updatedProfile)

        });

        document.getElementById("profileMessage").textContent =
            result.message || "Profile updated successfully!";

        document.getElementById("profileMessage").style.color = "green";

        editProfileForm.style.display = "none";

        profileDisplay.style.display = "block";

        await loadProfile();

    } catch (error) {

        document.getElementById("profileMessage").textContent =
            error.message;

        document.getElementById("profileMessage").style.color = "red";

    }

});


// =============================
// LOGOUT
// =============================

document.getElementById("logoutBtn").addEventListener("click", function () {

    localStorage.removeItem("lifeline_token");

    localStorage.removeItem("lifeline_user");

    window.location.href = "login.html";

});


// =============================
// INITIALIZE DASHBOARD
// =============================

async function initializeDashboard() {

    await loadProfile();

    await loadStatistics();

    await loadDonationHistory();

}

initializeDashboard();
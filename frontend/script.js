console.log("LifeLine website loaded successfully!");

async function loadStatistics() {

    try {

        const response = await fetch("/api/admin/dashboard");

        if (!response.ok) {
            throw new Error("Dashboard statistics unavailable");
        }

        const data = await response.json();

        console.log("Dashboard data:", data);

    } catch (error) {

        console.log("Statistics will be connected after authentication.");

    }

}

loadStatistics();

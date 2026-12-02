const express = require("express");
const path = require("path");
const db = require("./db");
const donorRoutes = require("./routes/donorsRoutes");
const authRoutes = require("./routes/authRoutes");
const hospitalRoutes = require("./routes/hospitalRoutes");
const adminRoutes = require("./routes/adminRoutes");
const donationRoutes = require("./routes/donationRoutes");
const donorSearchRoutes = require("./routes/donorSearchRoutes");
const app = express();
app.use(express.static(path.join(__dirname, "../frontend")));
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Donor routes
app.use("/api/donors", donorRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/hospitals", hospitalRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/donations", donationRoutes);
app.use("/api/donor-search", donorSearchRoutes);
// Home route
app.get("/", (req, res) => {
    res.send("Blood Donation Management System API is running!");
});

// Database test
app.get("/db-test", async (req, res) => {
    try {
        const result = await db.query("SELECT NOW()");

        res.json({
            message: "Database connection successful!",
            databaseTime: result.rows[0].now
        });

    } catch (error) {
        res.status(500).json({
            message: "Database connection failed",
            error: error.message
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
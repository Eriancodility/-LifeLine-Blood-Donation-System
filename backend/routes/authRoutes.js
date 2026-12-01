const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../db");
const authenticateToken = require("../middleware/authMiddleware");
const router = express.Router();
const {authorizeRoles} = require("../middleware/roleMiddleware");

// Login API
router.post("/login", async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({
            message: "Email and password are required."
        });
    }

    try {
        // Find user
        const result = await db.query(
            `SELECT user_id, full_name, email, phone,
                    password_hash, role
             FROM users
             WHERE email = $1`,
            [email.toLowerCase().trim()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = result.rows[0];

        // Verify password
        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        // Create authentication token
        const token = jwt.sign(
            {
                user_id: user.user_id,
                role: user.role
            },
            process.env.JWT_SECRET,
            { expiresIn: "2h" }
        );

        // Return successful login
        res.json({
            message: "Login successful!",
            token: token,
            user: {
                user_id: user.user_id,
                full_name: user.full_name,
                email: user.email,
                phone: user.phone,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        res.status(500).json({
            message: "Login failed. Please try again."
        });
    }
});
// Protected user profile
router.get("/me", authenticateToken, async (req, res) => {
    try {
        const result = await db.query(
            `SELECT
                u.user_id,
                u.full_name,
                u.email,
                u.phone,
                u.role,
                d.blood_group,
                d.county,
                d.address,
                d.eligibility_status
             FROM users u
             LEFT JOIN donors d ON u.user_id = d.user_id
             WHERE u.user_id = $1`,
            [req.user.user_id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        res.json({
            message: "Profile retrieved successfully.",
            profile: result.rows[0]
        });

    } catch (error) {
        console.error("Profile error:", error.message);

        res.status(500).json({
            message: "Could not retrieve profile."
        });
    }
});
// Admin-only test route
router.get(
    "/admin-test",
    authenticateToken,
    authorizeRoles("admin"),
    (req, res) => {
        res.json({
            message: "Welcome! Admin access granted.",
            user: req.user
        });
    }
);

module.exports = router;
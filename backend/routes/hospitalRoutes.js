const express = require("express");
const router = express.Router();
const pool = require("../db");
const bcrypt = require("bcryptjs");
const authenticateToken = require("../middleware/authMiddleware");
const {authorizeRoles} = require("../middleware/roleMiddleware");


// Hospital registration
router.post("/register", async (req, res) => {
    const {
        hospital_name,
        email,
        phone,
        password,
        license_number,
        county,
        address,
        contact_person
    } = req.body;

    // Check required fields
    if (
        !hospital_name ||
        !email ||
        !phone ||
        !password ||
        !license_number ||
        !county ||
        !address ||
        !contact_person
    ) {
        return res.status(400).json({
            message: "All fields are required."
        });
    }

    if (password.length < 8) {
        return res.status(400).json({
            message: "Password must be at least 8 characters long."
        });
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Create hospital user account
        const hashedPassword = await bcrypt.hash(password, 10);

        const userResult = await client.query(
            `INSERT INTO users
             (full_name, email, phone, password_hash, role)
             VALUES ($1, $2, $3, $4, 'hospital')
             RETURNING user_id`,
            [
                contact_person,
                email,
                phone,
                hashedPassword
            ]
        );

        const userId = userResult.rows[0].user_id;

        // Create hospital profile
        await client.query(
            `INSERT INTO hospitals
             (user_id, hospital_name, license_number, county,
              address, contact_person, verification_status)
             VALUES ($1, $2, $3, $4, $5, $6, 'pending')`,
            [
                userId,
                hospital_name,
                license_number,
                county,
                address,
                contact_person
            ]
        );

        await client.query("COMMIT");

        res.status(201).json({
            message: "Hospital registered successfully. Awaiting verification.",
            hospital: {
                hospital_name,
                email,
                county,
                verification_status: "pending"
            }
        });

    } catch (error) {
        await client.query("ROLLBACK");

        if (error.code === "23505") {
            return res.status(409).json({
                message: "Email, phone, or license number already exists."
            });
        }

        console.error("Hospital registration error:", error);

        res.status(500).json({
            message: "Hospital registration failed."
        });

    } finally {
        client.release();
    }
});
// Submit a blood request
router.post(
    "/request-blood",
    authenticateToken,
    authorizeRoles("hospital"),
    async (req, res) => {
        try {
            const {
                blood_group,
                units_requested,
                urgency,
                patient_name,
                notes
            } = req.body;

            // Validate blood group
            const validBloodGroups = [
                "A+", "A-", "B+", "B-",
                "AB+", "AB-", "O+", "O-"
            ];

            if (!validBloodGroups.includes(blood_group)) {
                return res.status(400).json({
                    message: "Invalid blood group."
                });
            }

            // Validate units
            if (
                !Number.isInteger(units_requested) ||
                units_requested <= 0
            ) {
                return res.status(400).json({
                    message: "Units requested must be a positive integer."
                });
            }

            // Validate urgency
            const validUrgencies = [
                "normal",
                "urgent",
                "emergency"
            ];

            if (!validUrgencies.includes(urgency)) {
                return res.status(400).json({
                    message: "Urgency must be normal, urgent, or emergency."
                });
            }

            // Check hospital verification
            const hospitalResult = await pool.query(
                `SELECT hospital_id, hospital_name
                 FROM hospitals
                 WHERE user_id = $1
                 AND verification_status = 'verified'`,
                [req.user.user_id]
            );

            if (hospitalResult.rows.length === 0) {
                return res.status(403).json({
                    message: "Your hospital is not verified."
                });
            }

            const hospitalId =
                hospitalResult.rows[0].hospital_id;

            // Save blood request
    const requestResult = await pool.query(
                `INSERT INTO blood_requests
     (hospital_id, blood_group, units_requested,
      urgency, patient_reference, notes)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
                [
                    hospitalId,
                    blood_group,
                    units_requested,
                    urgency,
                    patient_name || null,
                    notes || null
                ]
            );

            res.status(201).json({
                message: "Blood request submitted successfully.",
                request: requestResult.rows[0]
            });

        } catch (error) {
            console.error("Blood request error:", error);

            res.status(500).json({
                message: "Failed to submit blood request."
            });
        }
    }
);
// ==========================================
// GET HOSPITAL PROFILE
// ==========================================

router.get(
    "/profile",
    authenticateToken,
    authorizeRoles("hospital"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    h.hospital_id,
                    h.hospital_name,
                    h.license_number,
                    h.county,
                    h.address,
                    h.contact_person,
                    h.verification_status,
                    u.email,
                    u.phone
                FROM hospitals h
                JOIN users u ON h.user_id = u.user_id
                WHERE h.user_id = $1`,
                [req.user.user_id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Hospital profile not found."
                });
            }

            res.json({
                hospital: result.rows[0]
            });

        } catch (error) {
            console.error("Hospital profile error:", error);

            res.status(500).json({
                message: "Failed to load hospital profile."
            });
        }
    }
);
// ==========================================
// GET HOSPITAL BLOOD REQUESTS
// ==========================================

router.get(
    "/my-requests",
    authenticateToken,
    authorizeRoles("hospital"),
    async (req, res) => {
        try {
            const hospitalResult = await pool.query(
                `SELECT hospital_id
                 FROM hospitals
                 WHERE user_id = $1`,
                [req.user.user_id]
            );

            if (hospitalResult.rows.length === 0) {
                return res.status(404).json({
                    message: "Hospital not found."
                });
            }

            const hospitalId =
                hospitalResult.rows[0].hospital_id;

            const result = await pool.query(
                `SELECT *
                FROM blood_requests
                 WHERE hospital_id = $1
                ORDER BY request_id DESC`,
                [hospitalId]
            );

            res.json({
                requests: result.rows
            });

        } catch (error) {
            console.error("Hospital requests error:", error);

            res.status(500).json({
                message: "Failed to retrieve hospital requests."
            });
        }
    }
);

module.exports = router;
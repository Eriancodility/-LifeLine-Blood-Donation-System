const express = require("express");
const router = express.Router();
const pool = require("../db");

const authenticateToken = require("../middleware/authMiddleware");
const {authorizeRoles} = require("../middleware/roleMiddleware");

// ===========================================
// SEARCH DONORS
// ===========================================

router.get(
    "/search",
    authenticateToken,
    authorizeRoles("admin", "hospital"),
    async (req, res) => {

        try {

            const {
                blood_group,
                county,
                eligibility_status,
                search
            } = req.query;

            let query = `
                SELECT
                    d.donor_id,
                    u.full_name,
                    u.phone,
                    u.email,
                    d.blood_group,
                    d.county,
                    d.address,
                    d.last_donation_date,
                    d.eligibility_status
                FROM donors d
                JOIN users u ON d.user_id = u.user_id
                WHERE 1=1
            `;

            const values = [];
            let index = 1;

            // Blood group filter
            if (blood_group) {
                query += ` AND d.blood_group = $${index}`;
                values.push(blood_group.toUpperCase());
                index++;
            }

            // County filter
            if (county) {
                query += ` AND LOWER(d.county) = LOWER($${index})`;
                values.push(county);
                index++;
            }

            // Eligibility filter
            if (eligibility_status) {
                query += ` AND d.eligibility_status = $${index}`;
                values.push(eligibility_status);
                index++;
            }

            // Search donor name, phone or email
            if (search) {
                query += `
                    AND (
                        u.full_name ILIKE $${index}
                        OR u.phone ILIKE $${index}
                        OR u.email ILIKE $${index}
                    )
                `;

                values.push(`%${search}%`);
                index++;
            }

            query += ` ORDER BY u.full_name ASC`;

            const result = await pool.query(query, values);

            res.json({
                total_donors: result.rows.length,
                donors: result.rows
            });

        } catch (error) {

            console.error("Donor Search Error:", error);

            res.status(500).json({
                message: "Failed to search donors.",
                error: error.message
            });
        }
    }
);


// ===========================================
// VIEW A SINGLE DONOR
// ===========================================

router.get(
    "/:id",
    authenticateToken,
    authorizeRoles("admin", "hospital"),
    async (req, res) => {

        try {

            const result = await pool.query(
                `SELECT
                    d.donor_id,
                    u.full_name,
                    u.phone,
                    u.email,
                    d.blood_group,
                    d.date_of_birth,
                    d.gender,
                    d.county,
                    d.address,
                    d.last_donation_date,
                    d.eligibility_status
                 FROM donors d
                 JOIN users u ON d.user_id = u.user_id
                 WHERE d.donor_id = $1`,
                [req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Donor not found."
                });
            }

            res.json({
                donor: result.rows[0]
            });

        } catch (error) {

            res.status(500).json({
                message: "Failed to retrieve donor.",
                error: error.message
            });
        }
    }
);


// ===========================================
// ADMIN: UPDATE DONOR ELIGIBILITY
// ===========================================

router.patch(
    "/:id/eligibility",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {

        const { eligibility_status } = req.body;

        const validStatuses = [
            "pending",
            "eligible",
            "temporarily_ineligible"
        ];

        if (!validStatuses.includes(eligibility_status)) {
            return res.status(400).json({
                message: "Invalid eligibility status."
            });
        }

        try {

            const result = await pool.query(
                `UPDATE donors
                 SET eligibility_status = $1
                 WHERE donor_id = $2
                 RETURNING *`,
                [eligibility_status, req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    message: "Donor not found."
                });
            }

            res.json({
                message: "Donor eligibility updated successfully.",
                donor: result.rows[0]
            });

        } catch (error) {

            res.status(500).json({
                message: "Failed to update donor eligibility.",
                error: error.message
            });
        }
    }
);

module.exports = router;
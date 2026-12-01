const express = require("express");
const router = express.Router();
const pool = require("../db");

const authenticateToken = require("../middleware/authMiddleware");
const {authorizeRoles} = require("../middleware/roleMiddleware");

// ==========================================
// 1. RECORD A BLOOD DONATION
// ==========================================
router.post(
    "/record",
    authenticateToken,
    authorizeRoles("admin", "hospital"),
    async (req, res) => {

        const {
            donor_id,
            blood_group,
            units_donated,
            donation_date,
            notes
        } = req.body;

        const validBloodGroups = [
            "A+", "A-", "B+", "B-",
            "AB+", "AB-", "O+", "O-"
        ];

        if (!donor_id || !blood_group || !units_donated) {
            return res.status(400).json({
                message: "Donor ID, blood group and units are required."
            });
        }

        if (!validBloodGroups.includes(blood_group)) {
            return res.status(400).json({
                message: "Invalid blood group."
            });
        }

        if (!Number.isInteger(units_donated) || units_donated <= 0) {
            return res.status(400).json({
                message: "Units donated must be a positive integer."
            });
        }

        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            let hospital_id;

            // Identify hospital making the donation record
            if (req.user.role === "hospital") {

                const hospitalResult = await client.query(
                    `SELECT hospital_id
                     FROM hospitals
                     WHERE user_id = $1
                     AND verification_status = 'verified'`,
                    [req.user.user_id]
                );

                if (hospitalResult.rows.length === 0) {
                    await client.query("ROLLBACK");

                    return res.status(403).json({
                        message: "Hospital is not verified."
                    });
                }

                hospital_id = hospitalResult.rows[0].hospital_id;
            }

            // Admin must provide hospital ID
            if (req.user.role === "admin") {
                hospital_id = req.body.hospital_id;

                if (!hospital_id) {
                    await client.query("ROLLBACK");

                    return res.status(400).json({
                        message: "Hospital ID is required for admin."
                    });
                }
            }

            // Verify donor exists
            const donorResult = await client.query(
                `SELECT donor_id, blood_group, eligibility_status
                 FROM donors
                 WHERE donor_id = $1`,
                [donor_id]
            );

            if (donorResult.rows.length === 0) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    message: "Donor not found."
                });
            }

            const donor = donorResult.rows[0];

            if (donor.blood_group !== blood_group) {
                await client.query("ROLLBACK");

                return res.status(400).json({
                    message: "Blood group does not match donor records."
                });
            }

            // Verify hospital exists
            const hospitalCheck = await client.query(
                `SELECT hospital_id
                 FROM hospitals
                 WHERE hospital_id = $1
                 AND verification_status = 'verified'`,
                [hospital_id]
            );

            if (hospitalCheck.rows.length === 0) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    message: "Verified hospital not found."
                });
            }

            // Record donation
            const donationResult = await client.query(
                `INSERT INTO donations
                (donor_id, hospital_id, blood_group,
                 units_donated, donation_date, status, notes)
                 VALUES ($1, $2, $3, $4, COALESCE($5, CURRENT_DATE), 'completed', $6)
                 RETURNING *`,
                [
                    donor_id,
                    hospital_id,
                    blood_group,
                    units_donated,
                    donation_date || null,
                    notes || null
                ]
            );

            // Update donor's last donation date
            await client.query(
                `UPDATE donors
                 SET last_donation_date = COALESCE($1, CURRENT_DATE)
                 WHERE donor_id = $2`,
                [donation_date || null, donor_id]
            );

            // Update inventory automatically
            const inventoryResult = await client.query(
                `INSERT INTO blood_inventory
                (hospital_id, blood_group, units_available)
                VALUES ($1, $2, $3)
                ON CONFLICT (hospital_id, blood_group)
                DO UPDATE SET
                units_available = blood_inventory.units_available + EXCLUDED.units_available,
                last_updated = CURRENT_TIMESTAMP
                RETURNING *`,
                [hospital_id, blood_group, units_donated]
            );

            await client.query("COMMIT");

            res.status(201).json({
                message: "Donation recorded successfully and inventory updated.",
                donation: donationResult.rows[0],
                inventory: inventoryResult.rows[0]
            });

        } catch (error) {

            await client.query("ROLLBACK");

            console.error("Donation Error:", error);

            res.status(500).json({
                message: "Failed to record donation.",
                error: error.message
            });

        } finally {
            client.release();
        }
    }
);


// ==========================================
// 2. VIEW ALL DONATIONS (ADMIN)
// ==========================================
router.get(
    "/all",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {

        try {
            const result = await pool.query(
                `SELECT
                    d.donation_id,
                    d.donor_id,
                    u.full_name AS donor_name,
                    d.blood_group,
                    d.units_donated,
                    d.donation_date,
                    h.hospital_name,
                    d.status,
                    d.notes
                 FROM donations d
                 JOIN donors dr ON d.donor_id = dr.donor_id
                 JOIN users u ON dr.user_id = u.user_id
                 JOIN hospitals h ON d.hospital_id = h.hospital_id
                 ORDER BY d.donation_date DESC`
            );

            res.json({
                total_donations: result.rows.length,
                donations: result.rows
            });

        } catch (error) {
            res.status(500).json({
                message: "Failed to retrieve donations.",
                error: error.message
            });
        }
    }
);


// ==========================================
// 3. VIEW HOSPITAL BLOOD INVENTORY
// ==========================================
router.get(
    "/inventory",
    authenticateToken,
    authorizeRoles("admin", "hospital"),
    async (req, res) => {

        try {
            let result;

            if (req.user.role === "admin") {

                result = await pool.query(
                    `SELECT
                        bi.inventory_id,
                        h.hospital_name,
                        bi.blood_group,
                        bi.units_available,
                        bi.last_updated
                     FROM blood_inventory bi
                     JOIN hospitals h ON bi.hospital_id = h.hospital_id
                     ORDER BY h.hospital_name, bi.blood_group`
                );

            } else {

                result = await pool.query(
                    `SELECT
                        bi.inventory_id,
                        h.hospital_name,
                        bi.blood_group,
                        bi.units_available,
                        bi.last_updated
                     FROM blood_inventory bi
                     JOIN hospitals h ON bi.hospital_id = h.hospital_id
                     WHERE h.user_id = $1
                     ORDER BY bi.blood_group`,
                    [req.user.user_id]
                );
            }

            res.json({
                total_records: result.rows.length,
                inventory: result.rows
            });

        } catch (error) {
            res.status(500).json({
                message: "Failed to retrieve inventory.",
                error: error.message
            });
        }
    }
);


// ==========================================
// 4. SEARCH INVENTORY BY BLOOD GROUP
// ==========================================
router.get(
    "/inventory/:blood_group",
    authenticateToken,
    authorizeRoles("admin", "hospital"),
    async (req, res) => {

        const blood_group = req.params.blood_group.toUpperCase();

        try {
            let result;

            if (req.user.role === "admin") {

                result = await pool.query(
                    `SELECT
                        h.hospital_name,
                        h.county,
                        h.address,
                        bi.blood_group,
                        bi.units_available
                     FROM blood_inventory bi
                     JOIN hospitals h ON bi.hospital_id = h.hospital_id
                     WHERE bi.blood_group = $1
                     ORDER BY bi.units_available DESC`,
                    [blood_group]
                );

            } else {

                result = await pool.query(
                    `SELECT
                        h.hospital_name,
                        h.county,
                        h.address,
                        bi.blood_group,
                        bi.units_available
                     FROM blood_inventory bi
                     JOIN hospitals h ON bi.hospital_id = h.hospital_id
                     WHERE bi.blood_group = $1
                     AND h.user_id = $2`,
                    [blood_group, req.user.user_id]
                );
            }

            res.json({
                blood_group: blood_group,
                results: result.rows
            });

        } catch (error) {
            res.status(500).json({
                message: "Inventory search failed.",
                error: error.message
            });
        }
    }
);
// ==========================================
// 5. ADMIN BLOOD INVENTORY SUMMARY
// ==========================================

router.get(
    "/inventory-summary",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {

        try {

            const result = await pool.query(`
                SELECT
                    blood_group,
                    SUM(units_available) AS total_units,
                    COUNT(inventory_id) AS hospitals_stocking,
                    COUNT(
                        CASE
                            WHEN units_available <= 5 THEN 1
                        END
                    ) AS low_stock_hospitals

                FROM blood_inventory

                GROUP BY blood_group

                ORDER BY
                    CASE blood_group
                        WHEN 'O-' THEN 1
                        WHEN 'O+' THEN 2
                        WHEN 'A-' THEN 3
                        WHEN 'A+' THEN 4
                        WHEN 'B-' THEN 5
                        WHEN 'B+' THEN 6
                        WHEN 'AB-' THEN 7
                        WHEN 'AB+' THEN 8
                    END
            `);

            res.json({
                message: "Blood inventory summary retrieved successfully.",
                summary: result.rows
            });

        } catch (error) {

            console.error("Inventory summary error:", error);

            res.status(500).json({
                message: "Failed to retrieve inventory summary."
            });

        }

    }
);

module.exports = router;
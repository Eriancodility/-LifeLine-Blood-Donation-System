const express = require("express");
const router = express.Router();
const pool = require("../db");
const authenticateToken = require("../middleware/authMiddleware");
const authMiddleware = require("../middleware/authMiddleware");
const {authorizeRoles} = require("../middleware/roleMiddleware");

// ==========================================
// 1. VIEW PENDING HOSPITALS
// ==========================================

router.get(
    "/hospitals/pending",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT h.*, u.email, u.phone
                 FROM hospitals h
                 JOIN users u ON h.user_id = u.user_id
                 WHERE h.verification_status = 'pending'
                 ORDER BY h.created_at ASC`
            );

            res.json({
                count: result.rows.length,
                hospitals: result.rows
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: "Failed to retrieve hospitals." });
        }
    }
);

// ==========================================
// 2. APPROVE HOSPITAL
// ==========================================

router.patch(
    "/hospitals/:id/approve",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `UPDATE hospitals
                 SET verification_status = 'verified'
                 WHERE hospital_id = $1
                 AND verification_status = 'pending'
                 RETURNING *`,
                [req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ message: "Hospital not found or already processed." });
            }

            res.json({
                message: "Hospital approved successfully.",
                hospital: result.rows[0]
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: "Approval failed." });
        }
    }
);

// ==========================================
// 3. REJECT HOSPITAL
// ==========================================

router.patch(
    "/hospitals/:id/reject",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `UPDATE hospitals
                 SET verification_status = 'rejected'
                 WHERE hospital_id = $1
                 AND verification_status = 'pending'
                 RETURNING *`,
                [req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ message: "Hospital not found or already processed." });
            }

            res.json({
                message: "Hospital rejected successfully.",
                hospital: result.rows[0]
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: "Rejection failed." });
        }
    }
);

// ==========================================
// 4. VIEW ALL BLOOD REQUESTS
// ==========================================

router.get(
    "/blood-requests",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT br.*, h.hospital_name, h.county
                 FROM blood_requests br
                 JOIN hospitals h ON br.hospital_id = h.hospital_id
                 ORDER BY
                    CASE
                        WHEN br.urgency = 'emergency' THEN 1
                        WHEN br.urgency = 'urgent' THEN 2
                        ELSE 3
                    END,
                    br.requested_at DESC`
            );

            res.json({
                count: result.rows.length,
                requests: result.rows
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: "Failed to retrieve blood requests." });
        }
    }
);

// ==========================================
// 5. VIEW EMERGENCY REQUESTS
// ==========================================

router.get(
    "/blood-requests/emergency",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT br.*, h.hospital_name, h.county, h.contact_person
                 FROM blood_requests br
                 JOIN hospitals h ON br.hospital_id = h.hospital_id
                 WHERE br.urgency = 'emergency'
                 AND br.status = 'pending'
                 ORDER BY br.requested_at ASC`
            );

            res.json({
                count: result.rows.length,
                emergencies: result.rows
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: "Failed to retrieve emergencies." });
        }
    }
);

// ==========================================
// 6. UPDATE BLOOD REQUEST STATUS
// ==========================================

router.patch(
    "/blood-requests/:id/status",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const { status } = req.body;

            const allowedStatuses = [
                "approved",
                "rejected",
                "fulfilled",
                "cancelled"
            ];

            if (!allowedStatuses.includes(status)) {
                return res.status(400).json({
                    message: "Invalid request status."
                });
            }

            const result = await pool.query(
                `UPDATE blood_requests
                 SET status = $1
                 WHERE request_id = $2
                 RETURNING *`,
                [status, req.params.id]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({ message: "Blood request not found." });
            }

            res.json({
                message: "Blood request status updated.",
                request: result.rows[0]
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ message: "Failed to update request." });
        }
    }
);
// ==========================================
// FULFILL BLOOD REQUEST USING INVENTORY
// ==========================================

router.patch(
    "/blood-requests/:id/fulfill",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {

        const requestId = req.params.id;

        const client = await pool.connect();

        try {
            await client.query("BEGIN");

            // 1. Find and lock the blood request
            const requestResult = await client.query(
                `SELECT *
                 FROM blood_requests
                 WHERE request_id = $1
                 FOR UPDATE`,
                [requestId]
            );

            if (requestResult.rows.length === 0) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    message: "Blood request not found."
                });
            }

            const request = requestResult.rows[0];

            if (request.status === "fulfilled") {
                await client.query("ROLLBACK");

                return res.status(400).json({
                    message: "This request has already been fulfilled."
                });
            }

            if (request.status !== "approved") {
                await client.query("ROLLBACK");

                return res.status(400).json({
                    message: "Only approved requests can be fulfilled."
                });
            }

            // 2. Lock the hospital's blood inventory record
            const inventoryResult = await client.query(
                `SELECT *
                 FROM blood_inventory
                 WHERE hospital_id = $1
                 AND blood_group = $2
                 FOR UPDATE`,
                [
                    request.hospital_id,
                    request.blood_group
                ]
            );

            if (inventoryResult.rows.length === 0) {
                await client.query("ROLLBACK");

                return res.status(400).json({
                    message: "No inventory exists for this blood group at this hospital."
                });
            }

            const inventory = inventoryResult.rows[0];

            // 3. Check available units
            if (inventory.units_available < request.units_requested) {
                await client.query("ROLLBACK");

                return res.status(400).json({
                    message: "Insufficient blood stock.",
                    requested: request.units_requested,
                    available: inventory.units_available
                });
            }

            // 4. Deduct inventory
            await client.query(
                `UPDATE blood_inventory
                 SET units_available = units_available - $1,
                     last_updated = CURRENT_TIMESTAMP
                 WHERE inventory_id = $2`,
                [
                    request.units_requested,
                    inventory.inventory_id
                ]
            );

            // 5. Update request status
            const updatedRequest = await client.query(
                `UPDATE blood_requests
                 SET status = 'fulfilled'
                 WHERE request_id = $1
                 RETURNING *`,
                [requestId]
            );

            // 6. Commit transaction
            await client.query("COMMIT");

            res.json({
                message: "Blood request fulfilled successfully.",
                units_deducted: request.units_requested,
                blood_group: request.blood_group,
                request: updatedRequest.rows[0]
            });

        } catch (error) {

            await client.query("ROLLBACK");

            console.error("Fulfillment Error:", error);

            res.status(500).json({
                message: "Failed to fulfill blood request.",
                error: error.message
            });

        } finally {
            client.release();
        }
    }
);
// ==========================================
// ADMIN DASHBOARD STATISTICS
// ==========================================

router.get(
    "/dashboard",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {

        try {

            // Total donors
            const donors = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM donors`
            );

            // Eligible donors
            const eligibleDonors = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM donors
                 WHERE eligibility_status = 'eligible'`
            );

            // Hospitals
            const hospitals = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM hospitals`
            );

            // Verified hospitals
            const verifiedHospitals = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM hospitals
                 WHERE verification_status = 'verified'`
            );

            // Pending hospitals
            const pendingHospitals = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM hospitals
                 WHERE verification_status = 'pending'`
            );

            // Blood requests
            const requests = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM blood_requests`
            );

            // Emergency requests pending
            const emergencies = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM blood_requests
                 WHERE urgency = 'emergency'
                 AND status = 'pending'`
            );

            // Donations
            const donations = await pool.query(
                `SELECT COUNT(*) AS total
                 FROM donations`
            );

            // Total units donated
            const donatedUnits = await pool.query(
                `SELECT COALESCE(SUM(units_donated), 0) AS total
                 FROM donations`
            );

            // Blood inventory grouped by blood group
            const inventory = await pool.query(
                `SELECT
                    blood_group,
                    SUM(units_available) AS total_units
                 FROM blood_inventory
                 GROUP BY blood_group
                 ORDER BY blood_group`
            );

            // Recent blood requests
            const recentRequests = await pool.query(
                `SELECT
                    br.request_id,
                    br.blood_group,
                    br.units_requested,
                    br.urgency,
                    br.status,
                    br.requested_at,
                    h.hospital_name
                 FROM blood_requests br
                 JOIN hospitals h
                 ON br.hospital_id = h.hospital_id
                 ORDER BY br.requested_at DESC
                 LIMIT 5`
            );

            // Recent donations
            const recentDonations = await pool.query(
                `SELECT
                    d.donation_id,
                    d.blood_group,
                    d.units_donated,
                    d.donation_date,
                    u.full_name AS donor_name,
                    h.hospital_name
                 FROM donations d
                 JOIN donors dr ON d.donor_id = dr.donor_id
                 JOIN users u ON dr.user_id = u.user_id
                 JOIN hospitals h ON d.hospital_id = h.hospital_id
                 ORDER BY d.donation_date DESC
                 LIMIT 5`
            );

            res.json({
                message: "Dashboard data retrieved successfully",

                statistics: {
                    total_donors: Number(donors.rows[0].total),

                    eligible_donors: Number(
                        eligibleDonors.rows[0].total
                    ),

                    total_hospitals: Number(
                        hospitals.rows[0].total
                    ),

                    verified_hospitals: Number(
                        verifiedHospitals.rows[0].total
                    ),

                    pending_hospitals: Number(
                        pendingHospitals.rows[0].total
                    ),

                    total_blood_requests: Number(
                        requests.rows[0].total
                    ),

                    pending_emergency_requests: Number(
                        emergencies.rows[0].total
                    ),

                    total_donations: Number(
                        donations.rows[0].total
                    ),

                    total_units_donated: Number(
                        donatedUnits.rows[0].total
                    )
                },

                inventory: inventory.rows,

                recent_requests: recentRequests.rows,

                recent_donations: recentDonations.rows
            });

        } catch (error) {

            console.error("Dashboard Error:", error);

            res.status(500).json({
                message: "Failed to load dashboard statistics.",
                error: error.message
            });
        }
    }
);
// ==================================================
// GET ALL REGISTERED DONORS
// GET /api/admin/donors
// ==================================================

router.get(
    "/donors",
    authMiddleware,
    authorizeRoles("admin"),
    async (req, res) => {

        try {

            const result = await pool.query(
                `SELECT
                    users.user_id,
                    users.full_name,
                    users.email,
                    users.phone,
                    users.created_at,

                    donors.donor_id,
                    donors.blood_group,
                    donors.date_of_birth,
                    donors.gender,
                    donors.county,
                    donors.address,
                    donors.last_donation_date,
                    donors.eligibility_status,
                    donors.eligibility_reason,
                    donors.next_eligible_date

                FROM users

                INNER JOIN donors
                ON users.user_id = donors.user_id

                ORDER BY donors.donor_id DESC`
            );

            res.status(200).json({
                message: "Donors retrieved successfully.",
                total_donors: result.rows.length,
                donors: result.rows
            });

        } catch (error) {

            console.error("Admin donor retrieval error:", error);

            res.status(500).json({
                message: "Failed to retrieve donors."
            });

        }

    }
);
// ==================================================
// UPDATE DONOR ELIGIBILITY
// PATCH /api/admin/donors/:id/eligibility
// ==================================================

router.patch(
    "/donors/:id/eligibility",
    authMiddleware,
    authorizeRoles("admin"),
    async (req, res) => {

        const { eligibility_status, eligibility_reason, next_eligible_date } = req.body;

        const validStatuses = ["eligible", "pending", "ineligible"];

        if (!validStatuses.includes(eligibility_status)) {
            return res.status(400).json({
                message: "Invalid eligibility status."
            });
        }

        try {

            const result = await pool.query(
                `UPDATE donors
                 SET eligibility_status = $1,
                     eligibility_reason = $2,
                     next_eligible_date = $3
                 WHERE donor_id = $4
                 RETURNING donor_id, eligibility_status,
                           eligibility_reason, next_eligible_date`,
                [
                    eligibility_status,
                    eligibility_reason || null,
                    next_eligible_date || null,
                    req.params.id
                ]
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

            console.error("Eligibility update error:", error);

            res.status(500).json({
                message: "Failed to update donor eligibility."
            });

        }
    }
);

module.exports = router;
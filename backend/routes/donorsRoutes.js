const express = require("express");
const router = express.Router();

const pool = require("../db");

const bcrypt = require("bcrypt");

const authMiddleware = require("../middleware/authMiddleware");

const { authorizeRoles } = require("../middleware/roleMiddleware");


// ==================================================
// DONOR REGISTRATION
// POST /api/donors/register
// ==================================================

router.post("/register", async (req, res) => {

    const {
        full_name,
        email,
        phone,
        password,
        blood_group,
        date_of_birth,
        gender,
        county,
        address
    } = req.body;


    // VALIDATION

    if (
        !full_name ||
        !email ||
        !phone ||
        !password ||
        !blood_group ||
        !date_of_birth ||
        !gender ||
        !county ||
        !address
    ) {

        return res.status(400).json({
            message: "Please fill in all required fields."
        });

    }


    const validBloodGroups = [
        "A+", "A-",
        "B+", "B-",
        "AB+", "AB-",
        "O+", "O-"
    ];


    if (!validBloodGroups.includes(blood_group)) {

        return res.status(400).json({
            message: "Invalid blood group."
        });

    }


    if (password.length < 8) {

        return res.status(400).json({
            message: "Password must be at least 8 characters."
        });

    }


    let client;


    try {

        client = await pool.connect();


        // BEGIN TRANSACTION

        await client.query("BEGIN");


        // CHECK IF EMAIL ALREADY EXISTS

        const existingEmail = await client.query(

            "SELECT user_id FROM users WHERE email = $1",

            [email]

        );


        if (existingEmail.rows.length > 0) {

            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "Email address is already registered."
            });

        }


        // CHECK IF PHONE ALREADY EXISTS

        const existingPhone = await client.query(

            "SELECT user_id FROM users WHERE phone = $1",

            [phone]

        );


        if (existingPhone.rows.length > 0) {

            await client.query("ROLLBACK");

            return res.status(400).json({
                message: "Phone number is already registered."
            });

        }


        // HASH PASSWORD

        const passwordHash = await bcrypt.hash(password, 10);


        // CREATE USER

        const userResult = await client.query(

            `INSERT INTO users
            (
                full_name,
                email,
                phone,
                password_hash,
                role
            )

            VALUES ($1, $2, $3, $4, $5)

            RETURNING user_id, full_name, email, phone, role`,

            [
                full_name,
                email,
                phone,
                passwordHash,
                "donor"
            ]

        );


        const user = userResult.rows[0];


        // CREATE DONOR PROFILE

        await client.query(

            `INSERT INTO donors
            (
                user_id,
                blood_group,
                date_of_birth,
                gender,
                county,
                address,
                eligibility_status
            )

            VALUES ($1, $2, $3, $4, $5, $6, $7)`,

            [
                user.user_id,
                blood_group,
                date_of_birth,
                gender,
                county,
                address,
                "pending"
            ]

        );


        // COMMIT TRANSACTION

        await client.query("COMMIT");


        // SUCCESS RESPONSE

        res.status(201).json({

            message: "Donor registered successfully!",

            user: user

        });


    } catch (error) {


        if (client) {

            await client.query("ROLLBACK");

        }


        console.error("Donor registration error:", error);


        res.status(500).json({

            message: "Registration failed. Please try again."

        });


    } finally {


        if (client) {

            client.release();

        }

    }

});



// ==================================================
// GET LOGGED-IN DONOR PROFILE
// GET /api/donors/profile
// ==================================================

router.get(
    "/profile",
    authMiddleware,
    authorizeRoles("donor"),
    async (req, res) => {


        try {


            // GET USER ID FROM JWT

            const userId = req.user.id || req.user.user_id;


            // FETCH DONOR PROFILE

            const result = await pool.query(

                `SELECT

                    users.user_id,
                    users.full_name,
                    users.email,
                    users.phone,
                    users.role,
                    users.created_at,

                    donors.donor_id,
                    donors.blood_group,
                    donors.date_of_birth,
                    donors.gender,
                    donors.county,
                    donors.address,
                    donors.last_donation_date,
                    donors.eligibility_status

                FROM users

                INNER JOIN donors

                ON users.user_id = donors.user_id

                WHERE users.user_id = $1`,

                [userId]

            );


            // CHECK PROFILE EXISTS

            if (result.rows.length === 0) {

                return res.status(404).json({

                    message: "Donor profile not found."

                });

            }


            // RETURN PROFILE

            res.status(200).json({

                message: "Donor profile retrieved successfully.",

                donor: result.rows[0]

            });


        } catch (error) {


            console.error("Donor profile error:", error);


            res.status(500).json({

                message: "Failed to retrieve donor profile."

            });

        }

    }
);
// ==================================================
// UPDATE DONOR PROFILE
// PUT /api/donors/profile
// ==================================================

router.put(
    "/profile",
    authMiddleware,
    authorizeRoles("donor"),
    async (req, res) => {

        const {
            full_name,
            phone,
            county,
            address
        } = req.body;

        try {

            const userId = req.user.id || req.user.user_id;

            await pool.query(
                `UPDATE users
                 SET full_name = $1,
                     phone = $2
                 WHERE user_id = $3`,
                [full_name, phone, userId]
            );

            await pool.query(
                `UPDATE donors
                 SET county = $1,
                     address = $2
                 WHERE user_id = $3`,
                [county, address, userId]
            );

            res.json({
                message: "Profile updated successfully!"
            });

        } catch (error) {

            console.error("Profile update error:", error);

            res.status(500).json({
                message: "Failed to update profile."
            });

        }
    }
);
// ==================================================
// DONOR DASHBOARD STATISTICS
// GET /api/donors/statistics
// ==================================================

router.get(
    "/statistics",
    authMiddleware,
    authorizeRoles("donor"),
    async (req, res) => {

        try {

            const userId = req.user.id || req.user.user_id;

            const result = await pool.query(
                `SELECT
                    COUNT(donations.donation_id) AS total_donations,
                    COALESCE(SUM(donations.units_donated), 0) AS total_units,
                    MAX(donations.donation_date) AS last_donation

                 FROM donors

                 LEFT JOIN donations
                 ON donors.donor_id = donations.donor_id

                 WHERE donors.user_id = $1`,
                [userId]
            );

            res.json({
                statistics: result.rows[0]
            });

        } catch (error) {

            console.error("Donor statistics error:", error);

            res.status(500).json({
                message: "Failed to retrieve donor statistics."
            });

        }
    }
);

// ==================================================
// EXPORT ROUTER
// ==================================================
// GET DONOR DONATION HISTORY
router.get(
    "/donation-history",
    authMiddleware,
    authorizeRoles("donor"),
    async (req, res) => {

        try {

            const userId = req.user.id || req.user.user_id;

            const result = await pool.query(
                `SELECT
                    d.donation_id,
                    d.donation_date,
                    d.blood_group,
                    d.units_donated,
                    d.status,
                    d.notes,
                    h.hospital_name
                 FROM donations d
                 JOIN donors dn ON d.donor_id = dn.donor_id
                 LEFT JOIN hospitals h ON d.hospital_id = h.hospital_id
                 WHERE dn.user_id = $1
                 ORDER BY d.donation_date DESC`,
                [userId]
            );

            res.json({
                donations: result.rows
            });

        } catch (error) {

            console.error("Donation history error:", error.message);

            res.status(500).json({
                message: "Failed to retrieve donation history",
                error: error.message
            });

        }

    }
);

module.exports = router;
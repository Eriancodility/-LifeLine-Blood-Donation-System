require("dotenv").config();

const pool = require("./db");
const bcrypt = require("bcryptjs");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function ask(question) {
    return new Promise(resolve => {
        rl.question(question, resolve);
    });
}

async function createAdmin() {
    try {
        console.log("\n===== CREATE ADMIN ACCOUNT =====\n");

        const fullName = await ask("Admin full name: ");
        const email = await ask("Admin email: ");
        const phone = await ask("Admin phone: ");
        const password = await ask("Admin password: ");

        if (password.length < 8) {
            console.log("Password must be at least 8 characters.");
            return;
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO users
             (full_name, email, phone, password_hash, role)
             VALUES ($1, $2, $3, $4, 'admin')
             RETURNING user_id, full_name, email, role`,
            [fullName, email, phone, hashedPassword]
        );

        console.log("\nAdmin account created successfully!");
        console.log(result.rows[0]);

    } catch (error) {
        if (error.code === "23505") {
            console.log("\nEmail or phone number already exists.");
        } else {
            console.error("\nError creating admin:", error.message);
        }
    } finally {
        rl.close();
        await pool.end();
    }
}

createAdmin();
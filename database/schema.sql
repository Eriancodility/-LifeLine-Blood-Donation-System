-- ==========================================
-- BLOOD DONATION MANAGEMENT SYSTEM
-- DATABASE SCHEMA
-- ==========================================

-- 1. USERS TABLE
CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'donor',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CHECK (role IN ('admin', 'donor', 'hospital'))
);


-- 2. DONORS TABLE
CREATE TABLE donors (
    donor_id SERIAL PRIMARY KEY,
    user_id INT UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    blood_group VARCHAR(5) NOT NULL,
    date_of_birth DATE NOT NULL,
    gender VARCHAR(20),
    county VARCHAR(100),
    address TEXT,
    last_donation_date DATE,
    eligibility_status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    CHECK (eligibility_status IN ('pending', 'eligible', 'temporarily_ineligible'))
);


-- 3. HOSPITALS TABLE
CREATE TABLE hospitals (
    hospital_id SERIAL PRIMARY KEY,
    user_id INT UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
    hospital_name VARCHAR(200) NOT NULL,
    license_number VARCHAR(100) UNIQUE,
    county VARCHAR(100),
    address TEXT,
    contact_person VARCHAR(150),
    verification_status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CHECK (verification_status IN ('pending', 'verified', 'rejected'))
);


-- 4. BLOOD REQUESTS TABLE
CREATE TABLE blood_requests (
    request_id SERIAL PRIMARY KEY,
    hospital_id INT REFERENCES hospitals(hospital_id),
    blood_group VARCHAR(5) NOT NULL,
    units_requested INT NOT NULL,
    urgency VARCHAR(20) DEFAULT 'normal',
    status VARCHAR(20) DEFAULT 'pending',
    patient_reference VARCHAR(100),
    notes TEXT,
    requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    CHECK (units_requested > 0),
    CHECK (urgency IN ('normal', 'urgent', 'emergency')),
    CHECK (status IN ('pending', 'approved', 'fulfilled', 'rejected', 'cancelled'))
);


-- 5. DONATIONS TABLE
CREATE TABLE donations (
    donation_id SERIAL PRIMARY KEY,
    donor_id INT REFERENCES donors(donor_id),
    hospital_id INT REFERENCES hospitals(hospital_id),
    blood_group VARCHAR(5) NOT NULL,
    units_donated INT DEFAULT 1,
    donation_date DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'completed',
    notes TEXT,

    CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    CHECK (units_donated > 0),
    CHECK (status IN ('scheduled', 'completed', 'cancelled'))
);


-- 6. BLOOD INVENTORY TABLE
CREATE TABLE blood_inventory (
    inventory_id SERIAL PRIMARY KEY,
    hospital_id INT REFERENCES hospitals(hospital_id),
    blood_group VARCHAR(5) NOT NULL,
    units_available INT DEFAULT 0,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CHECK (blood_group IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
    CHECK (units_available >= 0)
);
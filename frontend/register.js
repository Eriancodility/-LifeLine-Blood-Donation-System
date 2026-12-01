const registerForm = document.getElementById("registerForm");

const donorFields = document.getElementById("donorFields");
const hospitalFields = document.getElementById("hospitalFields");

const roleButtons = document.querySelectorAll(".role-btn");

const message = document.getElementById("message");

let selectedRole = "donor";


/* SELECT ACCOUNT TYPE */

roleButtons.forEach(button => {

    button.addEventListener("click", function () {

        selectedRole = this.dataset.role;

        roleButtons.forEach(btn => {
            btn.classList.remove("active");
        });

        this.classList.add("active");


        if (selectedRole === "donor") {

            donorFields.style.display = "block";
            hospitalFields.style.display = "none";

            document.getElementById("blood_group").required = true;
            document.getElementById("date_of_birth").required = true;
            document.getElementById("gender").required = true;

            document.getElementById("hospital_name").required = false;
            document.getElementById("license_number").required = false;
            document.getElementById("contact_person").required = false;

        } else {

            donorFields.style.display = "none";
            hospitalFields.style.display = "block";

            document.getElementById("blood_group").required = false;
            document.getElementById("date_of_birth").required = false;
            document.getElementById("gender").required = false;

            document.getElementById("hospital_name").required = true;
            document.getElementById("license_number").required = true;
            document.getElementById("contact_person").required = true;

        }

    });

});


/* REGISTER ACCOUNT */

registerForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    message.textContent = "";
    message.className = "";

    const button = document.getElementById("registerButton");

    button.disabled = true;
    button.textContent = "Creating Account...";


    const commonData = {

        full_name: document.getElementById("full_name").value.trim(),

        email: document.getElementById("email").value.trim(),

        phone: document.getElementById("phone").value.trim(),

        password: document.getElementById("password").value,

        county: document.getElementById("county").value.trim(),

        address: document.getElementById("address").value.trim()

    };


    let endpoint;
    let registrationData;


    if (selectedRole === "donor") {

        endpoint = "/api/donors/register";

        registrationData = {

            ...commonData,

            blood_group: document.getElementById("blood_group").value,

            date_of_birth: document.getElementById("date_of_birth").value,

            gender: document.getElementById("gender").value

        };

    } else {

        endpoint = "/api/hospitals/register";

        registrationData = {

            ...commonData,

            hospital_name: document.getElementById("hospital_name").value.trim(),

            license_number: document.getElementById("license_number").value.trim(),

            contact_person: document.getElementById("contact_person").value.trim()

        };

    }


    try {

        const response = await fetch(endpoint, {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(registrationData)

        });


        const result = await response.json();


        if (!response.ok) {

            throw new Error(result.message || result.error || "Registration failed.");

        }


        message.textContent = result.message || "Registration successful!";

        message.className = "success";


        registerForm.reset();


        setTimeout(() => {

            window.location.href = "login.html";

        }, 2000);


    } catch (error) {

        message.textContent = error.message;

        message.className = "error";

    } finally {

        button.disabled = false;

        button.textContent = "Create Account";

    }

});
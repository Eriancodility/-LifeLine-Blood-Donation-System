const loginForm = document.getElementById("loginForm");

const message = document.getElementById("message");


loginForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    message.textContent = "";
    message.className = "";

    const button = document.getElementById("loginButton");

    button.disabled = true;
    button.textContent = "Logging in...";


    const loginData = {

        email: document.getElementById("email").value.trim(),

        password: document.getElementById("password").value

    };


    try {

        const response = await fetch("/api/auth/login", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(loginData)

        });


        const result = await response.json();


        if (!response.ok) {

            throw new Error(result.message || result.error || "Login failed.");

        }


        /* SAVE AUTHENTICATION */

        localStorage.setItem("lifeline_token", result.token);

        localStorage.setItem("lifeline_user", JSON.stringify(result.user));


        message.textContent = "Login successful!";

        message.className = "success";


        /* REDIRECT BASED ON ROLE */

        setTimeout(() => {

            if (result.user.role === "admin") {

                window.location.href = "admin-dashboard.html";

            } else if (result.user.role === "donor") {

                window.location.href = "donor-dashboard.html";

            } else if (result.user.role === "hospital") {

                window.location.href = "hospital-dashboard.html";

            } else {

                window.location.href = "index.html";

            }

        }, 1000);


    } catch (error) {

        message.textContent = error.message;

        message.className = "error";

    } finally {

        button.disabled = false;

        button.textContent = "Login";

    }

});
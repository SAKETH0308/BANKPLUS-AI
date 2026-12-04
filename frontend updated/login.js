
const loginForm = document.getElementById("loginForm");

const loginButton = document.getElementById("loginButton");

const loginMessage = document.getElementById("loginMessage");


loginForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const email = document.getElementById("email").value.trim();

    const password = document.getElementById("password").value;

    loginButton.disabled = true;
    loginButton.textContent = "Signing In...";

    loginMessage.textContent = "";

    try {

        const response = await fetch(
            "https://bankplus-ai.onrender.com/login",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    email: email,
                    password: password
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Login failed");
        }

        // Store login information for this browser session
        sessionStorage.setItem(
            "access_token",
            data.access_token
        );

        sessionStorage.setItem(
            "manager_id",
            data.manager_id
        );

        sessionStorage.setItem(
            "manager_name",
            data.manager_name
        );

        sessionStorage.setItem(
            "manager_email",
            data.email
        );

        loginMessage.style.color = "green";

        loginMessage.textContent = "Login successful! Redirecting...";

        // Open dashboard
        setTimeout(function() {

            window.location.href = "index.html";

        }, 1000);

    }

    catch (error) {

        loginMessage.style.color = "red";

        loginMessage.textContent = error.message;

    }

    finally {

        loginButton.disabled = false;

        loginButton.textContent = "Sign In";

    }

});

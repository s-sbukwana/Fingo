let currentMode = "login";

window.addEventListener("DOMContentLoaded", async () => {
  const tabLogin = document.getElementById("tab-login");
  const tabSignup = document.getElementById("tab-signup");
  const signupFields = document.getElementById("signup-fields");
  const submitBtn = document.getElementById("submit-btn");
  const messageBox = document.getElementById("message-box");
  const authForm = document.getElementById("auth-form");

  // 1. Check active PHP session on load
  try {
    const res = await fetch("auth.php", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "check_session" })
    });
    const sessionData = await res.json();
    if (sessionData.loggedIn) {
      window.location.href = "passenger.html";
      return;
    }
  } catch (err) {
    console.warn("Session check skipped:", err);
  }

  // 2. Tab switching
  tabLogin?.addEventListener("click", () => switchMode("login"));
  tabSignup?.addEventListener("click", () => switchMode("signup"));

  function switchMode(mode) {
    currentMode = mode;
    hideMessage();
    if (mode === "signup") {
      signupFields?.classList.remove("hidden");
      if (submitBtn) submitBtn.textContent = "Create Account";
      tabSignup?.classList.add("active");
      tabLogin?.classList.remove("active");
    } else {
      signupFields?.classList.add("hidden");
      if (submitBtn) submitBtn.textContent = "Log In";
      tabLogin?.classList.add("active");
      tabSignup?.classList.remove("active");
    }
  }

  function showMessage(text, isError = false) {
    if (!messageBox) return;
    messageBox.textContent = text;
    messageBox.className = isError ? "message error" : "message success";
    messageBox.style.display = "block";
  }

  function hideMessage() {
    if (!messageBox) return;
    messageBox.style.display = "none";
  }

  // 3. Submit form to auth.php
  authForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideMessage();

    const payload = {
      action: currentMode,
      email: document.getElementById("email")?.value.trim(),
      password: document.getElementById("password")?.value
    };

    if (currentMode === "signup") {
      payload.full_name = document.getElementById("full-name")?.value.trim();
      payload.phone = document.getElementById("phone")?.value.trim();

      if (!payload.full_name || !payload.phone) {
        showMessage("Please enter your full name and phone number.", true);
        return;
      }
    }

    try {
      const response = await fetch("auth.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();

      if (result.success) {
        if (currentMode === "signup") {
          showMessage(result.message, false);
          setTimeout(() => { window.location.href = "passenger.html"; }, 1200);
        } else {
          window.location.href = "passenger.html";
        }
      } else {
        showMessage(result.message, true);
      }
    } catch (error) {
      showMessage("Could not reach auth.php. Make sure your PHP server is running.", true);
    }
  });
});
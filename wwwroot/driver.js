let pollInterval = null;

window.addEventListener("DOMContentLoaded", async () => {
  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");

  const loginForm = document.getElementById("driver-login-form");
  const loginBtn = document.getElementById("login-btn");
  const loginMessage = document.getElementById("login-message");

  const driverWelcome = document.getElementById("driver-welcome");
  const logoutBtn = document.getElementById("logout-btn");
  const dashMessage = document.getElementById("dash-message");

  const rankSelect = document.getElementById("driver-rank");
  const statusSelect = document.getElementById("driver-status");
  const saveStatusBtn = document.getElementById("save-status-btn");
  const assignedRidesList = document.getElementById("assigned-rides-list");

  function showMessage(el, text, isError = false) {
    if (!el) return;
    el.textContent = text;
    el.className = isError ? "message error" : "message success";
    el.style.display = "block";
  }

  function hideMessage(el) {
    if (!el) return;
    el.style.display = "none";
  }

  async function apiCall(payload) {
    const response = await fetch("driver.php", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return await response.json();
  }

  function showDashboard(data) {
    loginView?.classList.add("hidden");
    dashboardView?.classList.remove("hidden");

    if (driverWelcome && data.driver) {
      const vehicle = data.driver.vehicle_reg ? ` (${data.driver.vehicle_reg})` : "";
      driverWelcome.textContent = `Welcome, ${data.driver.full_name}${vehicle}`;
      if (rankSelect) rankSelect.value = data.driver.current_rank || "";
      if (statusSelect) statusSelect.value = data.driver.availability || "Available";
    }

    renderRides(data.rides || []);
    startPolling();
  }

  function showLogin() {
    stopPolling();
    dashboardView?.classList.add("hidden");
    loginView?.classList.remove("hidden");
  }

  function renderRides(rides) {
    if (!assignedRidesList) return;

    if (!rides.length) {
      assignedRidesList.innerHTML = `<p style="font-size: 14px; color: #718096;">No active trips assigned yet.</p>`;
      return;
    }

    assignedRidesList.innerHTML = rides.map((ride) => `
      <div class="ride-card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
          <strong>#${ride.id} - ${escapeHtml(ride.destination)}</strong>
          <span class="badge">${escapeHtml(ride.status)}</span>
        </div>
        <p><strong>Passenger:</strong> ${escapeHtml(ride.passenger_name)} (${escapeHtml(ride.passenger_phone)})</p>
        <p><strong>Rank:</strong> ${escapeHtml(ride.rank_name)} | <strong>Seats:</strong> ${ride.seats}</p>
        ${ride.notes ? `<p><strong>Note:</strong> ${escapeHtml(ride.notes)}</p>` : ""}
        <div style="display: flex; gap: 8px; margin-top: 10px;">
          ${ride.status !== "En Route" ? `
            <button type="button" onclick="updateRideStatus(${ride.id}, 'En Route')" style="background-color: #2b6cb0; padding: 8px; font-size: 14px;">
              Start Trip
            </button>
          ` : ""}
          <button type="button" onclick="updateRideStatus(${ride.id}, 'Completed')" style="background-color: #2f855a; padding: 8px; font-size: 14px;">
            Complete Trip
          </button>
        </div>
      </div>
    `).join("");
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  window.updateRideStatus = async (rideId, newStatus) => {
    hideMessage(dashMessage);
    try {
      const res = await apiCall({
        action: "update_ride_status",
        ride_id: rideId,
        status: newStatus
      });
      if (res.success) {
        showMessage(dashMessage, `Trip #${rideId} marked as ${newStatus}.`, false);
        refreshDashboard();
      } else {
        showMessage(dashMessage, res.message || "Could not update trip.", true);
      }
    } catch (err) {
      showMessage(dashMessage, "Error communicating with driver.php.", true);
    }
  };

  async function refreshDashboard() {
    try {
      const data = await apiCall({ action: "init" });
      if (data.loggedIn) {
        renderRides(data.rides || []);
      } else {
        showLogin();
      }
    } catch (err) {
      console.warn("Poll failed:", err);
    }
  }

  function startPolling() {
    if (pollInterval) return;
    pollInterval = setInterval(refreshDashboard, 5000);
  }

  function stopPolling() {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
  }

  // 1. Check active driver session on page load
  try {
    const initData = await apiCall({ action: "init" });
    if (initData.loggedIn) {
      showDashboard(initData);
    }
  } catch (err) {
    console.warn("Initial session check failed:", err);
  }

  // 2. Driver Login Submit
  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideMessage(loginMessage);

    const email = document.getElementById("email")?.value.trim();
    const password = document.getElementById("password")?.value;

    if (loginBtn) {
      loginBtn.disabled = true;
      loginBtn.textContent = "Logging in...";
    }

    try {
      const res = await apiCall({ action: "login", email, password });
      if (res.success) {
        const initData = await apiCall({ action: "init" });
        showDashboard(initData);
      } else {
        showMessage(loginMessage, res.message || "Login failed.", true);
      }
    } catch (err) {
      showMessage(loginMessage, "Could not reach driver.php.", true);
    } finally {
      if (loginBtn) {
        loginBtn.disabled = false;
        loginBtn.textContent = "Log In as Driver";
      }
    }
  });

  // 3. Update Driver Rank & Availability
  saveStatusBtn?.addEventListener("click", async () => {
    hideMessage(dashMessage);
    saveStatusBtn.disabled = true;
    saveStatusBtn.textContent = "Saving...";

    try {
      const res = await apiCall({
        action: "update_driver_status",
        current_rank: rankSelect?.value || "",
        availability: statusSelect?.value || "Available"
      });
      if (res.success) {
        showMessage(dashMessage, "Driver status updated.", false);
      } else {
        showMessage(dashMessage, res.message || "Failed to update status.", true);
      }
    } catch (err) {
      showMessage(dashMessage, "Error communicating with driver.php.", true);
    } finally {
      saveStatusBtn.disabled = false;
      saveStatusBtn.textContent = "Update Status";
    }
  });

  // 4. Logout
  logoutBtn?.addEventListener("click", async () => {
    stopPolling();
    try {
      await apiCall({ action: "logout" });
    } catch (err) {
      console.warn("Logout error:", err);
    }
    showLogin();
  });
});
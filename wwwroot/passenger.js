let activeRideId = null;
let pollInterval = null;

window.addEventListener("DOMContentLoaded", async () => {
  const welcomeText = document.getElementById("welcome-text");
  const logoutBtn = document.getElementById("logout-btn");
  const messageBox = document.getElementById("message-box");

  const activeRidePanel = document.getElementById("active-ride-panel");
  const rideStatus = document.getElementById("ride-status");
  const rideRank = document.getElementById("ride-rank");
  const rideDestination = document.getElementById("ride-destination");
  const rideSeats = document.getElementById("ride-seats");
  const driverInfo = document.getElementById("driver-info");
  const rideDriver = document.getElementById("ride-driver");
  const cancelRideBtn = document.getElementById("cancel-ride-btn");

  const requestForm = document.getElementById("request-form");
  const requestBtn = document.getElementById("request-btn");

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

  // Helper to send JSON requests to passenger.php
  async function apiCall(payload) {
    const response = await fetch("passenger.php", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return await response.json();
  }

  // Toggle between "Request a Taxi" form and "Active Ride" panel
  function updateRideUI(ride) {
    if (ride) {
      activeRideId = ride.id;
      activeRidePanel?.classList.remove("hidden");
      requestForm?.classList.add("hidden");

      if (rideStatus) rideStatus.textContent = ride.status;
      if (rideRank) rideRank.textContent = ride.rank_name;
      if (rideDestination) rideDestination.textContent = ride.destination;
      if (rideSeats) rideSeats.textContent = ride.seats;

      if (ride.driver_details) {
        driverInfo?.classList.remove("hidden");
        if (rideDriver) rideDriver.textContent = ride.driver_details;
      } else {
        driverInfo?.classList.add("hidden");
      }

      startPolling();
    } else {
      activeRideId = null;
      activeRidePanel?.classList.add("hidden");
      requestForm?.classList.remove("hidden");
      stopPolling();
    }
  }

  // Poll every 5 seconds for Rank Marshal / Driver assignment updates
  function startPolling() {
    if (pollInterval) return;
    pollInterval = setInterval(async () => {
      try {
        const data = await apiCall({ action: "get_active_ride" });
        if (data.success) {
          updateRideUI(data.ride);
        }
      } catch (err) {
        console.warn("Status poll failed:", err);
      }
    }, 5000);
  }

  function stopPolling() {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
  }

  // 1. Verify session & load passenger info + any active ride on startup
  try {
    const initData = await apiCall({ action: "init" });
    if (!initData.loggedIn) {
      window.location.href = "index.html";
      return;
    }
    if (welcomeText && initData.full_name) {
      welcomeText.textContent = `Welcome, ${initData.full_name}`;
    }
    updateRideUI(initData.ride);
  } catch (err) {
    showMessage("Could not connect to passenger.php. Check your server.", true);
  }

  // 2. Submit a new taxi request
  requestForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideMessage();

    const payload = {
      action: "create_ride",
      rank_name: document.getElementById("rank-select")?.value,
      destination: document.getElementById("destination")?.value.trim(),
      seats: parseInt(document.getElementById("passengers")?.value || "1", 10),
      notes: document.getElementById("notes")?.value.trim()
    };

    if (!payload.rank_name || !payload.destination) {
      showMessage("Please select a taxi rank and enter a destination.", true);
      return;
    }

    if (requestBtn) {
      requestBtn.disabled = true;
      requestBtn.textContent = "Submitting Request...";
    }

    try {
      const result = await apiCall(payload);
      if (result.success) {
        showMessage("Taxi request sent to the rank!", false);
        requestForm.reset();
        updateRideUI(result.ride);
      } else {
        showMessage(result.message || "Could not submit request.", true);
      }
    } catch (err) {
      showMessage("Error communicating with passenger.php.", true);
    } finally {
      if (requestBtn) {
        requestBtn.disabled = false;
        requestBtn.textContent = "Request Taxi";
      }
    }
  });

  // 3. Cancel active ride request
  cancelRideBtn?.addEventListener("click", async () => {
    if (!activeRideId) return;
    hideMessage();

    cancelRideBtn.disabled = true;
    cancelRideBtn.textContent = "Cancelling...";

    try {
      const result = await apiCall({
        action: "cancel_ride",
        ride_id: activeRideId
      });

      if (result.success) {
        showMessage("Ride request cancelled.", false);
        updateRideUI(null);
      } else {
        showMessage(result.message || "Could not cancel request.", true);
      }
    } catch (err) {
      showMessage("Error communicating with passenger.php.", true);
    } finally {
      cancelRideBtn.disabled = false;
      cancelRideBtn.textContent = "Cancel Request";
    }
  });

  // 4. Log out
  logoutBtn?.addEventListener("click", async () => {
    stopPolling();
    try {
      await apiCall({ action: "logout" });
    } catch (err) {
      console.warn("Logout request error:", err);
    }
    window.location.href = "index.html";
  });
});
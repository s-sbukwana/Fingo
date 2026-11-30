let pollInterval = null;
let allRides = [];
let allDrivers = [];

window.addEventListener('DOMContentLoaded', async () => {
    const loginView = document.getElementById('login-view');
    const dashboardView = document.getElementById('dashboard-view');
    const loginForm = document.getElementById('marshal-login-form');
    const loginBtn = document.getElementById('login-btn');
    const loginMessage = document.getElementById('login-message');
    const marshalWelcome = document.getElementById('marshal-welcome');
    const logoutBtn = document.getElementById('logout-btn');
    const dashMessage = document.getElementById('dash-message');

    const tabDispatch = document.getElementById('tab-dispatch');
    const tabDrivers = document.getElementById('tab-drivers');
    const tabRegister = document.getElementById('tab-register');
    const panelDispatch = document.getElementById('panel-dispatch');
    const panelDrivers = document.getElementById('panel-drivers');
    const panelRegister = document.getElementById('panel-register');

    const filterRank = document.getElementById('filter-rank');
    const ridesList = document.getElementById('rides-list');
    const driversList = document.getElementById('drivers-list');

    const registerForm = document.getElementById('register-staff-form');
    const staffRoleSelect = document.getElementById('staff-role');
    const vehicleGroup = document.getElementById('vehicle-group');
    const registerBtn = document.getElementById('register-staff-btn');

    function showMessage(el, text, isError = false) {
        if (!el) return;
        el.textContent = text;
        el.className = isError ? 'message error' : 'message success';
        el.style.display = 'block';
    }

    function hideMessage(el) {
        if (!el) return;
        el.style.display = 'none';
    }

    async function apiCall(payload) {
        const response = await fetch('rank-marshal.php', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return await response.json();
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
    function switchTab(tabName) {
        hideMessage(dashMessage);
        [tabDispatch, tabDrivers, tabRegister].forEach((t) => t?.classList.remove('active'));
        [panelDispatch, panelDrivers, panelRegister].forEach((p) => p?.classList.add('hidden'));

        if (tabName === 'dispatch') {
            tabDispatch?.classList.add('active');
            panelDispatch?.classList.remove('hidden');
        } else if (tabName === 'drivers') {
            tabDrivers?.classList.add('active');
            panelDrivers?.classList.remove('hidden');
        } else if (tabName === 'register') {
            tabRegister?.classList.add('active');
            panelRegister?.classList.remove('hidden');
        }
    }

    tabDispatch?.addEventListener('click', () => switchTab('dispatch'));
    tabDrivers?.addEventListener('click', () => switchTab('drivers'));
    tabRegister?.addEventListener('click', () => switchTab('register'));

    staffRoleSelect?.addEventListener('change', () => {
        if (staffRoleSelect.value === 'driver') {
            vehicleGroup?.classList.remove('hidden');
        } else {
            vehicleGroup?.classList.add('hidden');
        }
    });

    filterRank?.addEventListener('change', () => renderRides());

    function showDashboard(data) {
        loginView?.classList.add('hidden');
        dashboardView?.classList.remove('hidden');
        if (marshalWelcome && data.marshal_name) {
            marshalWelcome.textContent = `Logged in as ${data.marshal_name}`;
        }
        allRides = data.rides || [];
        allDrivers = data.drivers || [];
        renderRides();
        renderDrivers();
        startPolling();
    }

    function showLogin() {
        stopPolling();
        dashboardView?.classList.add('hidden');
        loginView?.classList.remove('hidden');
    }

    function renderRides() {
        if (!ridesList) return;
        const selectedRank = filterRank?.value || 'ALL';
        const filtered = selectedRank === 'ALL'
            ? allRides
            : allRides.filter((r) => r.rank_name === selectedRank);

        if (!filtered.length) {
            ridesList.innerHTML = `<p style="font-size: 14px; color: #718096;">No active passenger requests for this rank.</p>`;
            return;
        }

        const driverOptions = allDrivers.map((d) => {
            const reg = d.vehicle_reg ? ` [${escapeHtml(d.vehicle_reg)}]` : '';
            const rankInfo = d.current_rank ? ` - ${escapeHtml(d.current_rank)}` : '';
            return `<option value="${d.id}">${escapeHtml(d.full_name)}${reg} (${escapeHtml(d.availability || 'Offline')}${rankInfo})</option>`;
        }).join('');
        ridesList.innerHTML = filtered.map((ride) => `
            <div class="dispatch-card">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <strong>#${ride.id} &rarr; ${escapeHtml(ride.destination || 'Unknown Destination')}</strong>
                    <span class="badge">${escapeHtml(ride.status || 'Pending')}</span>
                </div>
                <p style="margin: 4px 0; font-size: 13px; color: #4a5568;">
                    <strong>Rank:</strong> ${escapeHtml(ride.rank_name || 'N/A')} &bull;
                    <strong>Passenger:</strong> ${escapeHtml(ride.passenger_name || 'Guest')}
                    ${ride.passenger_phone ? `(${escapeHtml(ride.passenger_phone)})` : ''}
                </p>
                <div style="display: flex; gap: 8px; margin-top: 10px;">
                    <select id="driver-select-${ride.id}" style="flex: 1;">
                        <option value="">-- Select Driver --</option>
                        ${driverOptions}
                    </select>
                    <button type="button" class="assign-btn" data-ride-id="${ride.id}">Assign</button>
                </div>
            </div>
        `).join('');

        ridesList.querySelectorAll('.assign-btn').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const rideId = btn.getAttribute('data-ride-id');
                const selectEl = document.getElementById(`driver-select-${rideId}`);
                const driverId = selectEl?.value;

                if (!driverId) {
                    showMessage(dashMessage, 'Please select a driver before assigning.', true);
                    return;
                }

                btn.disabled = true;
                try {
                    const res = await apiCall({
                        action: 'assign_driver',
                        ride_id: rideId,
                        driver_id: driverId
                    });
                    if (res.success) {
                        showMessage(dashMessage, res.message || `Ride #${rideId} assigned successfully.`);
                        await fetchDashboardData();
                    } else {
                        showMessage(dashMessage, res.message || 'Failed to assign driver.', true);
                    }
                } catch (err) {
                    showMessage(dashMessage, 'Network error while assigning driver.', true);
                } finally {
                    btn.disabled = false;
                }
            });
        });
    }

    function renderDrivers() {
        if (!driversList) return;

        if (!allDrivers.length) {
            driversList.innerHTML = `<p style="font-size: 14px; color: #718096;">No registered drivers found.</p>`;
            return;
        }

        driversList.innerHTML = allDrivers.map((d) => `
            <div class="dispatch-card">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <strong>${escapeHtml(d.full_name)}</strong>
                    <span class="badge">${escapeHtml(d.availability || 'Offline')}</span>
                </div>
                <p style="margin: 4px 0; font-size: 13px; color: #4a5568;">
                    <strong>Vehicle:</strong> ${escapeHtml(d.vehicle_reg || 'N/A')} &bull;
                    <strong>Rank:</strong> ${escapeHtml(d.current_rank || 'Unassigned')}
                </p>
            </div>
        `).join('');
    }
    async function fetchDashboardData() {
        try {
            const res = await apiCall({ action: 'init' });
            if (res.loggedIn && res.success) {
                allRides = res.rides || [];
                allDrivers = res.drivers || [];
                renderRides();
                renderDrivers();
                return res;
            } else {
                showLogin();
            }
        } catch (err) {
            console.error('Polling error:', err);
        }
        return null;
    }

    function startPolling() {
        stopPolling();
        pollInterval = setInterval(fetchDashboardData, 10000);
    }

    function stopPolling() {
        if (pollInterval) {
            clearInterval(pollInterval);
            pollInterval = null;
        }
    }

    loginForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideMessage(loginMessage);
        if (loginBtn) loginBtn.disabled = true;

        const formData = Object.fromEntries(new FormData(loginForm).entries());
        try {
            const res = await apiCall({ action: 'login', ...formData });
            if (res.success) {
                loginForm.reset();
                const initData = await apiCall({ action: 'init' });
                if (initData.loggedIn) {
                    showDashboard(initData);
                }
            } else {
                showMessage(loginMessage, res.message || 'Invalid login credentials.', true);
            }
        } catch (err) {
            showMessage(loginMessage, 'Unable to connect to server.', true);
        } finally {
            if (loginBtn) loginBtn.disabled = false;
        }
    });

    logoutBtn?.addEventListener('click', async () => {
        try {
            await apiCall({ action: 'logout' });
        } finally {
            showLogin();
        }
    });

    registerForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideMessage(dashMessage);
        if (registerBtn) registerBtn.disabled = true;

        const formData = Object.fromEntries(new FormData(registerForm).entries());
        try {
            const res = await apiCall({ action: 'create_staff', ...formData });
            if (res.success) {
                showMessage(dashMessage, res.message || 'Staff member registered successfully.');
                registerForm.reset();
                vehicleGroup?.classList.add('hidden');
                await fetchDashboardData();
            } else {
                showMessage(dashMessage, res.message || 'Registration failed.', true);
            }
        } catch (err) {
            showMessage(dashMessage, 'Network error during registration.', true);
        } finally {
            if (registerBtn) registerBtn.disabled = false;
        }
    });

    try {
        const initRes = await apiCall({ action: 'init' });
        if (initRes.loggedIn && initRes.success) {
            showDashboard(initRes);
        } else {
            showLogin();
        }
    } catch (err) {
        showLogin();
    }
});
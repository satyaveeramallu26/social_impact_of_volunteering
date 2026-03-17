/**
 * Real-Time Volunteer Mobilization System - MongoDB Edition
 * This script uses standard fetch calls to a Node.js/MongoDB backend and Socket.io for real-time events.
 */

const API_BASE_URL = window.location.protocol === 'file:' ? 'http://localhost:5000/api' : '/api';
let socket = null;

// Initialize Socket.io
try {
    if (typeof io !== 'undefined') {
        socket = window.location.protocol === 'file:' ? io('http://localhost:5000') : io();
        socket.on('connect', () => console.log('Connected to real-time server'));
    }
} catch (e) {
    console.error('Socket.io error:', e);
}

document.addEventListener('DOMContentLoaded', () => {
    const volunteerForm = document.getElementById('volunteerForm');
    const emergencyForm = document.getElementById('emergencyForm');
    const logoutBtn = document.getElementById('logoutBtn');
    const notificationToast = document.getElementById('notificationToast');
    const notificationText = document.getElementById('notificationText');

    const showNotification = (message) => {
        if (notificationToast && notificationText) {
            notificationText.innerHTML = message;
            notificationToast.style.display = 'block';
            setTimeout(() => { if(notificationToast) notificationToast.style.display = 'none'; }, 5000);
        }
    };

    // Listen for real-time events via Socket.io
    if (socket) {
        socket.on('newNeed', (need) => {
            showNotification(`🚨 <strong>New Emergency:</strong> ${need.requiredSkill} in ${need.location}`);
            if (window.location.pathname.includes('volunteer-dashboard.html')) {
                loadRequests();
            }
        });

        socket.on('needAccepted', (data) => {
            const currentEmergency = JSON.parse(localStorage.getItem('currentEmergency'));
            if (currentEmergency && data.needId === currentEmergency._id) {
                showNotification(`✅ <strong>Hero Found!</strong> ${data.volunteerName} has accepted your request.`);
                if (window.location.pathname.includes('emergency-dashboard.html')) {
                    updateEmergencyDashboard(data.volunteerName);
                }
            }
        });
    }

    // --- Helper for Authorized Fetches ---
    const authFetch = async (url, options = {}) => {
        const token = localStorage.getItem('token');
        const headers = {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            ...options.headers
        };
        const response = await fetch(`${API_BASE_URL}${url}`, { ...options, headers });
        if (response.status === 401) {
            localStorage.clear();
            window.location.href = 'index.html';
            return null;
        }
        return response.json();
    };

    // --- Volunteer Registration ---
    if (volunteerForm) {
        volunteerForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const payload = {
                name: document.getElementById('name').value,
                location: document.getElementById('location').value,
                skill: document.getElementById('skill').value,
                email: `${document.getElementById('name').value.toLowerCase().replace(/\s/g, '')}@volunteer.com`,
                password: "password123",
                role: 'volunteer'
            };

            try {
                const data = await fetch(`${API_BASE_URL}/auth/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                }).then(res => res.json());

                if (data.success) {
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user', JSON.stringify(data.user));
                    window.location.href = 'volunteer-dashboard.html';
                } else {
                    // Try login if user exists
                    const loginData = await fetch(`${API_BASE_URL}/auth/login`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email: payload.email, password: payload.password })
                    }).then(res => res.json());

                    if (loginData.success) {
                        localStorage.setItem('token', loginData.token);
                        localStorage.setItem('user', JSON.stringify(loginData.user));
                        window.location.href = 'volunteer-dashboard.html';
                    } else {
                        alert(data.message || 'Action failed');
                    }
                }
            } catch (err) {
                console.error(err);
                alert('Connection error. Is the server running?');
            }
        });
    }

    // --- Emergency Reporting ---
    if (emergencyForm) {
        emergencyForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const location = document.getElementById('emergencyLocation').value;
            const skill = document.getElementById('requiredSkill').value;

            try {
                const data = await authFetch('/needs', {
                    method: 'POST',
                    body: JSON.stringify({ location, requiredSkill: skill })
                });

                if (data.success) {
                    localStorage.setItem('currentEmergency', JSON.stringify(data.need));
                    window.location.href = 'emergency-dashboard.html';
                } else {
                    alert(data.message || 'Failed to report');
                }
            } catch (err) {
                console.error(err);
                alert('Connection error.');
            }
        });
    }

    // --- Dashboards Logic ---
    const loadRequests = async () => {
        const requestsList = document.getElementById('requestsList');
        if (!requestsList) return;

        try {
            const data = await authFetch('/needs');
            if (!data.success) return;

            requestsList.innerHTML = '';
            if (data.needs.length === 0) {
                requestsList.innerHTML = '<div class="card"><p>No active emergencies. Heroes are resting.</p></div>';
                return;
            }

            data.needs.forEach(need => {
                const card = document.createElement('div');
                card.className = 'card';
                card.innerHTML = `
                    <h3>🚨 ${need.requiredSkill} Needed</h3>
                    <p>📍 Location: ${need.location}</p>
                    <div class="actions" style="margin-top: 1rem; display: flex; gap: 0.5rem;">
                        <button class="btn btn-primary" onclick="acceptMission('${need._id}', '${need.location}')">Accept Mission</button>
                    </div>
                `;
                requestsList.appendChild(card);
            });
        } catch (e) {
            console.error(e);
        }
    };

    window.acceptMission = async (id, location) => {
        try {
            const data = await authFetch(`/volunteer/${id}/accept`, { method: 'POST' });
            if (data.success) {
                alert(`Mission Accepted! Head to ${location} immediately.`);
                loadRequests();
            } else {
                alert(data.message);
            }
        } catch (err) {
            alert('Error accepting mission.');
        }
    };

    if (window.location.pathname.includes('volunteer-dashboard.html')) {
        const user = JSON.parse(localStorage.getItem('user'));
        if (user) {
            const profileSection = document.getElementById('profileSection');
            if (profileSection) {
                profileSection.innerHTML = `
                    <h2>Welcome, ${user.name}!</h2>
                    <p><strong>📍 Location:</strong> ${user.location}</p>
                    <p><strong>🛠️ Skill:</strong> ${user.skill}</p>
                `;
            }
        }
        loadRequests();
    }

    // --- Matching Logic ---
    const loadMatches = async () => {
        const matchingList = document.getElementById('matchingVolunteersList');
        const summary = document.getElementById('requestSummary');
        const currentEmergency = JSON.parse(localStorage.getItem('currentEmergency'));
        if (!matchingList || !currentEmergency) return;

        summary.innerHTML = `<h3>Active Request: ${currentEmergency.location}</h3><p><strong>Required Skill:</strong> ${currentEmergency.requiredSkill}</p>`;

        try {
            const data = await authFetch('/volunteer/matching');
            if (!data.success) return;

            matchingList.innerHTML = '';
            if (data.volunteers.length === 0) {
                matchingList.innerHTML = '<div class="card" style="grid-column: 1/-1;"><p>Searching for nearby heroes...</p></div>';
            } else {
                data.volunteers.forEach(v => {
                    const card = document.createElement('div');
                    card.className = 'card';
                    card.innerHTML = `<h3>${v.name}</h3><p>📍 ${v.location}</p><p>🛠️ ${v.skill}</p><br><button class="btn btn-primary" onclick="alert('Contacting ${v.name}...')">Contact Hero</button>`;
                    matchingList.appendChild(card);
                });
            }
        } catch (e) {
            console.error(e);
        }
    };

    const updateEmergencyDashboard = (volunteerName) => {
        const summary = document.getElementById('requestSummary');
        const currentEmergency = JSON.parse(localStorage.getItem('currentEmergency'));
        if (summary) {
            summary.innerHTML = `
                <h3>Active Request: ${currentEmergency.location}</h3>
                <p><strong>Required Skill:</strong> ${currentEmergency.requiredSkill}</p>
                <div class="status-badge success" style="margin-top: 1rem; display: inline-block; padding: 0.5rem 1rem; background: var(--primary-color); color: white; border-radius: 20px; font-weight: bold;">
                    STRIKE! Matched with ${volunteerName}
                </div>
            `;
        }
    };

    if (window.location.pathname.includes('emergency-dashboard.html')) {
        loadMatches();
    }

    // --- Statistics Logic ---
    const loadStats = async () => {
        const totalV = document.getElementById('totalVolunteersCount');
        const activeN = document.getElementById('activeNeedsCount');
        if (!totalV || !activeN) return;

        try {
            const data = await fetch(`${API_BASE_URL}/stats`).then(res => res.json());
            if (data.success) {
                totalV.innerText = data.totalVolunteers;
                activeN.innerText = data.activeNeeds;
            }
        } catch (err) {
            console.warn('Stats unavailable');
        }
    };

    if (window.location.pathname.endsWith('index.html') || window.location.pathname === '/' || window.location.pathname.endsWith('/')) {
        loadStats();
    }

    // --- Logout ---
    if (logoutBtn) {
        logoutBtn.addEventListener('click', () => {
            localStorage.clear();
            window.location.href = 'index.html';
        });
    }
});

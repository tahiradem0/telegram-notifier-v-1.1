// API Base URL
const API_URL = '/api';

// State
let token = localStorage.getItem('token');
let socket = null;

// DOM Elements
// DOM Elements
const appDiv = document.getElementById('app');
const authContainer = document.getElementById('auth-container');
const dashboardContainer = document.getElementById('dashboard-container');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const showSignup = document.getElementById('show-signup');
const showLogin = document.getElementById('show-login');
const logoutBtn = document.getElementById('logout-btn');
const userEmailDisplay = document.getElementById('user-email-display');

// Telegram UI
const connectTgBtn = document.getElementById('connect-tg-btn');
const tgPhoneForm = document.getElementById('tg-phone-form');
const tgCodeForm = document.getElementById('tg-code-form');
const cancelTgConnect = document.getElementById('cancel-tg-connect');
const connectionStatusUi = document.getElementById('connection-status-ui');
const statusMsg = document.querySelector('.status-msg');

// Keywords UI
const addKeywordForm = document.getElementById('add-keyword-form');
const keywordsList = document.getElementById('keywords-list');

// Feed UI
const feedList = document.getElementById('feed-list');
const enablePushBtn = document.getElementById('enable-push-btn');

// DOM Elements (New)
const homeContainer = document.getElementById('home-container');
const navItems = document.querySelectorAll('.nav-item');
const authNavLabel = document.getElementById('auth-nav-label');

// --- Initialization ---

async function init() {
    // Default to Dashboard (which handles auth check)
    switchTab('dashboard');
    updateAuthNav();
}

// --- Navigation ---

function switchTab(tabId) {
    // Update Nav UI
    navItems.forEach(item => {
        if (item.dataset.target === tabId) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });

    // Hide all containers first
    homeContainer.classList.add('hidden');
    authContainer.classList.add('hidden');
    dashboardContainer.classList.add('hidden');

    // Logic per tab
    if (tabId === 'home') {
        homeContainer.classList.remove('hidden');
    } else if (tabId === 'dashboard') {
        if (token) {
            showDashboard();
        } else {
            showAuth();
        }
    } else if (tabId === 'auth') {
        if (token) {
            // Already logged in, maybe show profile or just dashboard
            showDashboard();
        } else {
            showAuth();
        }
    }
}

function updateAuthNav() {
    if (token) {
        authNavLabel.textContent = 'Profile'; // Or Logout
    } else {
        authNavLabel.textContent = 'Login';
    }
}

// --- Auth Functions ---

function showAuth() {
    authContainer.classList.remove('hidden');
    dashboardContainer.classList.add('hidden');
    // homeContainer handled by switchTab usually, but ensure it's hidden if called directly
    homeContainer.classList.add('hidden');
    authContainer.classList.add('active');
    updateAuthNav();
}

function showDashboard() {
    authContainer.classList.add('hidden');
    dashboardContainer.classList.remove('hidden');
    homeContainer.classList.add('hidden');
    authContainer.classList.remove('active');
    updateAuthNav();

    // Setup Socket
    try {
        setupSocket();
    } catch (e) {
        console.error("Socket check failed:", e);
        handleLogout();
        return;
    }

    // Load Data
    fetchKeywords();
    fetchMatches();

    // User Display
    const userData = parseJwt(token);
    if (!userData || !userData.user) {
        handleLogout();
        return;
    }
    const email = userData.user.id; // Helper to get ID
    userEmailDisplay.textContent = "Dashboard";
}

function parseJwt(token) {
    try {
        var base64Url = token.split('.')[1];
        var base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        var jsonPayload = decodeURIComponent(window.atob(base64).split('').map(function (c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    } catch (e) { return {}; }
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password })
        });
        const data = await res.json();

        if (res.ok) {
            token = data.token;
            localStorage.setItem('token', token);
            switchTab('dashboard'); // Switch to dashboard tab
            showToast('Logged in successfully', 'success');
        } else {
            showToast(data.msg, 'error');
        }
    } catch (err) {
        showToast('Login failed', 'error');
    }
}

async function handleSignup(e) {
    e.preventDefault();
    const email = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    const acceptedTerms = document.getElementById('terms').checked;

    try {
        const res = await fetch(`${API_URL}/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, acceptedTerms })
        });
        const data = await res.json();

        if (res.ok) {
            token = data.token;
            localStorage.setItem('token', token);
            switchTab('dashboard');
            showToast('Account created', 'success');
        } else {
            showToast(data.msg, 'error');
        }
    } catch (err) {
        showToast('Signup failed', 'error');
    }
}

function handleLogout() {
    token = null;
    localStorage.removeItem('token');
    if (socket) socket.disconnect();
    window.location.reload();
}

// --- Telegram Functions ---

async function sendCode(e) {
    e.preventDefault();
    const phone = document.getElementById('phone-number').value;

    showToast('Sending code...', 'info');

    try {
        const res = await fetch(`${API_URL}/telegram/send-code`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': token
            },
            body: JSON.stringify({ phone })
        });
        const data = await res.json();

        if (res.status === 401) {
            handleLogout();
            return;
        }

        if (res.ok) {
            tgPhoneForm.classList.add('hidden');
            tgCodeForm.classList.remove('hidden');
            showToast('Code sent to Telegram', 'success');
        } else {
            // Check if already connected
            if (data.msg === 'Already connected') {
                showToast('Already connected!', 'success');
                markConnected();
                resetTgForms();
            } else {
                showToast(data.msg, 'error');
            }
        }
    } catch (err) {
        showToast('Failed to send code', 'error');
    }
}

async function verifyCode(e) {
    e.preventDefault();
    const code = document.getElementById('phone-code').value;
    const password = document.getElementById('2fa-password').value;

    showToast('Verifying...', 'info');

    try {
        const res = await fetch(`${API_URL}/telegram/verify-code`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': token
            },
            body: JSON.stringify({ code, password })
        });
        const data = await res.json();

        if (res.ok) {
            showToast('Connected successfully!', 'success');
            markConnected();
            tgCodeForm.classList.add('hidden');
        } else {
            showToast(data.msg, 'error');
        }
    } catch (err) {
        showToast('Verification failed', 'error');
    }
}

function markConnected() {
    connectionStatusUi.innerHTML = '<p class="status-msg success"><i class="fas fa-check-circle"></i> Connected</p>';
}

function resetTgForms() {
    tgPhoneForm.classList.add('hidden');
    tgCodeForm.classList.add('hidden');
    connectionStatusUi.classList.remove('hidden');
}
async function fetchKeywords() {
    try {
        const res = await fetch(`${API_URL}/keywords`, {
            headers: { 'x-auth-token': token }
        });
        if (res.status === 401) {
            handleLogout();
            return;
        }
        const data = await res.json();
        if (res.ok) {
            renderKeywords(data);
        }
    } catch (err) { console.error(err); }
}

async function addKeyword(e) {
    e.preventDefault();
    const keywordInput = document.getElementById('new-keyword');
    const keyword = keywordInput.value;

    try {
        const res = await fetch(`${API_URL}/keywords`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': token
            },
            body: JSON.stringify({ keyword })
        });
        const data = await res.json();
        if (res.ok) {
            keywordInput.value = '';
            fetchKeywords(); // Refresh
            showToast('Keyword added', 'success');
        } else {
            showToast(data.msg, 'error');
        }
    } catch (err) { showToast('Error adding keyword', 'error'); }
}

async function deleteKeyword(id) {
    if (!confirm('Delete this keyword?')) return;
    try {
        const res = await fetch(`${API_URL}/keywords/${id}`, {
            method: 'DELETE',
            headers: {
                'x-auth-token': token
            }
        });
        if (res.ok) {
            fetchKeywords();
            showToast('Keyword deleted', 'success');
        }
    } catch (err) { showToast('Error deleting keyword', 'error'); }
}

function renderKeywords(keywords) {
    keywordsList.innerHTML = '';
    keywords.forEach(k => {
        const div = document.createElement('div');
        div.className = 'keyword-chip';
        div.innerHTML = `<span>${k.keyword}</span> <i class="fas fa-times" onclick="deleteKeyword('${k._id}')"></i>`;
        keywordsList.appendChild(div);
    });
}

// --- Socket.io ---

function setupSocket() {
    if (socket) return;

    // In production, pass auth token in query or auth
    // For now simple connection identifying by joining room manually?
    // Actually we need to identify the user. 
    // Best way is to pass token in handshake
    // socket = io({ query: { token } });

    // But since backend just listens to connection, 
    // let's do a manual emit 'join'
    socket = io();

    const userData = parseJwt(token);
    if (!userData || !userData.user) {
        return handleLogout();
    }
    const userId = userData.user.id;
    socket.emit('join', userId); // We verify this on server ideally

    socket.on('new_match', (match) => {
        console.log('New Match:', match);
        addMatchToFeed(match);
        showToast(`Match: ${match.keyword}`, 'info');
    });
}

async function fetchMatches() {
    try {
        const res = await fetch(`${API_URL}/matches`, {
            headers: { 'x-auth-token': token }
        });
        if (res.ok) {
            const matches = await res.json();
            // Backend sends Newest...Oldest
            // We want top of list = Newest.
            // So we clear list, then append each item.
            feedList.innerHTML = '';
            if (matches.length === 0) {
                feedList.innerHTML = '<div class="empty-state">Waiting for new messages...</div>';
            }
            matches.forEach(m => addMatchToFeed(m, false)); // false = append to bottom
        }
    } catch (err) { console.error(err); }
}


function addMatchToFeed(match, prepend = true) {
    // Remove empty state if exists
    const empty = feedList.querySelector('.empty-state');
    if (empty) empty.remove();

    const div = document.createElement('div');
    div.className = 'feed-item';

    // Link Logic
    let link = match.link;
    if (!link || link.trim() === '') {
        // Fallback for legacy matches or missing links
        if (match.chatId) {
            // User prefers web.telegram.org/a/#ID
            link = `https://web.telegram.org/a/#${match.chatId}`;
        }
    }

    // Add clickable behavior if link exists
    if (link && link.trim() !== '') {
        div.classList.add('clickable'); // Add class for styling
        div.style.cursor = 'pointer';
        div.onclick = (e) => {
            window.open(link, '_blank');
        };
    }

    const date = new Date(match.date).toLocaleTimeString();

    // Truncate text to ~20 words
    const words = match.text.split(' ');
    let displayText = match.text;
    if (words.length > 20) {
        displayText = words.slice(0, 20).join(' ') + '...';
    }

    div.innerHTML = `
        <div class="meta">
            <span>${date}</span>
            <span>${match.chatId || 'Chat'}</span>
        </div>
        <div>
            Found <span class="highlight">${match.keyword}</span> in: "${displayText}"
        </div>
        ${(link && link.trim() !== '')
            ? '<div class="tap-hint"><i class="fas fa-external-link-alt"></i> Tap to view</div>'
            : '<div class="tap-hint" style="color:red;">No Link Available</div>'}
    `;

    if (prepend) {
        feedList.prepend(div);
    } else {
        feedList.appendChild(div);
    }
}

// --- PWA Push ---

async function enablePush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        showToast('Push notifications not supported', 'error');
        return;
    }

    try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(window.VAPID_PUBLIC_KEY)
        });

        // Send to backend
        await fetch(`${API_URL}/subscribe`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-auth-token': token
            },
            body: JSON.stringify(sub)
        });

        showToast('Push notifications enabled!', 'success');
        enablePushBtn.style.display = 'none';

    } catch (err) {
        console.error(err);
        showToast('Failed to enable push', 'error');
    }
}

// Utils
function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, '+')
        .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

function showToast(msg, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = msg;
    document.getElementById('toast-container').appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// Listeners
loginForm.addEventListener('submit', handleLogin);
signupForm.addEventListener('submit', handleSignup);
logoutBtn.addEventListener('click', handleLogout);
tgPhoneForm.addEventListener('submit', sendCode);
tgCodeForm.addEventListener('submit', verifyCode);
addKeywordForm.addEventListener('submit', addKeyword);
enablePushBtn.addEventListener('click', enablePush);

showSignup.addEventListener('click', (e) => {
    e.preventDefault();
    loginForm.classList.add('hidden');
    signupForm.classList.remove('hidden');
});

showLogin.addEventListener('click', (e) => {
    e.preventDefault();
    signupForm.classList.add('hidden');
    loginForm.classList.remove('hidden');
});

connectTgBtn.addEventListener('click', () => {
    connectionStatusUi.classList.add('hidden');
    tgPhoneForm.classList.remove('hidden');
});

cancelTgConnect.addEventListener('click', () => {
    tgPhoneForm.classList.add('hidden');
    connectionStatusUi.classList.remove('hidden');
});

// Nav Listeners
navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        // If clicking inside the anchor, get the anchor
        const target = e.currentTarget.dataset.target;
        switchTab(target);
    });
});

// Init
init();

// Register SW
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/service-worker.js');
    });
}

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore, collection, getDocs, doc, setDoc, updateDoc, deleteDoc, query, orderBy, serverTimestamp, getDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// Firebase Configuration
const firebaseConfig = {
    apiKey: "AIzaSyA_mZe-mzeJO4t73HN1y81pw_aCMS9ugoI",
    authDomain: "embeddify-solutions-c7f65.firebaseapp.com",
    projectId: "embeddify-solutions-c7f65",
    storageBucket: "embeddify-solutions-c7f65.firebasestorage.app",
    messagingSenderId: "802211229129",
    appId: "1:802211229129:web:80cfb959ca3c2564678c18"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// UI Elements
const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const requestsContent = document.getElementById('requests-content');
const certsList = document.getElementById('certs-list');
const certModal = document.getElementById('cert-modal');
const certForm = document.getElementById('cert-form');
const closeModalBtn = document.getElementById('close-modal');
const tabRequests = document.getElementById('tab-requests');
const tabCertificates = document.getElementById('tab-certificates');
const requestsDiv = document.getElementById('requests-content');
const certificatesDiv = document.getElementById('certificates-content');
const certSearch = document.getElementById('cert-search');

// State
let allRequests = [];
let allCertificates = [];
let currentTab = 'requests';
let autoRefreshInterval = null;

// Auto-refresh Management
function startAutoRefresh() {
    if (autoRefreshInterval) return;

    // Refresh data every 30 seconds
    autoRefreshInterval = setInterval(() => {
        loadData();
    }, 30000); // 30 seconds
}

function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
    }
}

// Check Firebase Auth state on page load and after login/logout
onAuthStateChanged(auth, (user) => {
    if (user) {
        loginScreen.classList.add('hidden');
        dashboard.classList.remove('hidden');
        loadData();
        startAutoRefresh();
    } else {
        stopAutoRefresh();
        loginScreen.classList.remove('hidden');
        dashboard.classList.add('hidden');
    }
});

// Authentication
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const email = document.getElementById('admin-email').value.trim();
    const password = document.getElementById('admin-password').value;
    const submitBtn = loginForm.querySelector('button[type="submit"]');

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
        await signInWithEmailAndPassword(auth, email, password);
        loginError.classList.add('hidden');
    } catch (err) {
        loginError.textContent = "Login failed. Check the Firebase Auth email/password and make sure this user's UID is in your Firestore rules.";
        loginError.classList.remove('hidden');
    } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Unlock Dashboard';
    }
});

document.getElementById('logout-btn').addEventListener('click', async () => {
    await signOut(auth);
    document.getElementById('admin-email').value = '';
    document.getElementById('admin-password').value = '';
    loginError.classList.add('hidden');
});

// Manual Refresh Button
document.getElementById('refresh-btn').addEventListener('click', () => {
    loadData();
});

// Tab Management
tabRequests.addEventListener('click', () => switchTab('requests'));
tabCertificates.addEventListener('click', () => switchTab('certificates'));

function switchTab(tab) {
    currentTab = tab;
    if (tab === 'requests') {
        tabRequests.classList.add('active', 'text-blue-500');
        tabRequests.classList.remove('text-slate-400');
        tabCertificates.classList.remove('active', 'text-blue-500');
        tabCertificates.classList.add('text-slate-400');
        requestsDiv.classList.remove('hidden');
        certificatesDiv.classList.add('hidden');
    } else {
        tabCertificates.classList.add('active', 'text-blue-500');
        tabCertificates.classList.remove('text-slate-400');
        tabRequests.classList.remove('active', 'text-blue-500');
        tabRequests.classList.add('text-slate-400');
        certificatesDiv.classList.remove('hidden');
        requestsDiv.classList.add('hidden');
    }
}

// Data Fetching
async function loadData() {
    const refreshBtn = document.getElementById('refresh-btn');
    if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }
    
    try {
        await Promise.all([fetchRequests(), fetchCertificates()]);
        updateStats();
    } catch (err) {
        alert("Error loading data: " + err.message);
    }
    
    if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.innerHTML = '<i class="fas fa-redo"></i>';
    }
}

async function fetchRequests() {
    const q = query(collection(db, "certificate_requests"), orderBy("requestedAt", "desc"));
    const snapshot = await getDocs(q);
    allRequests = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    renderRequests();
}

async function fetchCertificates() {
    const q = query(collection(db, "certificates"), orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    allCertificates = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    renderCertificates();
}

function updateStats() {
    const pending = allRequests.filter(r => r.status === 'pending').length;
    document.getElementById('stat-pending').textContent = pending;
    document.getElementById('stat-issued').textContent = allCertificates.length;
    document.getElementById('stat-recent').textContent = allCertificates.filter(c => {
        const date = c.createdAt?.toDate();
        return date && (new Date() - date) < (7 * 24 * 60 * 60 * 1000); // last 7 days
    }).length;

    const badge = document.getElementById('request-badge');
    if (pending > 0) {
        badge.textContent = pending;
        badge.classList.remove('hidden');
    } else {
        badge.classList.add('hidden');
    }
}

// Rendering
function renderRequests() {
    requestsContent.innerHTML = allRequests.length === 0 ? 
        '<div class="text-center py-20 text-slate-500">No pending requests found.</div>' : '';
    
    allRequests.forEach(req => {
        if (req.status !== 'pending') return;
        
        const card = document.createElement('div');
        card.className = "request-card bg-slate-900 border border-slate-800 p-4 sm:p-6 rounded-2xl sm:rounded-3xl transition-all";
        card.innerHTML = `
            <div class="flex flex-col sm:flex-row justify-between gap-4 sm:gap-6">
                <div class="space-y-3 sm:space-y-4 flex-grow">
                    <div class="flex items-center gap-2 sm:gap-3">
                        <div class="w-10 h-10 flex-shrink-0 bg-blue-500/10 rounded-full flex items-center justify-center text-blue-400">
                            <i class="fas fa-user text-sm sm:text-base"></i>
                        </div>
                        <div class="min-w-0 flex-grow">
                            <h4 class="font-bold text-base sm:text-lg truncate">${req.salutation} ${req.name}</h4>
                            <p class="text-[10px] sm:text-xs text-slate-500 font-bold uppercase tracking-widest truncate">${req.college}</p>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-4 text-xs sm:text-sm">
                        <div class="text-slate-400 truncate"><i class="fas fa-envelope mr-2"></i> ${req.email}</div>
                        <div class="text-slate-400 truncate"><i class="fas fa-phone mr-2"></i> ${req.phone}</div>
                        <div class="text-slate-400 truncate"><i class="fas fa-book mr-2"></i> ${req.projectName}</div>
                        <div class="text-slate-400 truncate"><i class="fas fa-layer-group mr-2"></i> ${req.domain}</div>
                    </div>
                </div>
                <div class="flex flex-col gap-2 justify-center sm:justify-start flex-shrink-0 w-full sm:w-auto">
                    <button onclick="approveRequest('${req.id}')" class="px-4 sm:px-6 py-3 sm:py-3 bg-blue-600 text-white font-bold rounded-lg sm:rounded-xl hover:bg-blue-500 transition-all text-xs sm:text-sm w-full sm:w-auto">
                        Approve & Issue
                    </button>
                    <button onclick="deleteRequest('${req.id}')" class="px-4 sm:px-6 py-3 sm:py-3 bg-slate-800 text-red-400 font-bold rounded-lg sm:rounded-xl hover:bg-red-500 hover:text-white transition-all text-xs sm:text-sm w-full sm:w-auto">
                        Reject
                    </button>
                </div>
            </div>
        `;
        requestsContent.appendChild(card);
    });
}

function renderCertificates(filter = '') {
    certsList.innerHTML = '';
    const filtered = allCertificates.filter(c => 
        c.name?.toLowerCase().includes(filter.toLowerCase()) || 
        c.certificateId?.toLowerCase().includes(filter.toLowerCase()) ||
        c.projectTitle?.toLowerCase().includes(filter.toLowerCase())
    );

    if (filtered.length === 0) {
        certsList.innerHTML = '<div class="col-span-full text-center py-20 text-slate-500">No certificates found.</div>';
        return;
    }

    filtered.forEach(cert => {
        const card = document.createElement('div');
        card.className = "cert-card bg-slate-900 border border-slate-800 p-4 sm:p-6 rounded-2xl sm:rounded-3xl transition-all";
        card.innerHTML = `
            <div class="flex justify-between items-start mb-4 gap-2">
                <div class="min-w-0 flex-grow">
                    <h4 class="font-bold text-base sm:text-lg truncate">${cert.name}</h4>
                    <p class="text-blue-500 font-mono text-xs sm:text-sm font-bold truncate">${cert.certificateId}</p>
                </div>
                <div class="flex gap-1 flex-shrink-0">
                    <button onclick="editCert('${cert.id}')" class="p-2 text-slate-400 hover:text-blue-400 transition-colors text-sm sm:text-base">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button onclick="deleteCert('${cert.id}')" class="p-2 text-slate-400 hover:text-red-400 transition-colors text-sm sm:text-base">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
            <div class="space-y-2 text-xs sm:text-sm text-slate-400">
                <p class="truncate"><i class="fas fa-project-diagram mr-2"></i> ${cert.projectTitle}</p>
                <p><i class="fas fa-calendar-alt mr-2"></i> ${cert.issueDate}</p>
            </div>
        `;
        certsList.appendChild(card);
    });
}

// Search
certSearch.addEventListener('input', (e) => renderCertificates(e.target.value));

// Actions
window.approveRequest = (id) => {
    const req = allRequests.find(r => r.id === id);
    if (!req) return;
    
    document.getElementById('modal-title').textContent = "Approve & Issue Certificate";
    document.getElementById('form-request-id').value = id;
    document.getElementById('form-mode').value = 'approve';
    document.getElementById('form-salutation').value = req.salutation || 'Mr.';
    document.getElementById('form-name').value = req.name || '';
    document.getElementById('form-college').value = req.college || '';
    document.getElementById('form-email').value = req.email || '';
    document.getElementById('form-phone').value = req.phone || '';
    document.getElementById('form-project').value = req.projectName || '';
    document.getElementById('form-domain').value = req.domain || 'Embedded Systems';
    document.getElementById('form-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('form-cert-id').value = '';
    
    certModal.classList.remove('hidden');
};

window.editCert = (id) => {
    const cert = allCertificates.find(c => c.id === id);
    if (!cert) return;

    document.getElementById('modal-title').textContent = "Edit Certificate";
    document.getElementById('form-request-id').value = id;
    document.getElementById('form-mode').value = 'edit';
    document.getElementById('form-salutation').value = cert.salutation || 'Mr.';
    document.getElementById('form-name').value = cert.name || '';
    document.getElementById('form-college').value = cert.college || '';
    document.getElementById('form-email').value = cert.email || '';
    document.getElementById('form-phone').value = cert.phone || '';
    document.getElementById('form-project').value = cert.projectTitle || '';
    document.getElementById('form-domain').value = cert.domain || 'Embedded Systems';
    
    // Convert "Month Day, Year" to "YYYY-MM-DD" if possible, or just use today
    document.getElementById('form-date').value = cert.issueDateKey || new Date().toISOString().split('T')[0];
    document.getElementById('form-cert-id').value = cert.certificateId || '';
    
    certModal.classList.remove('hidden');
};

document.getElementById('new-cert-btn').addEventListener('click', () => {
    document.getElementById('modal-title').textContent = "Create New Certificate";
    document.getElementById('form-request-id').value = '';
    document.getElementById('form-mode').value = 'create';
    document.getElementById('form-salutation').value = 'Mr.';
    document.getElementById('form-name').value = '';
    document.getElementById('form-college').value = '';
    document.getElementById('form-email').value = '';
    document.getElementById('form-phone').value = '';
    document.getElementById('form-project').value = '';
    document.getElementById('form-domain').value = 'Embedded Systems';
    document.getElementById('form-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('form-cert-id').value = '';
    
    certModal.classList.remove('hidden');
});

window.deleteRequest = async (id) => {
    if (confirm('Are you sure you want to reject this request?')) {
        await deleteDoc(doc(db, "certificate_requests", id));
        loadData();
    }
};

window.deleteCert = async (id) => {
    if (confirm('Are you sure you want to delete this issued certificate?')) {
        await deleteDoc(doc(db, "certificates", id));
        loadData();
    }
};

closeModalBtn.addEventListener('click', () => certModal.classList.add('hidden'));

certForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById('save-btn');
    saveBtn.disabled = true;
    saveBtn.textContent = "Processing...";

    const mode = document.getElementById('form-mode').value;
    const requestId = document.getElementById('form-request-id').value;
    
    const dateInput = document.getElementById('form-date').value;
    const dateObj = new Date(dateInput);
    const issueDate = dateObj.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const issueDateKey = dateInput;

    let certId = document.getElementById('form-cert-id').value.trim();
    if (!certId) {
        const [year, month, day] = issueDateKey.split('-');
        const nextNum = await getNextNumber(issueDateKey);
        certId = `EMBD-${day}${month}${year.slice(-2)}-${String(nextNum).padStart(4, '0')}`;
    }

    const certData = {
        salutation: document.getElementById('form-salutation').value,
        name: document.getElementById('form-name').value.trim(),
        college: document.getElementById('form-college').value.trim(),
        email: document.getElementById('form-email').value.trim(),
        phone: document.getElementById('form-phone').value.trim(),
        projectTitle: document.getElementById('form-project').value.trim(),
        domain: document.getElementById('form-domain').value,
        issueDate,
        issueDateKey,
        certificateId: certId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
    };

    try {
        // Save certificate
        await setDoc(doc(db, "certificates", certId), certData);

        // If it was an approval, update the request
        if (mode === 'approve' && requestId) {
            await updateDoc(doc(db, "certificate_requests", requestId), {
                status: 'issued',
                issuedCertificateId: certId,
                updatedAt: serverTimestamp()
            });
        }

        certModal.classList.add('hidden');
        loadData();
    } catch (err) {
        alert("Error saving certificate: " + err.message);
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = "Confirm and Issue Certificate";
    }
});

async function getNextNumber(issueDateKey) {
    const q = query(collection(db, "certificates"));
    const snapshot = await getDocs(q);
    const numbers = snapshot.docs
        .map(doc => doc.data())
        .filter(record => record.issueDateKey === issueDateKey)
        .map(record => {
            const parts = record.certificateId.split('-');
            return parseInt(parts[parts.length - 1]);
        })
        .filter(n => !isNaN(n));
    
    return (numbers.length ? Math.max(...numbers) : 0) + 1;
}

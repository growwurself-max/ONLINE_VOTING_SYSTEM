// ========================================
// ONLINE VOTING SYSTEM - SHARED SCRIPT
// ========================================

const STORAGE_KEY = 'ovsData';
const CURRENT_USER_KEY = 'ovsCurrentUser';
const RECEIPT_KEY = 'ovsLastReceipt';
const PENDING_ELECTION_KEY = 'ovsPendingElection';
const SESSION_TIMEOUT_KEY = 'ovsSessionTimeout';
const SESSION_DURATION = 30 * 60 * 1000; // 30 minutes in milliseconds

// Firebase configuration
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCg6zq1JNHnTJRG9EuzmPZPLso8CmzAwmg',
  authDomain: 'online-voting-sys-56831.firebaseapp.com',
  projectId: 'online-voting-sys-56831',
  storageBucket: 'online-voting-sys-56831.firebasestorage.app',
  messagingSenderId: '803060122323',
  appId: '1:803060122323:web:81e6c4ef7d6738625e4a26',
  measurementId: 'YOUR_MEASUREMENT_ID'
};
const FIREBASE_ENABLED = Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.apiKey !== 'YOUR_API_KEY');
const FIREBASE_DATA_PATH = 'onlineVotingSystem/data';
let firebaseReady = false;

function loadFirebaseScript(url) {
  return new Promise(function (resolve, reject) {
    if (document.querySelector('script[src="' + url + '"]')) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = function () {
      resolve();
    };
    script.onerror = function () {
      reject(new Error('Unable to load Firebase script: ' + url));
    };
    document.head.appendChild(script);
  });
}

async function initFirebase() {
  if (!FIREBASE_ENABLED) {
    return false;
  }

  if (firebaseReady) {
    return true;
  }

  await loadFirebaseScript('https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js');
  await loadFirebaseScript('https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js');

  if (!window.firebase || !window.firebase.initializeApp) {
    throw new Error('Firebase library not available after loading scripts.');
  }

  firebase.initializeApp(FIREBASE_CONFIG);
  firebaseReady = true;
  return true;
}

async function getDataFromFirebase() {
  if (!(await initFirebase())) {
    return null;
  }

  const docRef = firebase.firestore().doc(FIREBASE_DATA_PATH);
  const snapshot = await docRef.get();
  if (!snapshot.exists) {
    return null;
  }

  return normalizeData(snapshot.data().payload || getDefaultData());
}

async function saveDataToFirebase(data) {
  if (!(await initFirebase())) {
    return;
  }

  const normalized = normalizeData(data);
  const docRef = firebase.firestore().doc(FIREBASE_DATA_PATH);
  await docRef.set({
    payload: normalized,
    updatedAt: new Date().toISOString()
  });
}

async function syncRemoteData() {
  try {
    const remoteData = await getDataFromFirebase();
    if (remoteData) {
      saveData(remoteData, { remote: false });
    } else {
      saveData(getData(), { remote: true });
    }
  } catch (error) {
    console.warn('Firebase sync failed, using local storage.', error);
  }
}

// ========================================
// PASSWORD HASHING (Simple hash for demo)
// ========================================

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

function hashPassword(password) {
  return simpleHash(password + 'ovs_salt_2026');
}

// ========================================
// INPUT VALIDATION & SANITIZATION
// ========================================

function sanitizeInput(str) {
  if (typeof str !== 'string') return '';
  return str.replace(/[<>\"'&]/g, '').trim().substring(0, 100);
}

function validateUsername(username) {
  if (!username || typeof username !== 'string') return false;
  const sanitized = username.trim();
  return sanitized.length >= 3 && sanitized.length <= 30 && /^[a-zA-Z0-9_]+$/.test(sanitized);
}

function validatePassword(password) {
  if (!password || typeof password !== 'string') return false;
  return password.length >= 5 && password.length <= 50;
}

function validateElectionName(name) {
  if (!name || typeof name !== 'string') return false;
  return name.trim().length >= 3 && name.trim().length <= 100;
}

function validateCandidateName(name) {
  if (!name || typeof name !== 'string') return false;
  return name.trim().length >= 1 && name.trim().length <= 50;
}

function validateSymbol(symbol) {
  if (!symbol || typeof symbol !== 'string') return false;
  return /^[A-Z]$/.test(symbol.trim());
}

// ========================================
// SESSION MANAGEMENT
// ========================================

function setSessionTimeout() {
  const expiry = Date.now() + SESSION_DURATION;
  localStorage.setItem(SESSION_TIMEOUT_KEY, expiry.toString());
}

function checkSessionTimeout() {
  const currentUser = getCurrentUser();
  if (currentUser && currentUser.remembered) {
    return false;
  }

  const expiryStr = localStorage.getItem(SESSION_TIMEOUT_KEY);
  if (!expiryStr) return false;
  
  const expiry = parseInt(expiryStr, 10);
  if (isNaN(expiry)) return false;
  
  if (Date.now() > expiry) {
    clearCurrentUser();
    localStorage.removeItem(SESSION_TIMEOUT_KEY);
    window.location.href = 'index.html';
    return true;
  }
  return false;
}

function refreshSession() {
  setSessionTimeout();
}

function initSessionMonitor() {
  setSessionTimeout();
  setInterval(checkSessionTimeout, 60000); // Check every minute
}

function getDefaultData() {
  return {
    users: [],
    elections: {}
  };
}

function uniqueList(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function normalizeElection(election) {
  if (!election || typeof election !== 'object') {
    return null;
  }

  const normalizedCandidates = Array.isArray(election.candidates)
    ? election.candidates
        .filter(function (candidate) {
          return candidate && candidate.name && candidate.symbol;
        })
        .map(function (candidate) {
          const name = sanitizeInput(candidate.name);
          const symbol = String(candidate.symbol).trim().toUpperCase().charAt(0);
          if (!validateCandidateName(name) || !validateSymbol(symbol)) return null;
          return {
            name: name,
            symbol: symbol
          };
        })
        .filter(Boolean)
    : [];

  const normalizedVotes = {};
  normalizedCandidates.forEach(function (candidate) {
    const currentVote = Number(election.votes && election.votes[candidate.symbol]);
    normalizedVotes[candidate.symbol] = Number.isFinite(currentVote) && currentVote >= 0 ? currentVote : 0;
  });

  return {
    id: String(election.id || '').trim().toUpperCase(),
    name: String(election.name || 'Untitled Election').trim(),
    admin: String(election.admin || '').trim(),
    candidates: normalizedCandidates,
    allowedVoters: uniqueList(
      Array.isArray(election.allowedVoters)
        ? election.allowedVoters.map(function (username) {
            return String(username).trim();
          })
        : []
    ),
    votes: normalizedVotes,
    votedUsers: uniqueList(
      Array.isArray(election.votedUsers)
        ? election.votedUsers.map(function (username) {
            return String(username).trim();
          })
        : []
    ),
    startTime: election.startTime || new Date().toISOString(),
    endTime: election.endTime || new Date().toISOString(),
    resultTime: election.resultTime || election.endTime || new Date().toISOString(),
    createdAt: election.createdAt || new Date().toISOString()
  };
}

function normalizeData(data) {
  const safeData = data && typeof data === 'object' ? data : getDefaultData();
  const users = Array.isArray(safeData.users) ? safeData.users : [];
  const elections = safeData.elections && typeof safeData.elections === 'object' ? safeData.elections : {};
  const normalizedElections = {};

  Object.keys(elections).forEach(function (key) {
    const normalizedElection = normalizeElection(elections[key]);
    if (normalizedElection && normalizedElection.id) {
      normalizedElections[normalizedElection.id] = normalizedElection;
    }
  });

  return {
    users: users
      .filter(function (user) {
        return user && user.username && user.password && user.role;
      })
      .map(function (user) {
        return {
          username: sanitizeInput(user.username),
          password: user.password,
          role: String(user.role).trim(),
          createdAt: user.createdAt || new Date().toISOString()
        };
      }),
    elections: normalizedElections
  };
}

function initializeStorage() {
  const raw = localStorage.getItem(STORAGE_KEY);

  if (!raw) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(getDefaultData()));
  } else {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalizeData(JSON.parse(raw))));
    } catch (error) {
      console.error('Invalid voting data found in storage. Resetting.', error);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(getDefaultData()));
    }
  }

  if (FIREBASE_ENABLED) {
    syncRemoteData();
  }
}

function getData() {
  try {
    return normalizeData(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch (error) {
    console.error('Unable to read voting data from storage.', error);
    return getDefaultData();
  }
}

function saveData(data, options = { remote: true }) {
  const normalized = normalizeData(data);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));

  if (FIREBASE_ENABLED && options.remote) {
    saveDataToFirebase(normalized).catch(function (error) {
      console.warn('Unable to save voting data to Firebase.', error);
    });
  }
}

function downloadDataFile() {
  const data = getAllData();
  const json = JSON.stringify({ payload: data, exportedAt: new Date().toISOString() }, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ovs-data-export.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function importDataFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const imported = JSON.parse(e.target.result);
      const payload = imported && imported.payload ? imported.payload : imported;
      const normalized = normalizeData(payload);
      saveData(normalized, { remote: true });
      showMessage('adminImportMsg', 'Data imported successfully.', 'success');
      event.target.value = '';
    } catch (error) {
      showMessage('adminImportMsg', 'Invalid file format. Please upload a valid JSON export.', 'error');
      console.error('Import error:', error);
    }
  };
  reader.onerror = function () {
    showMessage('adminImportMsg', 'Unable to read the selected file.', 'error');
  };

  reader.readAsText(file);
}

function getAllData() {
  return getData();
}

function saveAllData(data) {
  saveData(data);
}

function getCurrentUser() {
  try {
    const raw = localStorage.getItem(CURRENT_USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('Unable to read current user from storage.', error);
    return null;
  }
}

function setCurrentUser(user, remember = false) {
  const storedUser = Object.assign({}, user, { remembered: Boolean(remember) });
  localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(storedUser));

  if (remember) {
    localStorage.removeItem(SESSION_TIMEOUT_KEY);
  } else {
    setSessionTimeout();
  }
}

function clearCurrentUser() {
  localStorage.removeItem(CURRENT_USER_KEY);
  localStorage.removeItem(SESSION_TIMEOUT_KEY);
}

function getLastReceipt() {
  try {
    const raw = localStorage.getItem(RECEIPT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.error('Unable to read receipt data from storage.', error);
    return null;
  }
}

function setLastReceipt(receipt) {
  localStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt));
}

function clearLastReceipt() {
  localStorage.removeItem(RECEIPT_KEY);
}

function setPendingElection(electionId) {
  if (electionId) {
    localStorage.setItem(PENDING_ELECTION_KEY, String(electionId).trim().toUpperCase());
  }
}

function getPendingElection() {
  return localStorage.getItem(PENDING_ELECTION_KEY) || '';
}

function clearPendingElection() {
  localStorage.removeItem(PENDING_ELECTION_KEY);
}

function showMessage(element, text, type) {
  const target = typeof element === 'string' ? document.getElementById(element) : element;
  if (!target) return;

  target.textContent = text;
  target.className = `form-message show ${type}`;
}

function clearMessage(element) {
  const target = typeof element === 'string' ? document.getElementById(element) : element;
  if (!target) return;

  target.textContent = '';
  target.className = 'form-message';
}

function generateElectionId() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let id = 'E';

  for (let index = 0; index < 6; index += 1) {
    id += chars[Math.floor(Math.random() * chars.length)];
  }

  return id;
}

function createElectionId() {
  return generateElectionId();
}

function getQueryParam(name) {
  const params = new URLSearchParams(window.location.search);
  return params.get(name);
}

function getPageName() {
  return window.location.pathname.split('/').pop() || 'index.html';
}

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

function getElectionById(electionId) {
  const cleanId = String(electionId || '').trim().toUpperCase();
  return getAllData().elections[cleanId] || null;
}

function getElectionState(election, now) {
  const currentTime = now instanceof Date ? now : new Date();
  const startTime = new Date(election.startTime);
  const endTime = new Date(election.endTime);
  const resultTime = new Date(election.resultTime);

  if (currentTime < startTime) {
    return 'upcoming';
  }

  if (currentTime >= startTime && currentTime <= endTime) {
    return 'live';
  }

  if (currentTime > endTime && currentTime < resultTime) {
    return 'awaiting-results';
  }

  return 'results-ready';
}

function isVoterEligible(election, username) {
  return Array.isArray(election.allowedVoters) && election.allowedVoters.includes(username);
}

function hasUserVoted(election, username) {
  return Array.isArray(election.votedUsers) && election.votedUsers.includes(username);
}

function getElectionShareLink(electionId) {
  return `voter.html?election=${String(electionId).trim().toUpperCase()}`;
}

function extractElectionId(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    return '';
  }

  if (/^[A-Z0-9]+$/i.test(raw) && !raw.includes('/')) {
    return raw.toUpperCase();
  }

  try {
    const url = new URL(raw, window.location.href);
    const electionId = url.searchParams.get('election');
    return electionId ? electionId.trim().toUpperCase() : '';
  } catch (error) {
    return '';
  }
}

function buildPostLoginUrl(role) {
  const pendingElection = getPendingElection();

  if (role === 'voter' && pendingElection) {
    return `voter.html?election=${pendingElection}`;
  }

  return role === 'admin' ? 'admin.html' : 'voter.html';
}

function redirectLoggedInUsers() {
  const currentUser = getCurrentUser();
  const page = getPageName();

  if (!currentUser) return;

  if (page === 'index.html') {
    window.location.href = buildPostLoginUrl(currentUser.role);
    return;
  }

  if (page === 'admin-login.html' && currentUser.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  if (page === 'voter-login.html' && currentUser.role === 'voter') {
    window.location.href = buildPostLoginUrl('voter');
  }
}

function parseDelimitedText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(function (line) {
      return line.trim();
    })
    .filter(Boolean);

  return lines.map(function (line) {
    if (line.includes('\t')) {
      return line.split('\t').map(function (item) {
        return item.trim();
      });
    }

    return line.split(',').map(function (item) {
      return item.trim();
    });
  });
}

function readSpreadsheetFile(file) {
  return new Promise(function (resolve, reject) {
    if (!file) {
      reject(new Error('No file selected.'));
      return;
    }

    const fileName = file.name.toLowerCase();
    const reader = new FileReader();

    if (fileName.endsWith('.csv') || fileName.endsWith('.txt') || fileName.endsWith('.tsv')) {
      reader.onload = function (event) {
        resolve(parseDelimitedText(event.target.result));
      };

      reader.onerror = function () {
        reject(new Error('Unable to read the selected file.'));
      };

      reader.readAsText(file);
      return;
    }

    reject(new Error('Offline mode supports CSV, TSV, or TXT spreadsheet files.'));
  });
}

document.addEventListener('DOMContentLoaded', function () {
  initializeStorage();

  const electionFromUrl = extractElectionId(getQueryParam('election'));
  if (electionFromUrl) {
    setPendingElection(electionFromUrl);
  }

  redirectLoggedInUsers();
});

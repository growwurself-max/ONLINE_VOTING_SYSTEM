// ========================================
// ADMIN PAGE - SPECIFIC FUNCTIONS
// ========================================

// Temporary storage for file data during setup
let tempCandidates = [];
let tempVoters = [];

/**
 * Switch between Admin Login and Register forms (admin-login.html)
 */
function switchAdminForm(type) {
  const loginForm = document.getElementById('adminLoginForm');
  const registerForm = document.getElementById('adminRegisterForm');

  if (!loginForm || !registerForm) return;

  // Hide all forms
  loginForm.classList.remove('active');
  registerForm.classList.remove('active');

  // Deactivate all toggle buttons
  const toggleBtns = document.querySelectorAll('.toggle-btn');
  toggleBtns.forEach(btn => btn.classList.remove('active'));

  // Show selected form
  if (type === 'login') {
    loginForm.classList.add('active');
    toggleBtns[0].classList.add('active');
  } else {
    registerForm.classList.add('active');
    toggleBtns[1].classList.add('active');
  }

  // Clear messages and inputs
  const inputs = document.querySelectorAll('input');
  inputs.forEach(input => input.value = '');

  const messages = document.querySelectorAll('.form-message');
  messages.forEach(msg => {
    msg.textContent = '';
    msg.className = 'form-message';
  });
}

/**
 * Admin Login (admin-login.html)
 */
function adminLogin() {
  const username = document.getElementById('adminUsername')?.value.trim();
  const password = document.getElementById('adminPassword')?.value.trim();
  const remember = document.getElementById('rememberAdmin')?.checked;
  const msgElement = document.getElementById('adminLoginMsg');

  // Validation
  if (!username || !password) {
    showMessage(msgElement, 'Please fill all fields', 'error');
    return;
  }

  // Check if admin exists
  const data = getData();
  const admin = data.users.find(a => a.username === username && a.password === password && a.role === 'admin');

  if (!admin) {
    showMessage(msgElement, 'Invalid username or password', 'error');
    return;
  }

  // Login successful
  setCurrentUser({
    role: 'admin',
    username: admin.username,
    loginTime: new Date().toISOString()
  }, remember);

  showMessage(msgElement, 'Login successful! Redirecting...', 'success');
  setTimeout(() => {
    window.location.href = 'admin.html';
  }, 1000);
}

/**
 * Admin Register (admin-login.html)
 */
function adminRegister() {
  const username = document.getElementById('adminNewUsername')?.value.trim();
  const password = document.getElementById('adminNewPassword')?.value.trim();
  const confirmPassword = document.getElementById('adminConfirmPassword')?.value.trim();
  const msgElement = document.getElementById('adminRegisterMsg');

  // Validation
  if (!username || !password || !confirmPassword) {
    showMessage(msgElement, 'Please fill all fields', 'error');
    return;
  }

  if (username.length < 3) {
    showMessage(msgElement, 'Username must be at least 3 characters', 'error');
    return;
  }

  if (password.length < 5) {
    showMessage(msgElement, 'Password must be at least 5 characters', 'error');
    return;
  }

  if (password !== confirmPassword) {
    showMessage(msgElement, 'Passwords do not match', 'error');
    return;
  }

  // Check if admin already exists
  const data = getData();
  if (data.users.some(a => a.username === username && a.role === 'admin')) {
    showMessage(msgElement, 'Username already exists', 'error');
    return;
  }

  // Create new admin
  data.users.push({
    username: username,
    password: password,
    role: 'admin',
    createdAt: new Date().toISOString()
  });

  saveData(data);

  showMessage(msgElement, 'Registration successful! Please login.', 'success');

  // Clear form and switch to login
  setTimeout(() => {
    switchAdminForm('login');
  }, 1500);
}

/**
 * Initialize admin page on load
 */
document.addEventListener('DOMContentLoaded', function() {
  // Check if we're on admin dashboard (not login page)
  if (!window.location.pathname.includes('admin-login')) {
    const currentUser = getCurrentUser();
    if (!currentUser || currentUser.role !== 'admin') {
      window.location.href = 'admin-login.html';
      return;
    }

    // Display admin name
    const adminNameElement = document.getElementById('adminName');
    if (adminNameElement) {
      adminNameElement.textContent = currentUser.username;
    }

    // Load elections into dropdowns
    loadElectionsIntoDropdowns();
    loadMyElections();
  }
});

// ========================================
// ADMIN DASHBOARD FUNCTIONS
// ========================================

/**
 * Switch between tabs on admin dashboard
 */
function switchTab(tabName, trigger) {
  // Hide all tabs
  const tabs = document.querySelectorAll('.tab-content');
  tabs.forEach(tab => tab.classList.remove('active'));

  // Deactivate all nav buttons
  const navBtns = document.querySelectorAll('.nav-btn');
  navBtns.forEach(btn => btn.classList.remove('active'));

  // Show selected tab
  const tabId = tabName + 'Tab';
  const tabElement = document.getElementById(tabId);
  if (tabElement) {
    tabElement.classList.add('active');
  }

  // Activate corresponding nav button
  if (trigger) {
    trigger.classList.add('active');
  }
}

/**
 * Upload and preview candidates spreadsheet file
 */
function uploadCandidatesFile() {
  const fileInput = document.getElementById('candidatesFile');
  const file = fileInput.files[0];
  const msgElement = document.getElementById('setupMsg');

  if (!file) {
    showMessage(msgElement, 'Please select a file', 'error');
    return;
  }

  readSpreadsheetFile(file)
    .then(function (rows) {
      tempCandidates = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (row[0] && row[1]) {
          tempCandidates.push({
            name: String(row[0]).trim(),
            symbol: String(row[1]).trim().toUpperCase().charAt(0)
          });
        }
      }

      const symbols = tempCandidates.map(c => c.symbol);
      const uniqueSymbols = new Set(symbols);
      if (symbols.length !== uniqueSymbols.size) {
        showMessage(msgElement, 'Duplicate symbols found. Each candidate must have a unique symbol.', 'error');
        tempCandidates = [];
        return;
      }

      if (tempCandidates.length === 0) {
        showMessage(msgElement, 'No valid candidate rows found in the file.', 'error');
        return;
      }

      displayCandidatesPreview();
      showMessage(msgElement, `Loaded ${tempCandidates.length} candidates successfully`, 'success');
    })
    .catch(function (error) {
      console.error('Error reading file:', error);
      showMessage(msgElement, error.message || 'Error reading candidate file.', 'error');
    });
}

/**
 * Display candidates preview table
 */
function displayCandidatesPreview() {
  const previewContainer = document.getElementById('previewContainer');
  const candidatesPreview = document.getElementById('candidatesPreview');
  const tbody = document.querySelector('#candidatesTable tbody');

  tbody.innerHTML = '';

  tempCandidates.forEach((candidate, index) => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${candidate.name}</td>
      <td><strong>${candidate.symbol}</strong></td>
    `;
    tbody.appendChild(row);
  });

  candidatesPreview.classList.remove('hidden');
  previewContainer.classList.remove('hidden');
}

/**
 * Upload and preview voters spreadsheet file
 */
function uploadVotersFile() {
  const fileInput = document.getElementById('votersFile');
  const file = fileInput.files[0];
  const msgElement = document.getElementById('setupMsg');

  if (!file) {
    showMessage(msgElement, 'Please select a file', 'error');
    return;
  }

  readSpreadsheetFile(file)
    .then(function (rows) {
      tempVoters = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (row[0]) {
          tempVoters.push({
            username: String(row[0]).trim()
          });
        }
      }

      if (tempVoters.length === 0) {
        showMessage(msgElement, 'No valid voter rows found in the file.', 'error');
        return;
      }

      displayVotersPreview();
      showMessage(msgElement, `Loaded ${tempVoters.length} voters successfully`, 'success');
    })
    .catch(function (error) {
      console.error('Error reading file:', error);
      showMessage(msgElement, error.message || 'Error reading voter file.', 'error');
    });
}

/**
 * Display voters preview table
 */
function displayVotersPreview() {
  const previewContainer = document.getElementById('previewContainer');
  const votersPreview = document.getElementById('votersPreview');
  const tbody = document.querySelector('#votersTable tbody');

  tbody.innerHTML = '';

  tempVoters.forEach((voter, index) => {
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${index + 1}</td>
      <td>${voter.username}</td>
    `;
    tbody.appendChild(row);
  });

  votersPreview.classList.remove('hidden');
  previewContainer.classList.remove('hidden');
}

/**
 * Create a new election
 */
function createElection() {
  // Get form values
  const electionName = document.getElementById('electionName').value.trim();
  const startTime = document.getElementById('startTime').value;
  const endTime = document.getElementById('endTime').value;
  const resultTime = document.getElementById('resultTime').value;
  const msgElement = document.getElementById('setupMsg');

  // Validation
  if (!electionName) {
    showMessage(msgElement, 'Please enter election name', 'error');
    return;
  }

  if (!startTime || !endTime || !resultTime) {
    showMessage(msgElement, 'Please set all times', 'error');
    return;
  }

  const startDate = new Date(startTime);
  const endDate = new Date(endTime);
  const resultDate = new Date(resultTime);

  if (startDate >= endDate) {
    showMessage(msgElement, 'End time must be later than start time', 'error');
    return;
  }

  if (resultDate < endDate) {
    showMessage(msgElement, 'Result time must be on or after the end time', 'error');
    return;
  }

  if (tempCandidates.length === 0) {
    showMessage(msgElement, 'Please upload candidates', 'error');
    return;
  }

  if (tempVoters.length === 0) {
    showMessage(msgElement, 'Please upload voters', 'error');
    return;
  }

  // Generate unique election ID
  const data = getAllData();
  let electionId = generateElectionId();

  while (data.elections[electionId]) {
    electionId = generateElectionId();
  }

  // Get current admin
  const currentUser = getCurrentUser();

  // Create election object
  const election = {
    id: electionId,
    name: electionName,
    admin: currentUser.username,
    candidates: tempCandidates,
    allowedVoters: tempVoters.map(v => v.username),
    votes: {}, // { symbol: count }
    votedUsers: [], // List of users who already voted
    startTime: startDate.toISOString(),
    endTime: endDate.toISOString(),
    resultTime: resultDate.toISOString(),
    createdAt: new Date().toISOString()
  };

  // Initialize vote counts
  tempCandidates.forEach(candidate => {
    election.votes[candidate.symbol] = 0;
  });

  // Save to localStorage
  if (!data.elections) {
    data.elections = {};
  }
  data.elections[electionId] = election;
  saveAllData(data);

  // Show success and generate sharable link
  showShareModal(electionId);

  // Reset form
  resetElectionSetupForm();
}

/**
 * Reset election setup form
 */
function resetElectionSetupForm() {
  document.getElementById('electionName').value = '';
  document.getElementById('startTime').value = '';
  document.getElementById('endTime').value = '';
  document.getElementById('resultTime').value = '';
  document.getElementById('candidatesFile').value = '';
  document.getElementById('votersFile').value = '';

  // Hide preview
  document.getElementById('previewContainer').classList.add('hidden');
  document.getElementById('candidatesPreview').classList.add('hidden');
  document.getElementById('votersPreview').classList.add('hidden');

  tempCandidates = [];
  tempVoters = [];

  // Reload elections
  loadElectionsIntoDropdowns();
  loadMyElections();
}

/**
 * Show share modal
 */
function showShareModal(electionId) {
  const modal = document.getElementById('shareModal');
  const link = getElectionShareLink(electionId);

  document.getElementById('shareElectionId').textContent = electionId;
  document.getElementById('shareLink').value = link;

  modal.classList.remove('hidden');
}

/**
 * Close share modal
 */
function closeShareModal() {
  document.getElementById('shareModal').classList.add('hidden');
}

/**
 * Copy share link to clipboard
 */
function copyShareLink() {
  const shareLink = document.getElementById('shareLink');
  navigator.clipboard.writeText(shareLink.value).then(function () {
    alert('Link copied to clipboard!');
  }).catch(function () {
    shareLink.select();
    document.execCommand('copy');
    alert('Link copied to clipboard!');
  });
}

/**
 * Load elections into dropdowns
 */
function loadElectionsIntoDropdowns() {
  const data = getAllData();
  const currentUser = getCurrentUser();

  // Get only admin's elections
  const adminElections = Object.values(data.elections || {}).filter(
    e => e.admin === currentUser.username
  );

  // Update candidates dropdown
  const candidatesSelect = document.getElementById('candidatesSelectElection');
  const votersSelect = document.getElementById('votersSelectElection');

  if (candidatesSelect) {
    candidatesSelect.innerHTML = '<option value="">-- Choose an election --</option>';
    adminElections.forEach(election => {
      const option = document.createElement('option');
      option.value = election.id;
      option.textContent = election.name;
      candidatesSelect.appendChild(option);
    });
  }

  if (votersSelect) {
    votersSelect.innerHTML = '<option value="">-- Choose an election --</option>';
    adminElections.forEach(election => {
      const option = document.createElement('option');
      option.value = election.id;
      option.textContent = election.name;
      votersSelect.appendChild(option);
    });
  }
}

/**
 * Load and display user's elections
 */
function loadMyElections() {
  const data = getAllData();
  const currentUser = getCurrentUser();

  // Get only admin's elections
  const adminElections = Object.values(data.elections || {}).filter(
    e => e.admin === currentUser.username
  );

  const container = document.getElementById('electionsContainer');
  if (!container) return;

  container.innerHTML = '';

  if (adminElections.length === 0) {
    container.innerHTML = '<p class="text-center">No elections created yet.</p>';
    return;
  }

  adminElections.forEach(election => {
    const card = createElectionCard(election);
    container.appendChild(card);
  });
}

/**
 * Create election card element
 */
function createElectionCard(election) {
  const card = document.createElement('div');
  card.className = 'election-card';

  const totalVotes = Object.values(election.votes).reduce((a, b) => a + b, 0);
  const startDate = new Date(election.startTime).toLocaleString();
  const endDate = new Date(election.endTime).toLocaleString();

  card.innerHTML = `
    <h3>${election.name}</h3>
    <div class="election-info">
      ID: <strong>${election.id}</strong>
    </div>
    <div class="election-info">
      Candidates: <strong>${election.candidates.length}</strong>
    </div>
    <div class="election-info">
      Eligible Voters: <strong>${election.allowedVoters.length}</strong>
    </div>
    <div class="election-info">
      Votes Cast: <strong>${totalVotes}</strong>
    </div>
    <div class="election-info">
      Starts: <strong>${startDate}</strong>
    </div>
    <div class="election-info">
      Ends: <strong>${endDate}</strong>
    </div>
    <div class="election-card-footer">
      <button class="btn btn-primary btn-small" onclick="viewElectionDetails('${election.id}')">
        View Details
      </button>
      <button class="btn btn-secondary btn-small" onclick="copyElectionLink('${election.id}')">
        Copy Link
      </button>
    </div>
  `;

  return card;
}

/**
 * Copy election link
 */
function copyElectionLink(electionId) {
  const link = getElectionShareLink(electionId);

  navigator.clipboard.writeText(link).then(function () {
    alert('Link copied to clipboard!');
  }).catch(function () {
    const temp = document.createElement('textarea');
    temp.value = link;
    document.body.appendChild(temp);
    temp.select();
    document.execCommand('copy');
    document.body.removeChild(temp);
    alert('Link copied to clipboard!');
  });
}

/**
 * View election details (can be expanded)
 */
function viewElectionDetails(electionId) {
  const data = getAllData();
  const election = data.elections[electionId];

  if (!election) {
    alert('Election not found');
    return;
  }

  // Show details (can be enhanced with a modal)
  alert(`Election: ${election.name}\nID: ${election.id}\nCandidates: ${election.candidates.length}\nVotes: ${Object.values(election.votes).reduce((a, b) => a + b, 0)}`);
}

/**
 * Add candidates to existing election
 */
function addCandidatesToElection() {
  const electionId = document.getElementById('candidatesSelectElection').value;
  const fileInput = document.getElementById('candidatesUploadFile');
  const file = fileInput.files[0];
  const msgElement = document.getElementById('candidatesMsg');

  if (!electionId) {
    showMessage(msgElement, 'Please select an election', 'error');
    return;
  }

  if (!file) {
    showMessage(msgElement, 'Please select a file', 'error');
    return;
  }

  readSpreadsheetFile(file)
    .then(function (rows) {
      const newCandidates = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (row[0] && row[1]) {
          newCandidates.push({
            name: String(row[0]).trim(),
            symbol: String(row[1]).trim().toUpperCase().charAt(0)
          });
        }
      }

      // Update election
      const allData = getAllData();
      const election = allData.elections[electionId];
      if (!election) {
        showMessage(msgElement, 'Election not found', 'error');
        return;
      }

      const symbols = newCandidates.map(function (candidate) {
        return candidate.symbol;
      });
      if (symbols.length !== new Set(symbols).size) {
        showMessage(msgElement, 'Duplicate symbols found. Each candidate must have a unique symbol.', 'error');
        return;
      }

      election.candidates = newCandidates;
      election.votes = {};
      newCandidates.forEach(c => election.votes[c.symbol] = 0);

      if (newCandidates.length === 0) {
        showMessage(msgElement, 'No valid candidate rows found in the file.', 'error');
        return;
      }

      saveAllData(allData);

      showMessage(msgElement, `Added ${newCandidates.length} candidates successfully`, 'success');
      fileInput.value = '';
      loadMyElections();
    })
    .catch(function (error) {
      showMessage(msgElement, error.message || 'Error reading file', 'error');
    });
}

/**
 * Add voters to existing election
 */
function addVotersToElection() {
  const electionId = document.getElementById('votersSelectElection').value;
  const fileInput = document.getElementById('votersUploadFile');
  const file = fileInput.files[0];
  const msgElement = document.getElementById('votersMsg');

  if (!electionId) {
    showMessage(msgElement, 'Please select an election', 'error');
    return;
  }

  if (!file) {
    showMessage(msgElement, 'Please select a file', 'error');
    return;
  }

  readSpreadsheetFile(file)
    .then(function (rows) {
      const newVoters = [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (row[0]) {
          newVoters.push(String(row[0]).trim());
        }
      }

      // Update election
      const allData = getAllData();
      const election = allData.elections[electionId];
      if (!election) {
        showMessage(msgElement, 'Election not found', 'error');
        return;
      }

      election.allowedVoters = newVoters;

      if (newVoters.length === 0) {
        showMessage(msgElement, 'No valid voter rows found in the file.', 'error');
        return;
      }

      saveAllData(allData);

      showMessage(msgElement, `Added ${newVoters.length} voters successfully`, 'success');
      fileInput.value = '';
      loadMyElections();
    })
    .catch(function (error) {
      showMessage(msgElement, error.message || 'Error reading file', 'error');
    });
}

/**
 * Admin logout
 */
function adminLogout() {
  if (confirm('Are you sure you want to logout?')) {
    clearCurrentUser();
    window.location.href = 'index.html';
  }
}

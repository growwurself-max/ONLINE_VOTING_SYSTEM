// ========================================
// VOTER PAGE - SPECIFIC FUNCTIONS
// ========================================

let currentElection = null;
let clockTimer = null;

document.addEventListener('DOMContentLoaded', function () {
  if (getPageName() === 'voter-login.html') {
    const electionFromUrl = extractElectionId(getQueryParam('election'));
    if (electionFromUrl) {
      setPendingElection(electionFromUrl);
    }
    return;
  }

  const currentUser = getCurrentUser();
  if (!currentUser || currentUser.role !== 'voter') {
    const electionFromUrl = extractElectionId(getQueryParam('election'));
    if (electionFromUrl) {
      setPendingElection(electionFromUrl);
    }
    window.location.href = electionFromUrl
      ? `voter-login.html?election=${electionFromUrl}`
      : 'voter-login.html';
    return;
  }

  const voterName = document.getElementById('voterName');
  if (voterName) {
    voterName.textContent = currentUser.username;
  }

  const electionFromUrl = extractElectionId(getQueryParam('election')) || getPendingElection();
  if (electionFromUrl) {
    const input = document.getElementById('electionId');
    if (input) {
      input.value = electionFromUrl;
    }
    validateAndEnterElection();
  }

  updateCurrentTime();
  clockTimer = setInterval(updateCurrentTime, 1000);
});

function switchVoterForm(type) {
  const loginForm = document.getElementById('voterLoginForm');
  const registerForm = document.getElementById('voterRegisterForm');
  if (!loginForm || !registerForm) return;

  loginForm.classList.remove('active');
  registerForm.classList.remove('active');

  document.querySelectorAll('.toggle-btn').forEach(function (button) {
    button.classList.remove('active');
  });

  if (type === 'login') {
    loginForm.classList.add('active');
    document.querySelectorAll('.toggle-btn')[0]?.classList.add('active');
  } else {
    registerForm.classList.add('active');
    document.querySelectorAll('.toggle-btn')[1]?.classList.add('active');
  }

  document.querySelectorAll('.form-message').forEach(function (message) {
    clearMessage(message);
  });
}

function voterLogin() {
  const username = document.getElementById('voter-username')?.value.trim();
  const password = document.getElementById('voterPassword')?.value.trim();
  const remember = document.getElementById('rememberVoter')?.checked;
  const msgElement = document.getElementById('voterLoginMsg');

  if (!username || !password) {
    showMessage(msgElement, 'Please fill all fields', 'error');
    return;
  }

  const data = getData();
  const voter = data.users.find(function (user) {
    return user.username === username && user.password === password && user.role === 'voter';
  });

  if (!voter) {
    showMessage(msgElement, 'Invalid username or password', 'error');
    return;
  }

  setCurrentUser({
    role: 'voter',
    username: voter.username,
    loginTime: new Date().toISOString()
  }, remember);

  showMessage(msgElement, 'Login successful! Redirecting...', 'success');
  setTimeout(function () {
    window.location.href = buildPostLoginUrl('voter');
  }, 900);
}

function voterRegister() {
  const username = document.getElementById('voterNewUsername')?.value.trim();
  const password = document.getElementById('voterNewPassword')?.value.trim();
  const confirmPassword = document.getElementById('voterConfirmPassword')?.value.trim();
  const msgElement = document.getElementById('voterRegisterMsg');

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

  const data = getData();
  if (data.users.some(function (user) {
    return user.username === username && user.role === 'voter';
  })) {
    showMessage(msgElement, 'Username already exists', 'error');
    return;
  }

  data.users.push({
    username: username,
    password: password,
    role: 'voter',
    createdAt: new Date().toISOString()
  });

  saveData(data);
  showMessage(msgElement, 'Registration successful! Please login.', 'success');

  setTimeout(function () {
    switchVoterForm('login');
  }, 1200);
}

function updateCurrentTime() {
  const timeElement = document.getElementById('currentTime');
  if (timeElement) {
    timeElement.textContent = new Date().toLocaleString();
  }
}

function validateAndEnterElection() {
  const inputElement = document.getElementById('electionId');
  const msgElement = document.getElementById('accessMsg');
  const electionId = extractElectionId(inputElement?.value);

  if (!electionId) {
    showMessage(msgElement, 'Please enter a valid election link or election ID', 'error');
    return;
  }

  inputElement.value = electionId;
  setPendingElection(electionId);

  const election = getElectionById(electionId);
  if (!election) {
    showMessage(msgElement, 'Election not found. Please check the link or ID.', 'error');
    return;
  }

  currentElection = election;
  clearMessage(msgElement);
  populateElectionMeta();
  renderElectionStatus();
}

function populateElectionMeta() {
  document.getElementById('accessSection').classList.add('hidden');
  document.getElementById('statusSection').classList.remove('hidden');
  document.getElementById('electionTitle').textContent = currentElection.name;
  document.getElementById('displayElectionId').textContent = currentElection.id;
  document.getElementById('statusWindow').textContent =
    `${formatDateTime(currentElection.startTime)} to ${formatDateTime(currentElection.endTime)}`;

  const resultLink = document.getElementById('statusResultLink');
  if (resultLink) {
    resultLink.href = `result.html?election=${currentElection.id}`;
  }

  document.getElementById('statusLinkStack').innerHTML = '';
}

function renderElectionStatus() {
  const currentUser = getCurrentUser();
  currentElection = getElectionById(currentElection.id);

  if (!currentElection) {
    updateStatusShell('Unavailable', 'access-denied', 'This election is no longer available.');
    document.getElementById('votingAllowed').classList.add('hidden');
    document.getElementById('timeInfo').classList.add('hidden');
    return;
  }

  if (!isVoterEligible(currentElection, currentUser.username)) {
    showAccessDeniedSection();
    return;
  }

  if (hasUserVoted(currentElection, currentUser.username)) {
    showAlreadyVotedSection();
    return;
  }

  const state = getElectionState(currentElection, new Date());

  if (state === 'upcoming') {
    showVotingNotStartedSection();
    return;
  }

  if (state === 'live') {
    showVotingAllowedSection();
    return;
  }

  showVotingClosedSection(state);
}

function updateStatusShell(statusText, messageClass, messageHtml) {
  document.getElementById('electionStatus').textContent = statusText;

  const msgBox = document.getElementById('statusMessage');
  msgBox.className = `status-message ${messageClass}`;
  msgBox.innerHTML = messageHtml;
}

function showVotingAllowedSection() {
  updateStatusShell(
    'Live Now',
    'voting-allowed',
    'This election is active now. You are eligible to cast one vote.'
  );

  document.getElementById('votingAllowed').classList.remove('hidden');
  document.getElementById('timeInfo').classList.add('hidden');
}

function showVotingNotStartedSection() {
  updateStatusShell(
    'Not Started',
    'voting-not-started',
    'Voting has not started yet for this election.'
  );

  document.getElementById('votingAllowed').classList.add('hidden');
  document.getElementById('timeInfo').classList.remove('hidden');
  document.getElementById('timeMessage').innerHTML =
    `<strong>Voting starts at:</strong><br>${formatDateTime(currentElection.startTime)}`;
  renderStatusLinks([]);
}

function showVotingClosedSection(state) {
  const isAwaitingResults = state === 'awaiting-results';

  updateStatusShell(
    isAwaitingResults ? 'Voting Closed' : 'Results Published',
    'voting-closed',
    isAwaitingResults
      ? 'Voting has ended. The result board will open after the result time.'
      : 'Voting has ended and the final result board is now available.'
  );

  document.getElementById('votingAllowed').classList.add('hidden');
  document.getElementById('timeInfo').classList.remove('hidden');
  document.getElementById('timeMessage').innerHTML = isAwaitingResults
    ? `<strong>Results will be available at:</strong><br>${formatDateTime(currentElection.resultTime)}`
    : `<strong>Results were published at:</strong><br>${formatDateTime(currentElection.resultTime)}`;

  renderStatusLinks([
    { label: 'View Results', href: `result.html?election=${currentElection.id}` }
  ]);
}

function showAlreadyVotedSection() {
  const state = getElectionState(currentElection, new Date());

  updateStatusShell(
    'Vote Recorded',
    'already-voted',
    'Your ballot has already been submitted. Duplicate voting is blocked for this election.'
  );

  document.getElementById('votingAllowed').classList.add('hidden');
  document.getElementById('timeInfo').classList.remove('hidden');
  document.getElementById('timeMessage').innerHTML = state === 'results-ready'
    ? `<strong>Your vote is recorded.</strong><br>Results are available now.`
    : `<strong>Your vote is recorded.</strong><br>Results will be available at ${formatDateTime(currentElection.resultTime)}.`;

  renderStatusLinks([
    { label: 'View Receipt', href: `receipt.html?election=${currentElection.id}` },
    { label: 'View Results', href: `result.html?election=${currentElection.id}` }
  ]);
}

function showAccessDeniedSection() {
  updateStatusShell(
    'Access Denied',
    'access-denied',
    'This voter account is not listed for the selected election.'
  );

  document.getElementById('votingAllowed').classList.add('hidden');
  document.getElementById('timeInfo').classList.remove('hidden');
  document.getElementById('timeMessage').innerHTML =
    '<em>Please contact the election administrator if this looks incorrect.</em>';
  renderStatusLinks([]);
}

function renderStatusLinks(links) {
  const linkStack = document.getElementById('statusLinkStack');
  if (!linkStack) return;

  linkStack.innerHTML = '';
  links.forEach(function (link) {
    const anchor = document.createElement('a');
    anchor.href = link.href;
    anchor.className = 'status-link-btn';
    anchor.textContent = link.label;
    linkStack.appendChild(anchor);
  });
}

function proceedToVoting() {
  if (!currentElection) {
    return;
  }

  setPendingElection(currentElection.id);
  window.location.href = `vote.html?election=${currentElection.id}`;
}

function goBack() {
  document.getElementById('statusSection').classList.add('hidden');
  document.getElementById('accessSection').classList.remove('hidden');
  clearMessage('accessMsg');
  document.getElementById('statusMessage').className = 'status-message';
  document.getElementById('statusMessage').textContent = '';
  document.getElementById('timeMessage').textContent = '';
  document.getElementById('statusLinkStack').innerHTML = '';
  document.getElementById('votingAllowed').classList.add('hidden');
  document.getElementById('timeInfo').classList.add('hidden');
  currentElection = null;
  clearPendingElection();
}

function voterLogout() {
  if (confirm('Are you sure you want to logout?')) {
    if (clockTimer) {
      clearInterval(clockTimer);
    }
    clearCurrentUser();
    clearLastReceipt();
    clearPendingElection();
    window.location.href = 'index.html';
  }
}

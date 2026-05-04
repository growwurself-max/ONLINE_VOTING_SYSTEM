// ========================================
// VOTING PAGE - SPECIFIC FUNCTIONS
// ========================================

let currentElection = null;
let selectedCandidate = null;

document.addEventListener('DOMContentLoaded', function () {
  const electionId = extractElectionId(getQueryParam('election')) || getPendingElection();
  const currentUser = getCurrentUser();

  if (!currentUser || currentUser.role !== 'voter') {
    if (electionId) {
      setPendingElection(electionId);
    }
    window.location.href = electionId
      ? `voter-login.html?election=${electionId}`
      : 'voter-login.html';
    return;
  }

  if (!electionId) {
    showVotingMessage('Election ID is missing. Please open the election again from your dashboard.', 'error');
    disableVoting(true);
    return;
  }

  setPendingElection(electionId);
  currentElection = getElectionById(electionId);

  if (!currentElection) {
    showVotingMessage('Election not found.', 'error');
    disableVoting(true);
    return;
  }

  if (!isVoterEligible(currentElection, currentUser.username)) {
    showVotingMessage('You are not eligible to vote in this election.', 'error');
    disableVoting(true);
    return;
  }

  if (hasUserVoted(currentElection, currentUser.username)) {
    showVotingMessage('You have already voted in this election.', 'error');
    disableVoting(true);
    return;
  }

  const state = getElectionState(currentElection, new Date());
  if (state !== 'live') {
    showVotingMessage(getVotingStateMessage(state, currentElection), 'error');
    disableVoting(true);
    return;
  }

  document.getElementById('electionName').textContent = currentElection.name;
  document.getElementById('votingTitle').textContent = `Vote - ${currentElection.name}`;
  loadCandidates();
});

function getVotingStateMessage(state, election) {
  if (state === 'upcoming') {
    return `Voting starts at ${formatDateTime(election.startTime)}.`;
  }

  if (state === 'awaiting-results') {
    return 'Voting is closed. Results have not been published yet.';
  }

  return 'Voting is already closed for this election.';
}

function disableVoting(lockExit) {
  const submitButton = document.getElementById('submitBtn');
  if (submitButton) {
    submitButton.disabled = true;
  }

  document.getElementById('voteConfirmation')?.classList.add('hidden');
  document.querySelectorAll('input[name="candidate"]').forEach(function (radio) {
    radio.disabled = true;
  });

  if (lockExit) {
    const candidatesList = document.getElementById('candidatesList');
    if (candidatesList && !candidatesList.children.length) {
      candidatesList.innerHTML = '<div class="empty-state">Voting is unavailable for this election right now.</div>';
    }
  }
}

function loadCandidates() {
  const candidatesList = document.getElementById('candidatesList');
  candidatesList.innerHTML = '';

  if (!currentElection || !Array.isArray(currentElection.candidates) || currentElection.candidates.length === 0) {
    candidatesList.innerHTML = '<div class="empty-state">No candidates are available for this election.</div>';
    disableVoting(true);
    return;
  }

  currentElection.candidates.forEach(function (candidate, index) {
    const candidateOption = document.createElement('label');
    candidateOption.className = 'candidate-option';
    candidateOption.htmlFor = `candidate-${index}`;
    candidateOption.innerHTML = `
      <input type="radio" id="candidate-${index}" name="candidate" value="${candidate.symbol}" />
      <div class="candidate-details">
        <div class="candidate-name">${candidate.name}</div>
        <div class="candidate-symbol">Symbol: ${candidate.symbol}</div>
      </div>
      <div class="symbol-badge">${candidate.symbol}</div>
    `;

    const radio = candidateOption.querySelector('input');
    radio.addEventListener('change', function () {
      handleCandidateSelection(candidateOption, candidate.symbol, candidate.name);
    });

    candidatesList.appendChild(candidateOption);
  });
}

function handleCandidateSelection(optionElement, symbol, name) {
  selectedCandidate = { symbol: symbol, name: name };

  document.getElementById('voteConfirmation').classList.remove('hidden');
  document.getElementById('confirmationText').textContent =
    `You selected ${name}. Review once more before submitting your ballot.`;

  document.querySelectorAll('.candidate-option').forEach(function (option) {
    option.classList.remove('selected');
  });

  optionElement.classList.add('selected');
  clearVotingMessage();
}

function showConfirmation() {
  if (!selectedCandidate) {
    showVotingMessage('Please select one candidate first.', 'error');
    return;
  }

  document.getElementById('voteConfirmation').classList.remove('hidden');
}

function clearVoteSelection() {
  selectedCandidate = null;

  document.querySelectorAll('input[name="candidate"]').forEach(function (radio) {
    radio.checked = false;
  });

  document.querySelectorAll('.candidate-option').forEach(function (option) {
    option.classList.remove('selected');
  });

  document.getElementById('voteConfirmation').classList.add('hidden');
  clearVotingMessage();
}

function castVote() {
  if (!selectedCandidate) {
    showVotingMessage('No candidate selected.', 'error');
    return;
  }

  const currentUser = getCurrentUser();
  const data = getAllData();
  const election = data.elections[currentElection.id];

  if (!election) {
    showVotingMessage('Election not found.', 'error');
    return;
  }

  if (!isVoterEligible(election, currentUser.username)) {
    showVotingMessage('You are not eligible to vote in this election.', 'error');
    disableVoting(true);
    return;
  }

  if (hasUserVoted(election, currentUser.username)) {
    showVotingMessage('Your vote is already recorded.', 'error');
    disableVoting(true);
    return;
  }

  if (!Array.isArray(election.candidates) || !election.candidates.some(function (candidate) {
    return candidate.symbol === selectedCandidate.symbol;
  })) {
    showVotingMessage('Selected candidate is no longer available.', 'error');
    disableVoting(true);
    return;
  }

  if (getElectionState(election, new Date()) !== 'live') {
    showVotingMessage('Voting is not currently open for this election.', 'error');
    disableVoting(true);
    return;
  }

  if (!election.votes || typeof election.votes !== 'object') {
    election.votes = {};
  }

  if (typeof election.votes[selectedCandidate.symbol] !== 'number') {
    election.votes[selectedCandidate.symbol] = 0;
  }

  election.votes[selectedCandidate.symbol] += 1;

  if (!Array.isArray(election.votedUsers)) {
    election.votedUsers = [];
  }
  election.votedUsers.push(currentUser.username);

  const castAt = new Date().toISOString();
  const receiptId = `R-${election.id}-${Date.now().toString(36).toUpperCase()}`;

  saveAllData(data);
  setLastReceipt({
    receiptId: receiptId,
    electionId: election.id,
    electionName: election.name,
    voter: currentUser.username,
    castAt: castAt
  });

  clearPendingElection();
  showVotingMessage('Vote cast successfully! Redirecting to your receipt...', 'success');
  disableVoting(false);

  setTimeout(function () {
    window.location.href = `receipt.html?election=${election.id}`;
  }, 1000);
}

function exitVoting() {
  const electionId = currentElection ? currentElection.id : extractElectionId(getQueryParam('election'));
  if (electionId) {
    setPendingElection(electionId);
  }
  window.location.href = electionId ? `voter.html?election=${electionId}` : 'voter.html';
}

function clearVotingMessage() {
  const element = document.getElementById('votingMsg');
  if (!element) return;

  element.textContent = '';
  element.className = 'voting-message';
}

function showVotingMessage(text, type) {
  const element = document.getElementById('votingMsg');
  if (!element) return;

  element.textContent = text;
  element.className = `voting-message show ${type}`;
}

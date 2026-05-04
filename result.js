// ========================================
// RESULT PAGE - SPECIFIC FUNCTIONS
// ========================================

let currentElection = null;
let resultsTimer = null;

document.addEventListener('DOMContentLoaded', function () {
  const electionId = extractElectionId(getQueryParam('election')) || getPendingElection();

  if (!electionId) {
    showResultError('Invalid election ID.');
    return;
  }

  setPendingElection(electionId);
  refreshResultPage(electionId);
  resultsTimer = setInterval(function () {
    refreshResultPage(electionId);
  }, 1000);
});

function refreshResultPage(electionId) {
  currentElection = getElectionById(electionId);

  if (!currentElection) {
    clearInterval(resultsTimer);
    showResultError('Election not found.');
    return;
  }

  document.getElementById('resultElectionName').textContent = currentElection.name;
  document.getElementById('resultElectionId').textContent = currentElection.id;

  const state = getElectionState(currentElection, new Date());

  if (state === 'results-ready') {
    displayResults();
    return;
  }

  displayCountdown(state, currentElection);
}

function showResultError(message) {
  const waiting = document.getElementById('resultWaiting');
  if (waiting) {
    waiting.innerHTML = `<p class="result-error">${message}</p>`;
  }
  document.getElementById('resultsDisplay')?.classList.add('hidden');
}

function displayCountdown(state, election) {
  const waitingTarget = state === 'upcoming' ? new Date(election.startTime) : new Date(election.resultTime);
  const diff = waitingTarget - new Date();

  if (diff <= 0 && state !== 'results-ready') {
    refreshResultPage(election.id);
    return;
  }

  const totalSeconds = Math.max(0, Math.floor(diff / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  document.getElementById('countdownTimer').textContent =
    `${days.toString().padStart(2, '0')}d ${hours.toString().padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`;
  document.getElementById('resultWaiting').style.display = 'block';
  document.getElementById('resultsDisplay').classList.add('hidden');
  document.getElementById('resultUpdatedTime').textContent = '--';
  document.getElementById('resultWaitingMsg').innerHTML = state === 'upcoming'
    ? `<strong>Voting begins at:</strong><br>${formatDateTime(election.startTime)}`
    : `<strong>Results will be announced at:</strong><br>${formatDateTime(election.resultTime)}`;
}

function displayResults() {
  document.getElementById('resultWaiting').style.display = 'none';
  document.getElementById('resultsDisplay').classList.remove('hidden');

  const totalVotes = Object.values(currentElection.votes || {}).reduce(function (sum, count) {
    return sum + count;
  }, 0);

  const results = (currentElection.candidates || []).map(function (candidate) {
    const votes = currentElection.votes && typeof currentElection.votes[candidate.symbol] === 'number'
      ? currentElection.votes[candidate.symbol]
      : 0;
    const percentage = totalVotes > 0 ? ((votes / totalVotes) * 100).toFixed(2) : '0.00';

    return {
      name: candidate.name,
      symbol: candidate.symbol,
      votes: votes,
      percentage: percentage
    };
  }).sort(function (a, b) {
    return b.votes - a.votes || a.name.localeCompare(b.name);
  });

  const maxVotes = results.length ? results[0].votes : 0;
  const winners = results.filter(function (result) {
    return result.votes === maxVotes && maxVotes > 0;
  });

  document.getElementById('resultTotalVotes').textContent = String(totalVotes);
  document.getElementById('resultLeader').textContent = winners.length === 0
    ? 'No votes yet'
    : winners.length === 1
      ? winners[0].name
      : 'Tie';

  const resultsGrid = document.getElementById('resultsGrid');
  resultsGrid.innerHTML = '';

  results.forEach(function (result) {
    const isWinner = winners.some(function (winner) {
      return winner.symbol === result.symbol;
    });

    resultsGrid.appendChild(createResultCard(result, isWinner, totalVotes, winners.length > 1));
  });

  document.getElementById('resultUpdatedTime').textContent = formatDateTime(new Date().toISOString());
}

function createResultCard(result, isWinner, totalVotes, isTie) {
  const card = document.createElement('div');
  card.className = `result-card ${isWinner ? 'winner' : ''}`;

  const barWidthPercent = totalVotes > 0 ? (result.votes / totalVotes) * 100 : 0;
  const statusText = isWinner
    ? isTie ? 'Tied Lead' : 'Winner'
    : 'Candidate';

  card.innerHTML = `
    <div class="result-card-topline">
      <div class="result-symbol">${result.symbol}</div>
      <span class="result-status">${statusText}</span>
    </div>
    <div class="result-name">${result.name}</div>
    <div class="result-votes">Votes: <strong>${result.votes}</strong></div>
    <div class="result-percentage">${result.percentage}% of total</div>
    <div class="result-bar">
      <div class="result-bar-fill" style="width: ${barWidthPercent}%"></div>
    </div>
    ${isWinner ? `<span class="result-badge">${isTie ? 'Tie' : 'Winner'}</span>` : ''}
  `;

  return card;
}

function exitResults() {
  const currentUser = getCurrentUser();

  if (resultsTimer) {
    clearInterval(resultsTimer);
  }

  if (currentUser && currentUser.role === 'voter') {
    window.location.href = 'voter.html';
    return;
  }

  if (currentUser && currentUser.role === 'admin') {
    window.location.href = 'admin.html';
    return;
  }

  window.location.href = 'index.html';
}

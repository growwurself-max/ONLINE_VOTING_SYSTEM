// ========================================
// RECEIPT PAGE - SPECIFIC FUNCTIONS
// ========================================

document.addEventListener('DOMContentLoaded', function () {
  const currentUser = getCurrentUser();
  if (!currentUser || currentUser.role !== 'voter') {
    window.location.href = 'voter-login.html';
    return;
  }

  const electionId = extractElectionId(getQueryParam('election'));
  const receipt = getLastReceipt();

  if (!electionId) {
    renderReceiptError('Invalid receipt information.');
    return;
  }

  const election = getElectionById(electionId);
  if (!election) {
    renderReceiptError('Election not found.');
    return;
  }

  const hasReceiptForElection = receipt &&
    receipt.electionId === electionId &&
    receipt.voter === currentUser.username;

  if (!hasReceiptForElection && !hasUserVoted(election, currentUser.username)) {
    renderReceiptError('No submitted vote was found for this election.');
    return;
  }

  const voteTime = hasReceiptForElection ? formatDateTime(receipt.castAt) : 'Recorded previously';
  const receiptId = hasReceiptForElection ? receipt.receiptId : `R-${election.id}-ARCHIVED`;

  document.getElementById('receiptNumber').textContent = receiptId;
  document.getElementById('receiptVoter').textContent = currentUser.username;
  document.getElementById('receiptElection').textContent = election.name;
  document.getElementById('receiptElectionId').textContent = election.id;
  document.getElementById('receiptTime').textContent = voteTime;
});

function renderReceiptError(message) {
  const title = document.querySelector('.receipt-title');
  const messageBox = document.querySelector('.receipt-message');
  const actions = document.querySelector('.receipt-actions');

  if (title) {
    title.textContent = 'Receipt unavailable';
  }

  if (messageBox) {
    messageBox.textContent = message;
  }

  if (actions) {
    actions.innerHTML = '<button class="btn btn-secondary" onclick="exitReceipt()">Back to Dashboard</button>';
  }
}

function viewResults() {
  const electionId = extractElectionId(getQueryParam('election'));
  if (!electionId) {
    window.location.href = 'voter.html';
    return;
  }

  window.location.href = `result.html?election=${electionId}`;
}

function exitReceipt() {
  window.location.href = 'voter.html';
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || 'Network error');
  }
  return response.json();
}

function formatCurrency(value) {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 2
  }).format(value);
}

function buildLoanRow(loan) {
  const row = document.createElement('tr');
  row.innerHTML = `
    <td>${loan.borrower}</td>
    <td>${formatCurrency(loan.amount)}</td>
    <td>${loan.interestRate}%</td>
    <td>${loan.termMonths} mo</td>
    <td>${formatCurrency(loan.monthlyPayment)}</td>
    <td>${formatCurrency(loan.balance)}</td>
    <td>${loan.status}</td>
    <td class="loan-actions">
      <button data-id="${loan.id}" data-status="Completed">Complete</button>
      <button data-id="${loan.id}" data-status="Defaulted">Default</button>
    </td>
  `;
  return row;
}

async function refreshLoans() {
  const data = await fetchJson('/api/data');
  const body = document.getElementById('loan-table-body');
  body.innerHTML = '';
  data.loans.forEach((loan) => {
    const row = buildLoanRow(loan);
    body.appendChild(row);
  });
}

async function refreshAnalytics() {
  const analytics = await fetchJson('/api/analytics');
  document.getElementById('total-loans').textContent = analytics.totalLoans;
  document.getElementById('active-loans').textContent = analytics.activeLoans;
  document.getElementById('total-principal').textContent = formatCurrency(analytics.totalPrincipal);
  document.getElementById('chat-messages').textContent = analytics.chatMessages;
}

function renderChatMessages(messages) {
  const container = document.getElementById('chat-messages-list');
  container.innerHTML = '';
  if (!messages.length) {
    container.innerHTML = '<div class="chat-empty">No messages yet. Start the conversation.</div>';
    return;
  }
  messages.forEach((item) => {
    const messageCard = document.createElement('div');
    messageCard.className = 'chat-message';
    messageCard.innerHTML = `
      <div class="chat-meta">
        <span><strong>${item.user}</strong></span>
        <span>${new Date(item.timestamp).toLocaleString()}</span>
      </div>
      <p>${item.message}</p>
    `;
    container.appendChild(messageCard);
  });
}

async function refreshChat() {
  const messages = await fetchJson('/api/chat');
  renderChatMessages(messages);
}

async function refreshDashboard() {
  try {
    await Promise.all([refreshLoans(), refreshAnalytics(), refreshChat()]);
  } catch (error) {
    console.error(error);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const loanForm = document.getElementById('loan-form');
  const loanMessage = document.getElementById('loan-form-message');
  const chatForm = document.getElementById('chat-form');

  loanForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    loanMessage.textContent = '';
    const formData = new FormData(loanForm);
    const payload = {
      borrower: formData.get('borrower').trim(),
      amount: formData.get('amount'),
      interestRate: formData.get('interestRate'),
      termMonths: formData.get('termMonths')
    };

    try {
      await fetchJson('/api/loan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      loanForm.reset();
      loanMessage.textContent = 'Loan added successfully.';
      loanMessage.className = 'form-message success';
      await refreshDashboard();
    } catch (error) {
      loanMessage.textContent = error.message || 'Unable to add loan.';
      loanMessage.className = 'form-message error';
    }
  });

  document.getElementById('loan-table-body').addEventListener('click', async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const loanId = button.dataset.id;
    const status = button.dataset.status;
    try {
      await fetchJson(`/api/loan/${loanId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await refreshDashboard();
    } catch (error) {
      console.error(error);
    }
  });

  chatForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(chatForm);
    const message = formData.get('message').trim();
    if (!message) return;

    try {
      await fetchJson('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message })
      });
      chatForm.reset();
      await refreshDashboard();
    } catch (error) {
      console.error(error);
    }
  });

  refreshDashboard();
});

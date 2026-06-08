const express = require('express');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const ADMIN_EMAIL = 'ijoyijoshua269@gmail.com';
const ADMIN_PASSWORD = 'Pristen@123';

function initializeData() {
  if (!fs.existsSync(DATA_FILE)) {
    const initial = {
      loans: [],
      chat: []
    };
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
  }
}

function loadData() {
  initializeData();
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(raw);
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function calculateMonthlyPayment(amount, rate, termMonths) {
  const monthlyRate = rate / 100 / 12;
  if (monthlyRate === 0) {
    return amount / termMonths;
  }
  return (amount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -termMonths));
}

function requireAuth(req, res, next) {
  if (req.session && req.session.user === ADMIN_EMAIL) {
    return next();
  }
  return res.redirect('/?error=loginrequired');
}

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());
app.use(
  session({
    secret: 'pristen-secret-key-2026',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 2 * 60 * 60 * 1000 }
  })
);

app.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
    req.session.user = email;
    return res.redirect('/admin.html');
  }
  return res.redirect('/?error=invalid');
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

app.get('/admin.html', requireAuth, (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/api/data', requireAuth, (req, res) => {
  const data = loadData();
  res.json({ loans: data.loans, chat: data.chat });
});

app.get('/api/analytics', requireAuth, (req, res) => {
  const data = loadData();
  const loans = data.loans || [];
  const activeLoans = loans.filter((loan) => loan.status === 'Active');
  const completedLoans = loans.filter((loan) => loan.status === 'Completed');
  const totalPrincipal = loans.reduce((sum, loan) => sum + loan.amount, 0);
  const totalOutstanding = activeLoans.reduce((sum, loan) => sum + loan.balance, 0);
  const averageLoan = loans.length ? totalPrincipal / loans.length : 0;
  res.json({
    totalLoans: loans.length,
    totalPrincipal,
    totalOutstanding,
    activeLoans: activeLoans.length,
    completedLoans: completedLoans.length,
    averageLoan,
    chatMessages: (data.chat || []).length
  });
});

app.post('/api/loan', requireAuth, (req, res) => {
  const { borrower, amount, interestRate, termMonths } = req.body;
  const numericAmount = Number(amount);
  const numericRate = Number(interestRate);
  const numericTerm = Number(termMonths);

  if (!borrower || !numericAmount || numericAmount <= 0 || !numericTerm || numericTerm <= 0) {
    return res.status(400).json({ error: 'Invalid loan data.' });
  }

  const payment = calculateMonthlyPayment(numericAmount, numericRate, numericTerm);
  const newLoan = {
    id: uuidv4(),
    borrower,
    amount: numericAmount,
    interestRate: numericRate,
    termMonths: numericTerm,
    monthlyPayment: Number(payment.toFixed(2)),
    balance: numericAmount,
    status: 'Active',
    createdAt: new Date().toISOString()
  };

  const data = loadData();
  data.loans.unshift(newLoan);
  saveData(data);
  res.json(newLoan);
});

app.post('/api/loan/:id/status', requireAuth, (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const data = loadData();
  const loan = data.loans.find((item) => item.id === id);

  if (!loan) {
    return res.status(404).json({ error: 'Loan not found.' });
  }

  if (!['Active', 'Completed', 'Defaulted'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }

  loan.status = status;
  if (status === 'Completed') {
    loan.balance = 0;
  }
  saveData(data);
  res.json(loan);
});

app.get('/api/chat', requireAuth, (req, res) => {
  const data = loadData();
  res.json(data.chat || []);
});

app.post('/api/chat', requireAuth, (req, res) => {
  const { message } = req.body;
  if (!message || !message.trim()) {
    return res.status(400).json({ error: 'Message is required.' });
  }

  const data = loadData();
  const chatMessage = {
    id: uuidv4(),
    user: 'Admin',
    message: message.trim(),
    timestamp: new Date().toISOString()
  };

  data.chat.push(chatMessage);
  saveData(data);
  res.json(chatMessage);
});

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`Pristen Investments loan system running at http://localhost:${PORT}`);
});

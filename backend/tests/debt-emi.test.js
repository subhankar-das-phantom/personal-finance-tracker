const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
const path = require('path');
const http = require('http');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const app = require('../server');
const User = require('../models/user.model');
const Wallet = require('../models/wallet.model');
const Transaction = require('../models/transaction.model');
const Debt = require('../models/debt.model');
const DebtPayment = require('../models/debtPayment.model');

let server;
let baseUrl;
let testUserA;
let tokenA;
let testUserB;
let tokenB;
let walletA1;

const JWT_SECRET = process.env.JWT_SECRET || 'secret';

function createToken(userId) {
  return jwt.sign({ id: userId.toString() }, JWT_SECRET, { expiresIn: '1h' });
}

async function apiRequest(endpoint, { method = 'GET', body = null, token = null } = {}) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${baseUrl}${endpoint}`;
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : null,
  });

  let data;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  return { status: response.status, data };
}

describe('Centralized Debt & EMI Engine - Senior Test Suite', () => {
  before(async () => {
    // Start ephemeral server
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const port = server.address().port;
    baseUrl = `http://localhost:${port}`;

    // Create test user A
    const timestamp = Date.now();
    testUserA = await User.create({
      username: `test_debt_a_${timestamp}`,
      email: `debt_a_${timestamp}@example.com`,
      password: 'hashed_password_123',
    });
    tokenA = createToken(testUserA._id);

    // Create test user B (isolation)
    testUserB = await User.create({
      username: `test_debt_b_${timestamp}`,
      email: `debt_b_${timestamp}@example.com`,
      password: 'hashed_password_123',
    });
    tokenB = createToken(testUserB._id);

    // Create primary wallet for User A with 50,000 opening balance
    walletA1 = await Wallet.create({
      user: testUserA._id,
      name: 'Salary Wallet',
      openingBalance: 50000,
      currency: 'INR',
      isArchived: false,
    });
  });

  after(async () => {
    // Cleanup
    if (testUserA) {
      await Debt.deleteMany({ user: testUserA._id });
      await DebtPayment.deleteMany({ user: testUserA._id });
      await Transaction.deleteMany({ user: testUserA._id });
      await Wallet.deleteMany({ user: testUserA._id });
      await User.findByIdAndDelete(testUserA._id);
    }
    if (testUserB) {
      await Debt.deleteMany({ user: testUserB._id });
      await DebtPayment.deleteMany({ user: testUserB._id });
      await Transaction.deleteMany({ user: testUserB._id });
      await Wallet.deleteMany({ user: testUserB._id });
      await User.findByIdAndDelete(testUserB._id);
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  let createdEmiDebtId;
  let createdPersonalDebtId;

  it('1. Should create a Personal Borrowed Debt and verify denormalized aggregates', async () => {
    const res = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'Arun Kumar',
        title: 'Emergency Medical Advance',
        principalAmount: 15000,
        isEmi: false,
        walletId: walletA1._id.toString(),
        notes: 'Pay back in 2 months',
      },
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.principalAmount, 15000);
    assert.strictEqual(res.data.totalPayable, 15000);
    assert.strictEqual(res.data.totalPaid, 0);
    assert.strictEqual(res.data.remainingAmount, 15000);
    assert.strictEqual(res.data.status, 'active');
    assert.strictEqual(res.data.counterparty, 'Arun Kumar');

    createdPersonalDebtId = res.data._id;
  });

  it('2. Should create a Structured Reducing-Balance EMI Loan with auto-computed EMI', async () => {
    // 120,000 principal at 12% annual rate for 12 months
    const res = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'emi',
        counterparty: 'HDFC Bank',
        title: 'MacBook Pro Financing',
        principalAmount: 120000,
        isEmi: true,
        interestRate: 12,
        interestType: 'reducing_balance',
        tenureMonths: 12,
        billingDay: 5,
        walletId: walletA1._id.toString(),
      },
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.isEmi, true);
    assert.strictEqual(res.data.tenureMonths, 12);
    // Calculated reducing EMI for 120,000 at 12% 12 months is approx 10661.85
    assert.ok(res.data.emiAmount > 10500 && res.data.emiAmount < 10800);
    assert.strictEqual(res.data.remainingAmount, res.data.totalPayable);

    createdEmiDebtId = res.data._id;
  });

  it('3. Should create a Lent Asset Debt linked to wallet and verify immediate ledger deduction', async () => {
    // User lends 5,000 to Friend with linkInitialTransaction: true
    const res = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'lent',
        categoryType: 'personal',
        counterparty: 'Rohan Sharma',
        title: 'Trip Expense Share',
        principalAmount: 5000,
        walletId: walletA1._id.toString(),
        linkInitialTransaction: true,
      },
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.type, 'lent');

    // Verify wallet ledger decreased from 50,000 to 45,000
    const walletRes = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    assert.strictEqual(walletRes.status, 200);
    assert.strictEqual(walletRes.data.balance, 45000);
  });

  it('4. Single-pass $facet aggregation summary must calculate all metrics in 1 query', async () => {
    const res = await apiRequest('/api/debts/summary', { token: tokenA });
    assert.strictEqual(res.status, 200);

    const summary = res.data;
    assert.ok(summary.borrowed);
    assert.ok(summary.lent);
    assert.strictEqual(summary.borrowed.count, 2);
    assert.strictEqual(summary.lent.count, 1);
    assert.strictEqual(summary.lent.totalRemaining, 5000);
    assert.ok(summary.monthlyEmiCommitment > 0);
    assert.strictEqual(summary.activeEmiCount, 1);
  });

  it('5. Should record manual EMI payment with atomic wallet deduction and schedule advance', async () => {
    const paymentAmount = 10661.85;

    // Record payment against MacBook Pro EMI from Salary Wallet
    const res = await apiRequest(`/api/debts/${createdEmiDebtId}/payments`, {
      method: 'POST',
      token: tokenA,
      body: {
        amount: paymentAmount,
        walletId: walletA1._id.toString(),
        notes: 'Month 1 installment',
        idempotencyKey: 'inst-1-unique-key',
      },
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.debt.totalPaid, paymentAmount);
    assert.strictEqual(res.data.debt.installmentsPaid, 1);

    // Verify wallet balance decreased by paymentAmount (45,000 - 10661.85 = 34338.15)
    const walletRes = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    assert.strictEqual(walletRes.data.balance, 34338.15);
  });

  it('6. Idempotency key must prevent duplicate payment entries on retry', async () => {
    const res = await apiRequest(`/api/debts/${createdEmiDebtId}/payments`, {
      method: 'POST',
      token: tokenA,
      body: {
        amount: 10661.85,
        walletId: walletA1._id.toString(),
        idempotencyKey: 'inst-1-unique-key', // Reusing same key
      },
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.data.message.includes('idempotent'));

    // Wallet balance must NOT be double-debited
    const walletRes = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    assert.strictEqual(walletRes.data.balance, 34338.15);
  });

  it('7. Amortization engine should project full month-by-month schedule on-the-fly', async () => {
    const res = await apiRequest(`/api/debts/${createdEmiDebtId}/schedule`, { token: tokenA });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.schedule.length, 12);

    const firstMonth = res.data.schedule[0];
    assert.strictEqual(firstMonth.installmentNumber, 1);
    assert.strictEqual(firstMonth.isPaid, true);
    assert.ok(firstMonth.actualPayment);
  });

  it('8. Multi-tenant isolation: User B must NOT access User A debts or post payments', async () => {
    // User B tries to view User A's debt
    const getRes = await apiRequest(`/api/debts/${createdEmiDebtId}`, { token: tokenB });
    assert.strictEqual(getRes.status, 404);

    // User B tries to pay User A's debt
    const payRes = await apiRequest(`/api/debts/${createdEmiDebtId}/payments`, {
      method: 'POST',
      token: tokenB,
      body: { amount: 500 },
    });
    assert.strictEqual(payRes.status, 404);
  });

  it('9. Reverting payment must restore debt balance and wallet ledger transaction', async () => {
    // Fetch debt details to get payment ID
    const debtDetails = await apiRequest(`/api/debts/${createdEmiDebtId}`, { token: tokenA });
    const payment = debtDetails.data.payments[0];
    assert.ok(payment);

    // Delete payment
    const delRes = await apiRequest(`/api/debts/${createdEmiDebtId}/payments/${payment._id}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.strictEqual(delRes.status, 200);
    assert.strictEqual(delRes.data.debt.totalPaid, 0);

    // Verify wallet balance restored back to 45,000
    const walletRes = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    assert.strictEqual(walletRes.data.balance, 45000);
  });

  it('10. Gold Loan Scenario: interest-only loan creation & payment preserves principal and advances dueDate', async () => {
    // User A takes a Gold Loan of 200,000 at 9% annual interest with billing day 10
    const createRes = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'gold_loan',
        repaymentType: 'interest_only',
        counterparty: 'Muthoot Finance',
        title: 'Gold Sovereign Jewellery Pledge',
        principalAmount: 200000,
        interestRate: 9, // 9% per year = 0.75% per month = 1,500/mo interest
        billingDay: 10,
        walletId: walletA1._id.toString(),
      },
    });

    assert.strictEqual(createRes.status, 201);
    assert.strictEqual(createRes.data.categoryType, 'gold_loan');
    assert.strictEqual(createRes.data.repaymentType, 'interest_only');
    assert.strictEqual(createRes.data.principalAmount, 200000);
    assert.strictEqual(createRes.data.totalPayable, 200000);
    assert.strictEqual(createRes.data.remainingAmount, 200000);
    assert.strictEqual(createRes.data.totalPaid, 0);
    assert.strictEqual(createRes.data.emiAmount, 1500); // 200000 * 0.09 / 12 = 1500
    assert.ok(createRes.data.dueDate);

    const goldLoanId = createRes.data._id;
    const initialDueDate = new Date(createRes.data.dueDate);

    // Initial wallet balance before interest payment
    const walletBefore = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    const balanceBefore = walletBefore.data.balance;

    // Record an interest-only payment of 1,500
    const payRes = await apiRequest(`/api/debts/${goldLoanId}/payments`, {
      method: 'POST',
      token: tokenA,
      body: {
        amount: 1500,
        paymentType: 'interest_only',
        walletId: walletA1._id.toString(),
        notes: 'Monthly interest payment',
      },
    });

    assert.strictEqual(payRes.status, 201);
    assert.strictEqual(payRes.data.debt.totalPaid, 1500);
    // Principal remaining MUST remain exactly 200000!
    assert.strictEqual(payRes.data.debt.remainingAmount, 200000);
    assert.strictEqual(payRes.data.debt.installmentsPaid, 1);
    assert.strictEqual(payRes.data.payment.paymentType, 'interest_only');
    assert.strictEqual(payRes.data.payment.principalComponent, 0);
    assert.strictEqual(payRes.data.payment.interestComponent, 1500);

    // Verify next dueDate has advanced by 1 month
    const updatedDueDate = new Date(payRes.data.debt.dueDate);
    assert.ok(updatedDueDate.getTime() > initialDueDate.getTime());
    assert.strictEqual(updatedDueDate.getDate(), 10);

    // Verify wallet deducted 1,500
    const walletAfter = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    assert.strictEqual(walletAfter.data.balance, balanceBefore - 1500);

    // Verify linked transaction has category 'Loan Interest'
    const txId = payRes.data.payment.transaction;
    assert.ok(txId);
    const txRes = await Transaction.findById(txId);
    assert.strictEqual(txRes.category, 'Loan Interest');
    assert.strictEqual(txRes.amount, 1500);

    // Verify deleting interest payment reverts totalPaid without altering principal
    const delRes = await apiRequest(`/api/debts/${goldLoanId}/payments/${payRes.data.payment._id}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.strictEqual(delRes.status, 200);
    assert.strictEqual(delRes.data.debt.totalPaid, 0);
    assert.strictEqual(delRes.data.debt.remainingAmount, 200000);
  });

  it('11. Pre-existing Loan Scenario: initializes starting balance and suppresses disbursement', async () => {
    const walletBefore = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    const balanceBefore = walletBefore.data.balance;

    // Ongoing loan: 100,000 principal where 40,000 was already paid in the past
    // linkInitialTransaction: true should be safely ignored (cannot disburse old loan today)
    const resA = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'State Bank of India',
        title: 'Home Renovation Pre-existing Loan',
        principalAmount: 100000,
        isPreexisting: true,
        alreadyPaidAmount: 40000,
        linkInitialTransaction: true,
        walletId: walletA1._id.toString(),
      },
    });

    assert.strictEqual(resA.status, 201);
    assert.strictEqual(resA.data.isPreexisting, true);
    assert.strictEqual(resA.data.principalAmount, 100000);
    assert.strictEqual(resA.data.alreadyPaidAmount, 40000);
    assert.strictEqual(resA.data.totalPaid, 40000);
    assert.strictEqual(resA.data.remainingAmount, 60000);
    assert.strictEqual(resA.data.status, 'active');

    // Wallet balance must NOT have received 100,000 disbursement!
    const walletAfter = await apiRequest(`/api/wallets/${walletA1._id}`, { token: tokenA });
    assert.strictEqual(walletAfter.data.balance, balanceBefore);

    // Also verify pre-existing loan created with remainingAmount directly
    const resB = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'Axis Bank',
        title: 'Used Vehicle Loan Balance',
        principalAmount: 50000,
        isPreexisting: true,
        remainingAmount: 15000,
        linkInitialTransaction: true,
      },
    });

    assert.strictEqual(resB.status, 201);
    assert.strictEqual(resB.data.isPreexisting, true);
    assert.strictEqual(resB.data.remainingAmount, 15000);
    assert.strictEqual(resB.data.totalPaid, 35000);
    assert.strictEqual(resB.data.alreadyPaidAmount, 35000);
  });

  it('12. Unknown Interest Rate % Scenario: direct monthly EMI computation', async () => {
    // 12a. Direct EMI with known tenure (e.g. 5,000/mo for 6 months = 30,000 payable)
    const resWithTenure = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'emi',
        counterparty: 'Bajaj Finserv',
        title: 'Smart TV Direct EMI',
        principalAmount: 30000,
        isEmi: true,
        interestRate: 0,
        emiAmount: 5000,
        tenureMonths: 6,
      },
    });

    assert.strictEqual(resWithTenure.status, 201);
    assert.strictEqual(resWithTenure.data.emiAmount, 5000);
    assert.strictEqual(resWithTenure.data.tenureMonths, 6);
    assert.strictEqual(resWithTenure.data.totalPayable, 30000);
    assert.strictEqual(resWithTenure.data.remainingAmount, 30000);

    // 12b. Direct EMI without known tenure (tenure not known -> totalPayable = principalAmount)
    const resNoTenure = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'emi',
        counterparty: 'Retail Merchant',
        title: 'Flex Appliance Installments',
        principalAmount: 25000,
        isEmi: true,
        emiAmount: 2500,
      },
    });

    assert.strictEqual(resNoTenure.status, 201);
    assert.strictEqual(resNoTenure.data.emiAmount, 2500);
    assert.strictEqual(resNoTenure.data.totalPayable, 25000);
    assert.strictEqual(resNoTenure.data.remainingAmount, 25000);
  });

  it('13. Open-Ended Loan Scenario: handles null dueDate safely in summary aggregation', async () => {
    // Create an open-ended personal loan with explicit null dueDate
    const openRes = await apiRequest('/api/debts', {
      method: 'POST',
      token: tokenA,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        repaymentType: 'flexible',
        counterparty: 'Uncle Ramesh',
        title: 'Open Family Emergency Assistance',
        principalAmount: 75000,
        dueDate: null,
        isEmi: false,
      },
    });

    assert.strictEqual(openRes.status, 201);
    assert.strictEqual(openRes.data.dueDate, null);
    assert.strictEqual(openRes.data.remainingAmount, 75000);
    assert.strictEqual(openRes.data.status, 'active');

    // Query summary aggregation ($facet pipeline)
    const summaryRes = await apiRequest('/api/debts/summary', { token: tokenA });
    assert.strictEqual(summaryRes.status, 200);

    const summary = summaryRes.data;
    assert.ok(summary.borrowed);
    // Ensure open-ended loan is included in borrowed total remaining without crashing
    assert.ok(summary.borrowed.totalRemaining >= 75000);

    // Open-ended loan with null dueDate must NOT appear in overdue list or upcoming dues
    const isOverdue = summary.upcomingDues.some((d) => d.title === 'Open Family Emergency Assistance');
    assert.strictEqual(isOverdue, false);
  });
});

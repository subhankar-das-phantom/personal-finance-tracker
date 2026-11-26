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
const Transfer = require('../models/transfer.model');
const Debt = require('../models/debt.model');
const DebtPayment = require('../models/debtPayment.model');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

let server;
let baseUrl;
const createdUserIds = [];

function createToken(userId) {
  return jwt.sign({ id: userId.toString() }, JWT_SECRET, { expiresIn: '1h' });
}

async function createIsolatedUser(prefix) {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const user = await User.create({
    username: `${prefix}_${unique}`,
    email: `${prefix}_${unique}@example.com`,
    password: 'hashed_password_123',
    currency: { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  });
  createdUserIds.push(user._id);
  return { user, token: createToken(user._id) };
}

async function apiRequest(endpoint, { method = 'GET', body = null, token = null } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : null,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  return { status: response.status, data };
}

describe('Concurrency & Race Condition Diagnostic Suite', { concurrency: 1 }, () => {
  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.ATLAS_URI, { serverSelectionTimeoutMS: 15000 });
    } else if (mongoose.connection.readyState === 2) {
      await mongoose.connection.asPromise();
    }

    // Ensure unique partial indexes exist on DebtPayment & Transfer before racing idempotencyKeys
    await Promise.all([DebtPayment.createIndexes(), Transfer.createIndexes()]);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    try {
      if (createdUserIds.length > 0) {
        await DebtPayment.deleteMany({ user: { $in: createdUserIds } });
        await Debt.deleteMany({ user: { $in: createdUserIds } });
        await Transaction.deleteMany({ user: { $in: createdUserIds } });
        await Transfer.deleteMany({ user: { $in: createdUserIds } });
        await Wallet.deleteMany({ user: { $in: createdUserIds } });
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
      }
      await mongoose.disconnect();
    }
  });

  it('Race 1: Concurrent POST /api/debts/:id/payments WITHOUT idempotencyKey (Overpayment & Lost-Update Race)', async () => {
    const { user, token } = await createIsolatedUser('race1');
    const wallet = await Wallet.create({
      user: user._id,
      name: 'Race1 Wallet',
      openingBalance: 50000,
      currency: 'INR',
      isArchived: false,
    });

    const createDebtRes = await apiRequest('/api/debts', {
      method: 'POST',
      token,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'Race1 Lender',
        title: 'Race1 Concurrent Overpayment',
        principalAmount: 10000,
        walletId: wallet._id.toString(),
      },
    });
    assert.strictEqual(createDebtRes.status, 201);
    const debtId = createDebtRes.data._id;

    // Fire 4 concurrent payments of 6,000 each (24,000 total attempted on a 10,000 debt)
    const responses = await Promise.all(
      Array.from({ length: 4 }, () =>
        apiRequest(`/api/debts/${debtId}/payments`, {
          method: 'POST',
          token,
          body: { amount: 6000, walletId: wallet._id.toString() },
        })
      )
    );

    const statuses = responses.map((r) => r.status);
    const freshDebt = await Debt.findById(debtId).lean();
    const payments = await DebtPayment.find({ debt: debtId }).lean();
    const txs = await Transaction.find({ user: user._id, wallet: wallet._id }).lean();
    const walletRes = await apiRequest(`/api/wallets/${wallet._id}`, { token });

    const sumOfPayments = round2(payments.reduce((acc, p) => acc + p.amount, 0));
    const walletDeduction = round2(50000 - walletRes.data.balance);

    console.log(
      `[Race 1 Diagnostics] statuses=${JSON.stringify(statuses)}, paymentsCount=${payments.length}, ` +
        `sumOfPayments=${sumOfPayments}, debt.totalPaid=${freshDebt.totalPaid}, ` +
        `debt.remainingAmount=${freshDebt.remainingAmount}, debt.installmentsPaid=${freshDebt.installmentsPaid}, ` +
        `txCount=${txs.length}, walletDeduction=${walletDeduction}`
    );

    // Financial safety invariants:
    assert.ok(
      sumOfPayments <= 10000,
      `OVERPAYMENT RACE HIT: sumOfPayments=${sumOfPayments} exceeds debt principal 10000 (paymentsCount=${payments.length}, statuses=${JSON.stringify(statuses)})`
    );
    assert.strictEqual(
      freshDebt.totalPaid,
      sumOfPayments,
      `LOST-UPDATE RACE HIT: debt.totalPaid=${freshDebt.totalPaid} !== sumOfPayments=${sumOfPayments}`
    );
    assert.ok(
      freshDebt.remainingAmount >= 0,
      `NEGATIVE REMAINING AMOUNT: ${freshDebt.remainingAmount}`
    );
    assert.strictEqual(
      freshDebt.remainingAmount,
      round2(freshDebt.totalPayable - sumOfPayments),
      `REMAINING MISMATCH: debt.remainingAmount=${freshDebt.remainingAmount} !== totalPayable(${freshDebt.totalPayable}) - sumOfPayments(${sumOfPayments})`
    );
    assert.strictEqual(
      walletDeduction,
      freshDebt.totalPaid,
      `LEDGER DRIFT: walletDeduction=${walletDeduction} !== debt.totalPaid=${freshDebt.totalPaid}`
    );
  });

  it('Race 2: Concurrent POST /api/debts/:id/payments WITH SAME idempotencyKey (Check-Then-Act Orphan Transaction Race)', async () => {
    const { user, token } = await createIsolatedUser('race2');
    const wallet = await Wallet.create({
      user: user._id,
      name: 'Race2 Wallet',
      openingBalance: 50000,
      currency: 'INR',
      isArchived: false,
    });

    const createDebtRes = await apiRequest('/api/debts', {
      method: 'POST',
      token,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'Race2 Lender',
        title: 'Race2 Idempotency',
        principalAmount: 20000,
        walletId: wallet._id.toString(),
      },
    });
    assert.strictEqual(createDebtRes.status, 201);
    const debtId = createDebtRes.data._id;

    // Fire 5 concurrent payments with identical idempotencyKey
    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        apiRequest(`/api/debts/${debtId}/payments`, {
          method: 'POST',
          token,
          body: {
            amount: 2000,
            walletId: wallet._id.toString(),
            idempotencyKey: 'race-idem-key-1',
          },
        })
      )
    );

    const statuses = responses.map((r) => r.status);
    const status500Count = statuses.filter((s) => s === 500).length;
    const freshDebt = await Debt.findById(debtId).lean();
    const payments = await DebtPayment.find({ debt: debtId }).lean();
    const txs = await Transaction.find({ user: user._id, wallet: wallet._id }).lean();
    const walletRes = await apiRequest(`/api/wallets/${wallet._id}`, { token });

    console.log(
      `[Race 2 Diagnostics] statuses=${JSON.stringify(statuses)}, status500Count=${status500Count}, ` +
        `paymentsCount=${payments.length}, txCount=${txs.length}, ` +
        `walletBalance=${walletRes.data.balance}, debt.totalPaid=${freshDebt.totalPaid}`
    );

    assert.strictEqual(
      status500Count,
      0,
      `IDEMPOTENCY 500 RACE HIT: ${status500Count} requests failed with HTTP 500 (statuses=${JSON.stringify(statuses)})`
    );
    assert.strictEqual(
      payments.length,
      1,
      `DUPLICATE PAYMENT RACE HIT: expected 1 DebtPayment, found ${payments.length}`
    );
    assert.strictEqual(
      txs.length,
      1,
      `ORPHAN TRANSACTION RACE HIT: expected 1 Transaction, found ${txs.length} (walletBalance=${walletRes.data.balance})`
    );
    assert.strictEqual(
      walletRes.data.balance,
      48000,
      `WALLET DOUBLE-DEBIT RACE HIT: expected balance 48000, got ${walletRes.data.balance}`
    );
  });

  it('Race 3: Concurrent DELETE /api/debts/:id/payments/:paymentId (Double-Revert Race)', async () => {
    const { user, token } = await createIsolatedUser('race3');
    const wallet = await Wallet.create({
      user: user._id,
      name: 'Race3 Wallet',
      openingBalance: 50000,
      currency: 'INR',
      isArchived: false,
    });

    const createDebtRes = await apiRequest('/api/debts', {
      method: 'POST',
      token,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'Race3 Lender',
        title: 'Race3 Double Revert',
        principalAmount: 10000,
        walletId: wallet._id.toString(),
      },
    });
    assert.strictEqual(createDebtRes.status, 201);
    const debtId = createDebtRes.data._id;

    // Record 2 sequential payments of 1,000 each
    const p1 = await apiRequest(`/api/debts/${debtId}/payments`, {
      method: 'POST',
      token,
      body: { amount: 1000, walletId: wallet._id.toString() },
    });
    const p2 = await apiRequest(`/api/debts/${debtId}/payments`, {
      method: 'POST',
      token,
      body: { amount: 1000, walletId: wallet._id.toString() },
    });
    assert.strictEqual(p1.status, 201);
    assert.strictEqual(p2.status, 201);
    const targetPaymentId = p1.data.payment._id;

    // Fire 3 concurrent DELETE requests targeting the SAME paymentId
    const responses = await Promise.all(
      Array.from({ length: 3 }, () =>
        apiRequest(`/api/debts/${debtId}/payments/${targetPaymentId}`, {
          method: 'DELETE',
          token,
        })
      )
    );

    const statuses = responses.map((r) => r.status);
    const status200Count = statuses.filter((s) => s === 200).length;
    const status404Count = statuses.filter((s) => s === 404).length;

    const freshDebt = await Debt.findById(debtId).lean();
    const remainingPayments = await DebtPayment.find({ debt: debtId }).lean();
    const txs = await Transaction.find({ user: user._id, wallet: wallet._id }).lean();
    const walletRes = await apiRequest(`/api/wallets/${wallet._id}`, { token });

    console.log(
      `[Race 3 Diagnostics] statuses=${JSON.stringify(statuses)}, debt.totalPaid=${freshDebt.totalPaid}, ` +
        `debt.remainingAmount=${freshDebt.remainingAmount}, debt.installmentsPaid=${freshDebt.installmentsPaid}, ` +
        `remainingPayments=${remainingPayments.length}, txCount=${txs.length}, walletBalance=${walletRes.data.balance}`
    );

    assert.strictEqual(
      status200Count,
      1,
      `DOUBLE-REVERT RACE HIT: expected 1 HTTP 200, got ${status200Count} (statuses=${JSON.stringify(statuses)})`
    );
    assert.strictEqual(
      status404Count,
      2,
      `EXPECTED 2x HTTP 404, got statuses=${JSON.stringify(statuses)}`
    );
    assert.strictEqual(
      freshDebt.totalPaid,
      1000,
      `DOUBLE-REVERT CORRUPTION: expected debt.totalPaid=1000, got ${freshDebt.totalPaid}`
    );
    assert.strictEqual(
      freshDebt.remainingAmount,
      9000,
      `DOUBLE-REVERT CORRUPTION: expected debt.remainingAmount=9000, got ${freshDebt.remainingAmount}`
    );
    assert.strictEqual(
      freshDebt.installmentsPaid,
      1,
      `DOUBLE-REVERT CORRUPTION: expected debt.installmentsPaid=1, got ${freshDebt.installmentsPaid}`
    );
  });

  it('Race 4: Concurrent DELETE /api/debts/:id + POST /api/debts/:id/payments (Delete-During-Payment Orphan Race)', async () => {
    const { user, token } = await createIsolatedUser('race4');
    const wallet = await Wallet.create({
      user: user._id,
      name: 'Race4 Wallet',
      openingBalance: 50000,
      currency: 'INR',
      isArchived: false,
    });

    const createDebtRes = await apiRequest('/api/debts', {
      method: 'POST',
      token,
      body: {
        type: 'borrowed',
        categoryType: 'personal',
        counterparty: 'Race4 Lender',
        title: 'Race4 Delete During Payment',
        principalAmount: 10000,
        walletId: wallet._id.toString(),
      },
    });
    assert.strictEqual(createDebtRes.status, 201);
    const debtId = createDebtRes.data._id;

    // Fire DELETE debt concurrently with POST payment (and another concurrent POST payment to widen overlap window)
    const [delRes, payRes1, payRes2] = await Promise.all([
      apiRequest(`/api/debts/${debtId}`, { method: 'DELETE', token }),
      apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token,
        body: { amount: 2000, walletId: wallet._id.toString() },
      }),
      apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token,
        body: { amount: 2000, walletId: wallet._id.toString() },
      }),
    ]);

    const freshDebt = await Debt.findById(debtId).lean();
    const orphanPayments = await DebtPayment.find({ debt: debtId }).lean();
    const orphanTxs = await Transaction.find({ user: user._id, wallet: wallet._id }).lean();
    const walletRes = await apiRequest(`/api/wallets/${wallet._id}`, { token });

    console.log(
      `[Race 4 Diagnostics] statuses=[del:${delRes.status}, pay1:${payRes1.status}, pay2:${payRes2.status}], ` +
        `debtExists=${Boolean(freshDebt)}, orphanPayments=${orphanPayments.length}, ` +
        `orphanTxs=${orphanTxs.length}, walletBalance=${walletRes.data.balance}`
    );

    assert.strictEqual(freshDebt, null, 'Debt should be deleted');
    assert.strictEqual(
      orphanPayments.length,
      0,
      `ORPHAN DEBT PAYMENT RACE HIT: ${orphanPayments.length} DebtPayment(s) remained after debt deletion`
    );
    assert.strictEqual(
      orphanTxs.length,
      0,
      `ORPHAN WALLET TRANSACTION RACE HIT: ${orphanTxs.length} Transaction(s) remained after debt deletion (walletBalance=${walletRes.data.balance})`
    );
  });

  it('Race 5: Concurrent POST /api/transfers with SAME idempotencyKey (Comparison Check)', async () => {
    const { user, token } = await createIsolatedUser('race5');
    const [walletFrom, walletTo] = await Promise.all([
      Wallet.create({
        user: user._id,
        name: 'Race5 Source',
        openingBalance: 50000,
        currency: 'INR',
        isArchived: false,
      }),
      Wallet.create({
        user: user._id,
        name: 'Race5 Dest',
        openingBalance: 10000,
        currency: 'INR',
        isArchived: false,
      }),
    ]);

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        apiRequest('/api/transfers', {
          method: 'POST',
          token,
          body: {
            fromWalletId: walletFrom._id.toString(),
            toWalletId: walletTo._id.toString(),
            amount: 3000,
            description: 'Concurrent transfer test',
            idempotencyKey: 'race-transfer-idem-1',
          },
        })
      )
    );

    const statuses = responses.map((r) => r.status);
    const status500Count = statuses.filter((s) => s === 500).length;
    const transfers = await Transfer.find({ user: user._id }).lean();
    const [fromRes, toRes] = await Promise.all([
      apiRequest(`/api/wallets/${walletFrom._id}`, { token }),
      apiRequest(`/api/wallets/${walletTo._id}`, { token }),
    ]);

    console.log(
      `[Race 5 Diagnostics] statuses=${JSON.stringify(statuses)}, status500Count=${status500Count}, ` +
        `transferCount=${transfers.length}, fromBalance=${fromRes.data.balance}, toBalance=${toRes.data.balance}`
    );

    assert.strictEqual(
      status500Count,
      0,
      `Expected 0 HTTP 500s, got ${status500Count} (statuses=${JSON.stringify(statuses)})`
    );
    assert.strictEqual(
      transfers.length,
      1,
      `Expected 1 Transfer created, found ${transfers.length}`
    );
    assert.strictEqual(fromRes.data.balance, 47000);
    assert.strictEqual(toRes.data.balance, 13000);
  });
});

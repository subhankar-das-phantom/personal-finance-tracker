const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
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

async function createTestUser(prefix) {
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

// Deterministic 50/50 cohort bucketing helper for A/B testing
function assignAmortizationCohort(userId) {
  const hash = crypto.createHash('sha256').update(String(userId)).digest();
  const bucket = hash[0] % 2; // 0 -> Variant A, 1 -> Variant B
  return bucket === 0
    ? { cohort: 'A', interestType: 'reducing_balance' }
    : { cohort: 'B', interestType: 'flat' };
}

describe('Debt & EMI Engine - Unit & A/B Test Suite', { concurrency: 1 }, () => {
  let primaryUser;
  let primaryToken;
  let secondaryUser;
  let secondaryToken;
  let activeWallet;
  let archivedWallet;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(process.env.ATLAS_URI, { serverSelectionTimeoutMS: 15000 });
    } else if (mongoose.connection.readyState === 2) {
      await mongoose.connection.asPromise();
    }

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const u1 = await createTestUser('debt_unit_a');
    primaryUser = u1.user;
    primaryToken = u1.token;

    const u2 = await createTestUser('debt_unit_b');
    secondaryUser = u2.user;
    secondaryToken = u2.token;

    activeWallet = await Wallet.create({
      user: primaryUser._id,
      name: 'Primary Checking',
      openingBalance: 100000,
      currency: 'INR',
      isArchived: false,
    });

    archivedWallet = await Wallet.create({
      user: primaryUser._id,
      name: 'Old Closed Account',
      openingBalance: 5000,
      currency: 'INR',
      isArchived: true,
    });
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

  // ─────────────────────────────────────────────────────────────
  // PART A: UNIT TESTS
  // ─────────────────────────────────────────────────────────────
  describe('A. Unit Tests - Validation, Filtering, Schedule, Payments, Update, Delete', () => {
    it('A1. POST /api/debts rejects invalid type, missing counterparty/title, non-positive principal, and bad wallets', async () => {
      const baseValid = {
        type: 'borrowed',
        counterparty: 'Test Bank',
        title: 'Test Loan',
        principalAmount: 10000,
      };

      // Invalid type
      const resInvalidType = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...baseValid, type: 'invalid_type' },
      });
      assert.strictEqual(resInvalidType.status, 400);

      // Missing counterparty
      const resNoCounterparty = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...baseValid, counterparty: '   ' },
      });
      assert.strictEqual(resNoCounterparty.status, 400);

      // Missing title
      const resNoTitle = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...baseValid, title: '' },
      });
      assert.strictEqual(resNoTitle.status, 400);

      // Non-positive principalAmount (0 and negative)
      for (const badPrincipal of [0, -500, 'not-a-number']) {
        const resBadPrincipal = await apiRequest('/api/debts', {
          method: 'POST',
          token: primaryToken,
          body: { ...baseValid, principalAmount: badPrincipal },
        });
        assert.strictEqual(resBadPrincipal.status, 400);
      }

      // Invalid walletId format
      const resInvalidWallet = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...baseValid, walletId: 'not-a-valid-object-id' },
      });
      assert.strictEqual(resInvalidWallet.status, 400);

      // Non-existent walletId
      const nonExistentWalletId = new mongoose.Types.ObjectId().toString();
      const resMissingWallet = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...baseValid, walletId: nonExistentWalletId },
      });
      assert.strictEqual(resMissingWallet.status, 404);

      // Archived walletId
      const resArchivedWallet = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...baseValid, walletId: archivedWallet._id.toString() },
      });
      assert.strictEqual(resArchivedWallet.status, 400);
    });

    it('A2. GET /api/debts supports filters, sorting, and pagination', async () => {
      const { user: filterUser, token: filterToken } = await createTestUser('debt_filter');

      // Seed 5 distinct debts for filterUser
      const seedSpecs = [
        {
          type: 'borrowed',
          categoryType: 'emi',
          repaymentType: 'emi',
          isEmi: true,
          counterparty: 'Alpha Bank',
          title: 'Laptop EMI',
          principalAmount: 50000,
          dueDate: new Date(2026, 5, 10, 12, 0, 0),
        },
        {
          type: 'borrowed',
          categoryType: 'gold_loan',
          repaymentType: 'interest_only',
          isEmi: false,
          counterparty: 'Muthoot Gold',
          title: 'Sovereign Pledge',
          principalAmount: 120000,
          dueDate: new Date(2026, 4, 15, 12, 0, 0),
        },
        {
          type: 'lent',
          categoryType: 'personal',
          repaymentType: 'flexible',
          isEmi: false,
          counterparty: 'Vikram Singh',
          title: 'Travel Advance',
          principalAmount: 15000,
          dueDate: new Date(2026, 6, 1, 12, 0, 0),
        },
        {
          type: 'borrowed',
          categoryType: 'business',
          repaymentType: 'emi',
          isEmi: true,
          counterparty: 'Beta Capital',
          title: 'Office Equipment',
          principalAmount: 80000,
          dueDate: new Date(2026, 3, 20, 12, 0, 0),
        },
        {
          type: 'lent',
          categoryType: 'personal',
          repaymentType: 'flexible',
          isEmi: false,
          counterparty: 'Priya Nair',
          title: 'Settled Rent Split',
          principalAmount: 10000,
          isPreexisting: true,
          alreadyPaidAmount: 10000,
          dueDate: new Date(2026, 2, 5, 12, 0, 0),
        },
      ];

      for (const spec of seedSpecs) {
        const res = await apiRequest('/api/debts', {
          method: 'POST',
          token: filterToken,
          body: spec,
        });
        assert.strictEqual(res.status, 201);
      }

      // Filter by type
      const lentRes = await apiRequest('/api/debts?type=lent', { token: filterToken });
      assert.strictEqual(lentRes.status, 200);
      assert.strictEqual(lentRes.data.length, 2);
      assert.ok(lentRes.data.every((d) => d.type === 'lent'));

      // Filter by categoryType
      const goldRes = await apiRequest('/api/debts?categoryType=gold_loan', { token: filterToken });
      assert.strictEqual(goldRes.status, 200);
      assert.strictEqual(goldRes.data.length, 1);
      assert.strictEqual(goldRes.data[0].counterparty, 'Muthoot Gold');

      // Filter by repaymentType
      const ioRes = await apiRequest('/api/debts?repaymentType=interest_only', { token: filterToken });
      assert.strictEqual(ioRes.status, 200);
      assert.strictEqual(ioRes.data.length, 1);

      // Filter by status
      const settledRes = await apiRequest('/api/debts?status=settled', { token: filterToken });
      assert.strictEqual(settledRes.status, 200);
      assert.strictEqual(settledRes.data.length, 1);
      assert.strictEqual(settledRes.data[0].title, 'Settled Rent Split');

      const activeRes = await apiRequest('/api/debts?status=active', { token: filterToken });
      assert.strictEqual(activeRes.status, 200);
      assert.strictEqual(activeRes.data.length, 4);

      // Filter by isEmi
      const emiTrueRes = await apiRequest('/api/debts?isEmi=true', { token: filterToken });
      assert.strictEqual(emiTrueRes.status, 200);
      assert.strictEqual(emiTrueRes.data.length, 2);
      assert.ok(emiTrueRes.data.every((d) => d.isEmi === true));

      const emiFalseRes = await apiRequest('/api/debts?isEmi=false', { token: filterToken });
      assert.strictEqual(emiFalseRes.status, 200);
      assert.strictEqual(emiFalseRes.data.length, 3);

      // Search filter (case-insensitive on counterparty or title)
      const searchRes = await apiRequest('/api/debts?search=muthoot', { token: filterToken });
      assert.strictEqual(searchRes.status, 200);
      assert.strictEqual(searchRes.data.length, 1);
      assert.strictEqual(searchRes.data[0].title, 'Sovereign Pledge');

      // Sorting by principalAmount desc & asc
      const sortDescRes = await apiRequest('/api/debts?sortBy=principalAmount&sortOrder=desc', {
        token: filterToken,
      });
      assert.strictEqual(sortDescRes.status, 200);
      const descAmounts = sortDescRes.data.map((d) => d.principalAmount);
      assert.deepStrictEqual(descAmounts, [120000, 80000, 50000, 15000, 10000]);

      const sortAscRes = await apiRequest('/api/debts?sortBy=principalAmount&sortOrder=asc', {
        token: filterToken,
      });
      assert.strictEqual(sortAscRes.status, 200);
      const ascAmounts = sortAscRes.data.map((d) => d.principalAmount);
      assert.deepStrictEqual(ascAmounts, [10000, 15000, 50000, 80000, 120000]);

      // Pagination
      const page1 = await apiRequest(
        '/api/debts?sortBy=principalAmount&sortOrder=desc&page=1&pageSize=2',
        { token: filterToken }
      );
      assert.strictEqual(page1.status, 200);
      assert.strictEqual(page1.data.debts.length, 2);
      assert.deepStrictEqual(page1.data.pagination, {
        page: 1,
        pageSize: 2,
        totalCount: 5,
        totalPages: 3,
        hasMore: true,
      });

      const page3 = await apiRequest(
        '/api/debts?sortBy=principalAmount&sortOrder=desc&page=3&pageSize=2',
        { token: filterToken }
      );
      assert.strictEqual(page3.status, 200);
      assert.strictEqual(page3.data.debts.length, 1);
      assert.strictEqual(page3.data.debts[0].principalAmount, 10000);
      assert.strictEqual(page3.data.pagination.hasMore, false);
    });

    it('A3. GET /api/debts/:id error paths & /schedule for flat, 0%, interest_only, and month-end clamping', async () => {
      // Invalid ObjectId & Missing Debt on GET /:id
      const badIdRes = await apiRequest('/api/debts/bad-id-123', { token: primaryToken });
      assert.strictEqual(badIdRes.status, 400);

      const missingId = new mongoose.Types.ObjectId().toString();
      const missingRes = await apiRequest(`/api/debts/${missingId}`, { token: primaryToken });
      assert.strictEqual(missingRes.status, 404);

      // Invalid ObjectId & Missing Debt on GET /:id/schedule
      const badSchedRes = await apiRequest('/api/debts/bad-id-123/schedule', { token: primaryToken });
      assert.strictEqual(badSchedRes.status, 400);

      const missingSchedRes = await apiRequest(`/api/debts/${missingId}/schedule`, {
        token: primaryToken,
      });
      assert.strictEqual(missingSchedRes.status, 404);

      // 1) Flat interest loan schedule (120,000 @ 10% flat for 12 months)
      const flatRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          counterparty: 'Flat Finance',
          title: 'Flat Rate Loan',
          principalAmount: 120000,
          isEmi: true,
          interestRate: 10,
          interestType: 'flat',
          tenureMonths: 12,
        },
      });
      assert.strictEqual(flatRes.status, 201);
      const flatSched = await apiRequest(`/api/debts/${flatRes.data._id}/schedule`, {
        token: primaryToken,
      });
      assert.strictEqual(flatSched.status, 200);
      assert.strictEqual(flatSched.data.schedule.length, 12);
      assert.strictEqual(flatSched.data.totalPayable, 132000);
      assert.strictEqual(flatSched.data.schedule[0].principalComponent, 10000);
      assert.strictEqual(flatSched.data.schedule[0].interestComponent, 1000);
      assert.strictEqual(flatSched.data.schedule[0].installmentAmount, 11000);
      assert.strictEqual(flatSched.data.schedule[11].closingBalance, 0);

      // 2) 0% interest loan schedule (60,000 @ 0% for 6 months)
      const zeroRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          counterparty: 'No Cost EMI',
          title: 'Zero Interest Phone',
          principalAmount: 60000,
          isEmi: true,
          interestRate: 0,
          interestType: 'none',
          tenureMonths: 6,
        },
      });
      assert.strictEqual(zeroRes.status, 201);
      const zeroSched = await apiRequest(`/api/debts/${zeroRes.data._id}/schedule`, {
        token: primaryToken,
      });
      assert.strictEqual(zeroSched.status, 200);
      assert.strictEqual(zeroSched.data.schedule.length, 6);
      assert.ok(
        zeroSched.data.schedule.every(
          (m) => m.interestComponent === 0 && m.principalComponent === 10000
        )
      );
      assert.strictEqual(zeroSched.data.schedule[5].closingBalance, 0);

      // 3) Interest-only loan schedule (100,000 @ 12% for 6 months)
      const ioRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'gold_loan',
          repaymentType: 'interest_only',
          counterparty: 'Gold Corp',
          title: 'Interest Only Schedule',
          principalAmount: 100000,
          interestRate: 12,
          tenureMonths: 6,
        },
      });
      assert.strictEqual(ioRes.status, 201);
      const ioSched = await apiRequest(`/api/debts/${ioRes.data._id}/schedule`, {
        token: primaryToken,
      });
      assert.strictEqual(ioSched.status, 200);
      assert.strictEqual(ioSched.data.schedule.length, 6);
      assert.ok(
        ioSched.data.schedule.every(
          (m) =>
            m.interestComponent === 1000 &&
            m.principalComponent === 0 &&
            m.closingBalance === 100000
        )
      );

      // 4) Month-end clamping: startDate Jan 31, 2026 with billingDay 31
      // Must advance to Feb 28 (month 1), Mar 31 (month 2), Apr 30 (month 3) — never overflow into March!
      const jan31Local = new Date(2026, 0, 31, 12, 0, 0);
      const clampRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          counterparty: 'Clamp Bank',
          title: 'Month End Clamping Loan',
          principalAmount: 30000,
          isEmi: true,
          interestRate: 0,
          tenureMonths: 3,
          startDate: jan31Local.toISOString(),
          billingDay: 31,
        },
      });
      assert.strictEqual(clampRes.status, 201);

      // Created debt's first dueDate should be Feb 28, 2026 (not March)
      const createdDue = new Date(clampRes.data.dueDate);
      assert.strictEqual(createdDue.getFullYear(), 2026);
      assert.strictEqual(createdDue.getMonth(), 1); // February
      assert.strictEqual(createdDue.getDate(), 28);

      const clampSched = await apiRequest(`/api/debts/${clampRes.data._id}/schedule`, {
        token: primaryToken,
      });
      assert.strictEqual(clampSched.status, 200);
      const m1Due = new Date(clampSched.data.schedule[0].dueDate);
      const m2Due = new Date(clampSched.data.schedule[1].dueDate);
      const m3Due = new Date(clampSched.data.schedule[2].dueDate);

      assert.strictEqual(m1Due.getMonth(), 1); // Feb
      assert.strictEqual(m1Due.getDate(), 28);
      assert.strictEqual(m2Due.getMonth(), 2); // Mar
      assert.strictEqual(m2Due.getDate(), 31);
      assert.strictEqual(m3Due.getMonth(), 3); // Apr
      assert.strictEqual(m3Due.getDate(), 30);
    });

    it('A4. POST /api/debts/:id/payments edge cases: overpayment, settled debt, archived wallet, final settlement, lent categories', async () => {
      // Create borrowed debt of 5,000
      const debtRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'personal',
          counterparty: 'Edge Lender',
          title: 'Payment Edge Cases',
          principalAmount: 5000,
          walletId: activeWallet._id.toString(),
        },
      });
      assert.strictEqual(debtRes.status, 201);
      const debtId = debtRes.data._id;

      // Overpayment > remainingAmount + 0.05 rejected (400)
      const overpayRes = await apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 5001, walletId: activeWallet._id.toString() },
      });
      assert.strictEqual(overpayRes.status, 400);

      // Archived wallet rejected (400)
      const archPayRes = await apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 1000, walletId: archivedWallet._id.toString() },
      });
      assert.strictEqual(archPayRes.status, 400);

      // Final full payment settles debt
      const settlePayRes = await apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 5000, walletId: activeWallet._id.toString() },
      });
      assert.strictEqual(settlePayRes.status, 201);
      assert.strictEqual(settlePayRes.data.debt.status, 'settled');
      assert.strictEqual(settlePayRes.data.debt.remainingAmount, 0);
      assert.strictEqual(settlePayRes.data.debt.totalPaid, 5000);

      // Payment on already-settled debt rejected (400)
      const settledRetryRes = await apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 100, walletId: activeWallet._id.toString() },
      });
      assert.strictEqual(settledRetryRes.status, 400);

      // Lent repayment creates income transaction with category 'Loan Repaid'
      const lentWallet = await Wallet.create({
        user: primaryUser._id,
        name: 'Lent Wallet',
        openingBalance: 10000,
        currency: 'INR',
        isArchived: false,
      });

      const lentDebtRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'lent',
          categoryType: 'personal',
          counterparty: 'Friend A',
          title: 'Lent Principal Recovery',
          principalAmount: 4000,
          walletId: lentWallet._id.toString(),
        },
      });
      assert.strictEqual(lentDebtRes.status, 201);

      const lentPayRes = await apiRequest(`/api/debts/${lentDebtRes.data._id}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 1500, walletId: lentWallet._id.toString() },
      });
      assert.strictEqual(lentPayRes.status, 201);
      const lentTx = await Transaction.findById(lentPayRes.data.payment.transaction).lean();
      assert.strictEqual(lentTx.type, 'income');
      assert.strictEqual(lentTx.category, 'Loan Repaid');
      assert.strictEqual(lentTx.amount, 1500);

      // Lent interest_only repayment creates income transaction with category 'Interest Received'
      const lentIoRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'lent',
          categoryType: 'gold_loan',
          repaymentType: 'interest_only',
          counterparty: 'Borrower B',
          title: 'Lent Interest Only',
          principalAmount: 50000,
          interestRate: 12,
          walletId: lentWallet._id.toString(),
        },
      });
      assert.strictEqual(lentIoRes.status, 201);

      const lentIoPayRes = await apiRequest(`/api/debts/${lentIoRes.data._id}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 500, walletId: lentWallet._id.toString() },
      });
      assert.strictEqual(lentIoPayRes.status, 201);
      const lentIoTx = await Transaction.findById(lentIoPayRes.data.payment.transaction).lean();
      assert.strictEqual(lentIoTx.type, 'income');
      assert.strictEqual(lentIoTx.category, 'Interest Received');
      assert.strictEqual(lentIoTx.amount, 500);

      // Verify wallet balance increased by 1500 + 500 = 2000
      const lentWalletAfter = await apiRequest(`/api/wallets/${lentWallet._id}`, {
        token: primaryToken,
      });
      assert.strictEqual(lentWalletAfter.data.balance, 12000);
    });

    it('A5. PUT /api/debts/:id updates fields, clears walletId with null/empty string, and validates walletId', async () => {
      const debtRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'personal',
          counterparty: 'Initial Counterparty',
          title: 'Initial Title',
          principalAmount: 20000,
        },
      });
      assert.strictEqual(debtRes.status, 201);
      const debtId = debtRes.data._id;

      // Update fields + link walletId
      const newDue = new Date(2026, 8, 15, 12, 0, 0).toISOString();
      const updRes = await apiRequest(`/api/debts/${debtId}`, {
        method: 'PUT',
        token: primaryToken,
        body: {
          title: 'Updated Title',
          counterparty: 'Updated Counterparty',
          notes: 'Updated notes here',
          dueDate: newDue,
          billingDay: 15,
          walletId: activeWallet._id.toString(),
        },
      });
      assert.strictEqual(updRes.status, 200);
      assert.strictEqual(updRes.data.title, 'Updated Title');
      assert.strictEqual(updRes.data.counterparty, 'Updated Counterparty');
      assert.strictEqual(updRes.data.notes, 'Updated notes here');
      assert.strictEqual(updRes.data.billingDay, 15);
      assert.strictEqual(updRes.data.wallet._id, activeWallet._id.toString());

      // Clear walletId with null
      const clearNullRes = await apiRequest(`/api/debts/${debtId}`, {
        method: 'PUT',
        token: primaryToken,
        body: { walletId: null },
      });
      assert.strictEqual(clearNullRes.status, 200);
      assert.ok(!clearNullRes.data.wallet);

      // Re-attach then clear walletId with ''
      await apiRequest(`/api/debts/${debtId}`, {
        method: 'PUT',
        token: primaryToken,
        body: { walletId: activeWallet._id.toString() },
      });
      const clearEmptyRes = await apiRequest(`/api/debts/${debtId}`, {
        method: 'PUT',
        token: primaryToken,
        body: { walletId: '' },
      });
      assert.strictEqual(clearEmptyRes.status, 200);
      assert.ok(!clearEmptyRes.data.wallet);

      // Reject invalid walletId (400)
      const badWalletRes = await apiRequest(`/api/debts/${debtId}`, {
        method: 'PUT',
        token: primaryToken,
        body: { walletId: 'invalid-id' },
      });
      assert.strictEqual(badWalletRes.status, 400);

      // Reject non-existent walletId (404)
      const missingWalletRes = await apiRequest(`/api/debts/${debtId}`, {
        method: 'PUT',
        token: primaryToken,
        body: { walletId: new mongoose.Types.ObjectId().toString() },
      });
      assert.strictEqual(missingWalletRes.status, 404);
    });

    it('A6. DELETE /api/debts/:id removes Debt, all DebtPayments, linked Transactions, and restores wallet balance', async () => {
      const delWallet = await Wallet.create({
        user: primaryUser._id,
        name: 'Delete Cascade Wallet',
        openingBalance: 40000,
        currency: 'INR',
        isArchived: false,
      });

      const debtRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          counterparty: 'Cascade Bank',
          title: 'Delete Cascade Loan',
          principalAmount: 15000,
          isEmi: true,
          tenureMonths: 3,
          walletId: delWallet._id.toString(),
        },
      });
      assert.strictEqual(debtRes.status, 201);
      const debtId = debtRes.data._id;

      // Record 2 payments of 5,000 each
      const p1 = await apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 5000, walletId: delWallet._id.toString() },
      });
      const p2 = await apiRequest(`/api/debts/${debtId}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: 5000, walletId: delWallet._id.toString() },
      });
      assert.strictEqual(p1.status, 201);
      assert.strictEqual(p2.status, 201);

      const walletBeforeDelete = await apiRequest(`/api/wallets/${delWallet._id}`, {
        token: primaryToken,
      });
      assert.strictEqual(walletBeforeDelete.data.balance, 30000);

      // Delete the debt
      const delRes = await apiRequest(`/api/debts/${debtId}`, {
        method: 'DELETE',
        token: primaryToken,
      });
      assert.strictEqual(delRes.status, 200);

      // Verify Debt, DebtPayments, and linked Transactions are all removed
      const debtInDb = await Debt.findById(debtId);
      const paymentsInDb = await DebtPayment.find({ debt: debtId });
      const txsInDb = await Transaction.find({
        _id: { $in: [p1.data.payment.transaction, p2.data.payment.transaction] },
      });
      assert.strictEqual(debtInDb, null);
      assert.strictEqual(paymentsInDb.length, 0);
      assert.strictEqual(txsInDb.length, 0);

      // Wallet balance restored to 40,000
      const walletAfterDelete = await apiRequest(`/api/wallets/${delWallet._id}`, {
        token: primaryToken,
      });
      assert.strictEqual(walletAfterDelete.data.balance, 40000);
    });
  });

  // ─────────────────────────────────────────────────────────────
  // PART B: A/B TESTING SUITE
  // ─────────────────────────────────────────────────────────────
  describe('B. A/B Testing Suite - Amortization, Repayment Model & Cohort Bucketing', () => {
    it('B1. A/B Test 1: Amortization Variant A (reducing_balance) vs Variant B (flat) on 100,000 @ 12% for 12m', async () => {
      const commonPayload = {
        type: 'borrowed',
        categoryType: 'emi',
        counterparty: 'A/B Lender',
        principalAmount: 100000,
        isEmi: true,
        interestRate: 12,
        tenureMonths: 12,
      };

      const resA = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...commonPayload, title: 'Variant A Reducing', interestType: 'reducing_balance' },
      });
      const resB = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: { ...commonPayload, title: 'Variant B Flat', interestType: 'flat' },
      });

      assert.strictEqual(resA.status, 201);
      assert.strictEqual(resB.status, 201);

      // Variant A expected reducing EMI = 8884.88, totalPayable = 106618.56
      assert.strictEqual(resA.data.emiAmount, 8884.88);
      assert.strictEqual(resA.data.totalPayable, 106618.56);

      // Variant B expected flat totalInterest = 12000, totalPayable = 112000, EMI = 9333.33
      assert.strictEqual(resB.data.totalPayable, 112000);
      assert.strictEqual(resB.data.emiAmount, 9333.33);

      // Core A/B invariant: flat totalPayable > reducing_balance totalPayable
      assert.ok(resB.data.totalPayable > resA.data.totalPayable);
      assert.ok(resB.data.emiAmount > resA.data.emiAmount);

      const [schedA, schedB] = await Promise.all([
        apiRequest(`/api/debts/${resA.data._id}/schedule`, { token: primaryToken }),
        apiRequest(`/api/debts/${resB.data._id}/schedule`, { token: primaryToken }),
      ]);
      assert.strictEqual(schedA.status, 200);
      assert.strictEqual(schedB.status, 200);
      assert.strictEqual(schedA.data.schedule.length, 12);
      assert.strictEqual(schedB.data.schedule.length, 12);

      // Month 1 split verification
      const aM1 = schedA.data.schedule[0];
      const bM1 = schedB.data.schedule[0];
      assert.strictEqual(aM1.interestComponent, 1000);
      assert.strictEqual(aM1.principalComponent, 7884.88);
      assert.strictEqual(bM1.interestComponent, 1000);
      assert.strictEqual(bM1.principalComponent, 8333.33);

      // Mid-tenure divergence (Month 6): reducing_balance interest declines while flat stays 1000
      assert.ok(schedA.data.schedule[5].interestComponent < 1000);
      assert.strictEqual(schedB.data.schedule[5].interestComponent, 1000);

      // Month 12 closing balance: reducing_balance reaches 0; flat reaches <= 0.05 (100000/12 = 8333.33 leaves 0.04 rounding residual)
      const aLast = schedA.data.schedule[11];
      const bLast = schedB.data.schedule[11];
      assert.strictEqual(aLast.closingBalance, 0);
      assert.ok(
        bLast.closingBalance >= 0 && bLast.closingBalance <= 0.05,
        `Expected Variant B month-12 closingBalance <= 0.05, got ${bLast.closingBalance}`
      );
    });

    it('B2. A/B Test 2: Repayment Model Variant A (emi) vs Variant B (interest_only)', async () => {
      const abWallet = await Wallet.create({
        user: primaryUser._id,
        name: 'AB Repayment Wallet',
        openingBalance: 200000,
        currency: 'INR',
        isArchived: false,
      });

      const jan10 = new Date(2026, 0, 10, 12, 0, 0).toISOString();

      const emiRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          repaymentType: 'emi',
          counterparty: 'Bank A',
          title: 'Variant A EMI Loan',
          principalAmount: 100000,
          isEmi: true,
          interestRate: 12,
          interestType: 'reducing_balance',
          tenureMonths: 12,
          startDate: jan10,
          billingDay: 10,
          walletId: abWallet._id.toString(),
        },
      });

      const ioRes = await apiRequest('/api/debts', {
        method: 'POST',
        token: primaryToken,
        body: {
          type: 'borrowed',
          categoryType: 'gold_loan',
          repaymentType: 'interest_only',
          counterparty: 'Bank B',
          title: 'Variant B Interest Only Loan',
          principalAmount: 100000,
          interestRate: 12,
          startDate: jan10,
          billingDay: 10,
          walletId: abWallet._id.toString(),
        },
      });

      assert.strictEqual(emiRes.status, 201);
      assert.strictEqual(ioRes.status, 201);
      const initialIoDue = new Date(ioRes.data.dueDate);

      // Pay 1 installment on Variant A (emi)
      const payEmi = await apiRequest(`/api/debts/${emiRes.data._id}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: emiRes.data.emiAmount },
      });
      assert.strictEqual(payEmi.status, 201);
      assert.strictEqual(
        payEmi.data.debt.remainingAmount,
        round2(emiRes.data.totalPayable - emiRes.data.emiAmount)
      );
      assert.ok(payEmi.data.debt.remainingAmount < emiRes.data.totalPayable);

      // Pay remaining balance to settle Variant A
      const settleEmi = await apiRequest(`/api/debts/${emiRes.data._id}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: payEmi.data.debt.remainingAmount },
      });
      assert.strictEqual(settleEmi.status, 201);
      assert.strictEqual(settleEmi.data.debt.status, 'settled');
      assert.strictEqual(settleEmi.data.debt.remainingAmount, 0);

      // Pay 1 monthly interest on Variant B (interest_only)
      const payIo = await apiRequest(`/api/debts/${ioRes.data._id}/payments`, {
        method: 'POST',
        token: primaryToken,
        body: { amount: ioRes.data.emiAmount },
      });
      assert.strictEqual(payIo.status, 201);
      assert.strictEqual(payIo.data.debt.remainingAmount, 100000);
      assert.strictEqual(payIo.data.debt.status, 'active');
      assert.strictEqual(payIo.data.payment.principalComponent, 0);
      assert.strictEqual(payIo.data.payment.interestComponent, 1000);

      const advancedDue = new Date(payIo.data.debt.dueDate);
      assert.ok(advancedDue.getTime() > initialIoDue.getTime());
      assert.strictEqual(advancedDue.getDate(), 10);

      const ioTx = await Transaction.findById(payIo.data.payment.transaction).lean();
      assert.strictEqual(ioTx.category, 'Loan Interest');
    });

    it('B3. A/B Test 3: Deterministic Cohort Bucketing & Multi-Tenant Isolation', async () => {
      // 1) Verify determinism and balanced 50/50-ish distribution over 20 synthetic user IDs
      const syntheticIds = Array.from({ length: 20 }, (_, i) => `cohort_subject_${i}`);
      const firstPass = syntheticIds.map((id) => assignAmortizationCohort(id));
      const secondPass = syntheticIds.map((id) => assignAmortizationCohort(id));
      assert.deepStrictEqual(firstPass, secondPass, 'Bucketing must be 100% deterministic');

      const countA = firstPass.filter((x) => x.cohort === 'A').length;
      const countB = firstPass.filter((x) => x.cohort === 'B').length;
      assert.ok(countA >= 5 && countB >= 5, `Expected balanced split, got A=${countA}, B=${countB}`);

      // 2) Create real users assigned to Cohort A (reducing_balance) and Cohort B (flat)
      const cohortUsers = [];
      for (let i = 0; i < 6; i++) {
        const u = await createTestUser(`ab_cohort_${i}`);
        const assignment = assignAmortizationCohort(u.user._id);
        cohortUsers.push({ ...u, ...assignment });
      }

      // Ensure we have at least one Cohort A and one Cohort B real user (fallback deterministic suffix if needed)
      let userCohortA = cohortUsers.find((u) => u.cohort === 'A');
      let userCohortB = cohortUsers.find((u) => u.cohort === 'B');
      while (!userCohortA || !userCohortB) {
        const extra = await createTestUser(`ab_cohort_extra_${cohortUsers.length}`);
        const assignment = assignAmortizationCohort(extra.user._id);
        const entry = { ...extra, ...assignment };
        cohortUsers.push(entry);
        if (!userCohortA && entry.cohort === 'A') userCohortA = entry;
        if (!userCohortB && entry.cohort === 'B') userCohortB = entry;
      }

      // Run API flows for Cohort A and Cohort B
      const resDebtA = await apiRequest('/api/debts', {
        method: 'POST',
        token: userCohortA.token,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          counterparty: 'Cohort A Bank',
          title: 'Cohort A Loan',
          principalAmount: 60000,
          isEmi: true,
          interestRate: 12,
          interestType: userCohortA.interestType,
          tenureMonths: 12,
        },
      });
      const resDebtB = await apiRequest('/api/debts', {
        method: 'POST',
        token: userCohortB.token,
        body: {
          type: 'borrowed',
          categoryType: 'emi',
          counterparty: 'Cohort B Bank',
          title: 'Cohort B Loan',
          principalAmount: 60000,
          isEmi: true,
          interestRate: 12,
          interestType: userCohortB.interestType,
          tenureMonths: 12,
        },
      });

      assert.strictEqual(resDebtA.status, 201);
      assert.strictEqual(resDebtB.status, 201);
      assert.strictEqual(resDebtA.data.interestType, 'reducing_balance');
      assert.strictEqual(resDebtB.data.interestType, 'flat');
      assert.ok(resDebtB.data.totalPayable > resDebtA.data.totalPayable);

      // Verify zero cross-cohort data leakage
      const listA = await apiRequest('/api/debts', { token: userCohortA.token });
      const listB = await apiRequest('/api/debts', { token: userCohortB.token });
      assert.strictEqual(listA.data.length, 1);
      assert.strictEqual(listA.data[0]._id, resDebtA.data._id);
      assert.strictEqual(listB.data.length, 1);
      assert.strictEqual(listB.data[0]._id, resDebtB.data._id);

      // Cross-tenant read/update/pay/delete must all return 404
      const crossGet = await apiRequest(`/api/debts/${resDebtB.data._id}`, {
        token: userCohortA.token,
      });
      const crossPut = await apiRequest(`/api/debts/${resDebtB.data._id}`, {
        method: 'PUT',
        token: userCohortA.token,
        body: { title: 'Hijacked' },
      });
      const crossPay = await apiRequest(`/api/debts/${resDebtB.data._id}/payments`, {
        method: 'POST',
        token: userCohortA.token,
        body: { amount: 1000 },
      });
      const crossDel = await apiRequest(`/api/debts/${resDebtB.data._id}`, {
        method: 'DELETE',
        token: userCohortA.token,
      });

      assert.strictEqual(crossGet.status, 404);
      assert.strictEqual(crossPut.status, 404);
      assert.strictEqual(crossPay.status, 404);
      assert.strictEqual(crossDel.status, 404);

      // Summary isolation
      const sumA = await apiRequest('/api/debts/summary', { token: userCohortA.token });
      const sumB = await apiRequest('/api/debts/summary', { token: userCohortB.token });
      assert.strictEqual(sumA.data.borrowed.totalRemaining, resDebtA.data.totalPayable);
      assert.strictEqual(sumB.data.borrowed.totalRemaining, resDebtB.data.totalPayable);
    });
  });
});

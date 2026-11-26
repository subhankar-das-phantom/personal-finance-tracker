const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Debt = require('../models/debt.model');
const DebtPayment = require('../models/debtPayment.model');
const Transaction = require('../models/transaction.model');
const Wallet = require('../models/wallet.model');

// Helper to round currency to 2 decimal places
const round2 = (val) => Math.round((Number(val) || 0) * 100) / 100;

// In-process per-debt async mutex to serialize concurrent mutations on the same debt
const debtLocks = new Map();

async function withDebtLock(debtId, fn) {
  const key = String(debtId);
  const prev = debtLocks.get(key) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const next = prev.catch(() => {}).then(() => gate);
  debtLocks.set(key, next);

  await prev.catch(() => {});
  try {
    return await fn();
  } finally {
    release();
    if (debtLocks.get(key) === next) {
      debtLocks.delete(key);
    }
  }
}

// Helper to calculate standard reducing balance EMI
function calculateReducingEmi(principal, annualRate, tenureMonths) {
  if (!annualRate || annualRate <= 0) {
    return round2(principal / tenureMonths);
  }
  const monthlyRate = annualRate / 12 / 100;
  const emi =
    (principal * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) /
    (Math.pow(1 + monthlyRate, tenureMonths) - 1);
  return round2(emi);
}

// Helper to advance date by months preserving day
function advanceDateByMonths(baseDate, monthsToAdd, targetDay) {
  const d = new Date(baseDate);
  const year = d.getFullYear();
  const month = d.getMonth() + monthsToAdd;
  const day = targetDay || d.getDate();
  // Get last day of target month to avoid overflow (e.g. Feb 30)
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(day, lastDay));
}

// ─────────────────────────────────────────────────────────────
// 1. GET /api/debts/summary
// Single-pass institutional $facet aggregation pipeline (Zero N+1)
// ─────────────────────────────────────────────────────────────
router.get('/summary', auth, async (req, res) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user);
    const now = new Date();
    const next30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const [stats] = await Debt.aggregate([
      { $match: { user: userId } },
      {
        $facet: {
          // Totals segmented by borrowed (liabilities) and lent (receivables)
          byType: [
            {
              $group: {
                _id: '$type',
                totalPrincipal: { $sum: '$principalAmount' },
                totalRemaining: { $sum: '$remainingAmount' },
                totalPaid: { $sum: '$totalPaid' },
                count: { $sum: 1 },
                activeCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] },
                },
                settledCount: {
                  $sum: { $cond: [{ $eq: ['$status', 'settled'] }, 1, 0] },
                },
              },
            },
          ],
          // Upcoming installments due within next 30 days (only loans with valid dueDate)
          upcoming: [
            {
              $match: {
                status: 'active',
                remainingAmount: { $gt: 0 },
                dueDate: { $type: 'date', $gte: now, $lte: next30Days },
              },
            },
            {
              $project: {
                _id: 1,
                title: 1,
                counterparty: 1,
                type: 1,
                isEmi: 1,
                repaymentType: 1,
                dueDate: 1,
                remainingAmount: 1,
                amountDue: {
                  $cond: [
                    { $and: [{ $or: ['$isEmi', { $eq: ['$repaymentType', 'interest_only'] }] }, { $gt: ['$emiAmount', 0] }] },
                    { $min: ['$emiAmount', '$remainingAmount'] },
                    '$remainingAmount',
                  ],
                },
              },
            },
            { $sort: { dueDate: 1 } },
            { $limit: 10 },
          ],
          // Overdue accounts (strictly excludes null/missing due dates)
          overdue: [
            {
              $match: {
                status: 'active',
                remainingAmount: { $gt: 0 },
                dueDate: { $type: 'date', $lt: now },
              },
            },
            {
              $group: {
                _id: null,
                totalOverdueAmount: { $sum: '$remainingAmount' },
                overdueCount: { $sum: 1 },
              },
            },
          ],
          // Monthly recurring EMI commitment (borrowed EMIs and interest-only loans)
          monthlyEmi: [
            {
              $match: {
                status: 'active',
                type: 'borrowed',
                $or: [
                  { isEmi: true },
                  { repaymentType: 'interest_only' },
                ],
                remainingAmount: { $gt: 0 },
              },
            },
            {
              $group: {
                _id: null,
                totalMonthlyEmi: { $sum: '$emiAmount' },
                activeEmiCount: { $sum: 1 },
              },
            },
          ],
        },
      },
    ]);

    // Reshape clean JSON response
    const borrowed = stats?.byType?.find((b) => b._id === 'borrowed') || {
      totalPrincipal: 0,
      totalRemaining: 0,
      totalPaid: 0,
      count: 0,
      activeCount: 0,
      settledCount: 0,
    };
    const lent = stats?.byType?.find((l) => l._id === 'lent') || {
      totalPrincipal: 0,
      totalRemaining: 0,
      totalPaid: 0,
      count: 0,
      activeCount: 0,
      settledCount: 0,
    };
    const overdue = stats?.overdue?.[0] || { totalOverdueAmount: 0, overdueCount: 0 };
    const monthlyEmi = stats?.monthlyEmi?.[0] || { totalMonthlyEmi: 0, activeEmiCount: 0 };

    res.json({
      borrowed: {
        totalPrincipal: round2(borrowed.totalPrincipal),
        totalRemaining: round2(borrowed.totalRemaining),
        totalPaid: round2(borrowed.totalPaid),
        count: borrowed.count,
        activeCount: borrowed.activeCount,
        settledCount: borrowed.settledCount,
      },
      lent: {
        totalPrincipal: round2(lent.totalPrincipal),
        totalRemaining: round2(lent.totalRemaining),
        totalPaid: round2(lent.totalPaid),
        count: lent.count,
        activeCount: lent.activeCount,
        settledCount: lent.settledCount,
      },
      netBalance: round2(lent.totalRemaining - borrowed.totalRemaining),
      monthlyEmiCommitment: round2(monthlyEmi.totalMonthlyEmi),
      activeEmiCount: monthlyEmi.activeEmiCount,
      totalOverdue: round2(overdue.totalOverdueAmount),
      overdueCount: overdue.overdueCount,
      upcomingDues: stats?.upcoming || [],
    });
  } catch (err) {
    console.error('Error fetching debt summary:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 2. GET /api/debts
// Paginated, filtered list with populated wallet (Zero N+1)
// ─────────────────────────────────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const {
      type, // 'borrowed' | 'lent'
      status, // 'active' | 'settled' | 'all'
      isEmi, // 'true' | 'false'
      categoryType,
      repaymentType,
      search,
      sortBy = 'dueDate',
      sortOrder = 'asc',
      page,
      pageSize,
    } = req.query;

    const filter = { user: req.user };

    if (type && ['borrowed', 'lent'].includes(type)) {
      filter.type = type;
    }

    if (categoryType && ['gold_loan', 'personal', 'emi', 'credit_card', 'business', 'other'].includes(categoryType)) {
      filter.categoryType = categoryType;
    }

    if (repaymentType && ['emi', 'interest_only', 'flexible'].includes(repaymentType)) {
      filter.repaymentType = repaymentType;
    }

    if (status && status !== 'all') {
      if (['active', 'settled', 'defaulted', 'cancelled'].includes(status)) {
        filter.status = status;
      }
    }

    if (isEmi !== undefined) {
      filter.isEmi = isEmi === 'true';
    }

    if (search && typeof search === 'string' && search.trim()) {
      const s = search.trim();
      filter.$or = [
        { counterparty: { $regex: s, $options: 'i' } },
        { title: { $regex: s, $options: 'i' } },
      ];
    }

    const sortObj = {};
    const validSortFields = ['dueDate', 'remainingAmount', 'totalPaid', 'principalAmount', 'createdAt'];
    const field = validSortFields.includes(sortBy) ? sortBy : 'dueDate';
    sortObj[field] = sortOrder === 'desc' ? -1 : 1;
    if (field !== 'createdAt') sortObj.createdAt = -1;

    let query = Debt.find(filter)
      .populate('wallet', 'name currency isArchived')
      .sort(sortObj);

    if (page && pageSize) {
      const p = Math.max(1, parseInt(page, 10) || 1);
      const ps = Math.max(1, parseInt(pageSize, 10) || 20);
      const skip = (p - 1) * ps;

      const [debts, totalCount] = await Promise.all([
        query.skip(skip).limit(ps).lean(),
        Debt.countDocuments(filter),
      ]);

      return res.json({
        debts,
        pagination: {
          page: p,
          pageSize: ps,
          totalCount,
          totalPages: Math.ceil(totalCount / ps),
          hasMore: skip + debts.length < totalCount,
        },
      });
    }

    const debts = await query.lean();
    res.json(debts);
  } catch (err) {
    console.error('Error fetching debts:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 3. GET /api/debts/:id
// Single debt with populated wallet and payment history
// ─────────────────────────────────────────────────────────────
router.get('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid debt ID format' });
    }

    const debt = await Debt.findOne({ _id: req.params.id, user: req.user })
      .populate('wallet', 'name currency isArchived')
      .lean();

    if (!debt) {
      return res.status(404).json({ message: 'Debt record not found or unauthorized' });
    }

    const payments = await DebtPayment.find({ debt: debt._id, user: req.user })
      .populate('wallet', 'name currency')
      .sort({ paymentDate: -1 })
      .lean();

    res.json({
      ...debt,
      payments,
    });
  } catch (err) {
    console.error('Error fetching single debt:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 4. GET /api/debts/:id/schedule
// Generates full amortization projection on-the-fly (in-memory)
// ─────────────────────────────────────────────────────────────
router.get('/:id/schedule', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid debt ID format' });
    }

    const debt = await Debt.findOne({ _id: req.params.id, user: req.user }).lean();
    if (!debt) {
      return res.status(404).json({ message: 'Debt record not found or unauthorized' });
    }

    const payments = await DebtPayment.find({ debt: debt._id, user: req.user })
      .sort({ paymentDate: 1 })
      .lean();

    const isInterestOnly = debt.repaymentType === 'interest_only';
    const schedule = [];
    const tenure = Math.max(1, debt.tenureMonths || 1);
    const rate = Number(debt.interestRate) || 0;
    const monthlyRate = rate > 0 ? rate / 12 / 100 : 0;
    const emi = debt.emiAmount || (isInterestOnly && rate > 0 ? round2((debt.principalAmount * rate) / 12 / 100) : round2(debt.totalPayable / tenure));

    let openingBalance = debt.principalAmount;
    const baseDate = debt.startDate || new Date();
    let runningDate = new Date(baseDate);

    for (let i = 1; i <= tenure; i++) {
      runningDate = advanceDateByMonths(baseDate, i, debt.billingDay);
      let interestComponent = 0;
      let principalComponent = 0;

      if (isInterestOnly) {
        interestComponent = debt.emiAmount || round2(openingBalance * monthlyRate);
        principalComponent = 0;
      } else if (debt.interestType === 'reducing_balance' && monthlyRate > 0) {
        interestComponent = round2(openingBalance * monthlyRate);
        principalComponent = round2(Math.min(openingBalance, emi - interestComponent));
      } else if (debt.interestType === 'flat' && rate > 0) {
        const totalInterest = debt.principalAmount * (rate / 100) * (tenure / 12);
        interestComponent = round2(totalInterest / tenure);
        principalComponent = round2(debt.principalAmount / tenure);
      } else {
        principalComponent = round2(Math.min(openingBalance, emi));
      }

      const installmentAmount = round2(principalComponent + interestComponent);
      const closingBalance = isInterestOnly ? openingBalance : Math.max(0, round2(openingBalance - principalComponent));

      // Match actual logged payment for this installment index if exists
      const actualPayment = payments[i - 1] || null;

      schedule.push({
        installmentNumber: i,
        dueDate: runningDate,
        openingBalance,
        installmentAmount,
        principalComponent,
        interestComponent,
        closingBalance,
        isPaid: i <= debt.installmentsPaid,
        actualPayment: actualPayment
          ? {
              amount: actualPayment.amount,
              paymentDate: actualPayment.paymentDate,
              paymentId: actualPayment._id,
            }
          : null,
      });

      openingBalance = closingBalance;
      if (!isInterestOnly && closingBalance <= 0) break;
    }

    res.json({
      debtId: debt._id,
      title: debt.title,
      counterparty: debt.counterparty,
      totalPayable: debt.totalPayable,
      totalPaid: debt.totalPaid,
      remainingAmount: debt.remainingAmount,
      tenureMonths: debt.tenureMonths,
      emiAmount: debt.emiAmount,
      schedule,
    });
  } catch (err) {
    console.error('Error calculating amortization schedule:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 5. POST /api/debts
// Create loan/debt + optional initial wallet disbursement
// ─────────────────────────────────────────────────────────────
router.post('/', auth, async (req, res) => {
  try {
    const {
      type, // 'borrowed' | 'lent'
      categoryType,
      repaymentType = 'emi',
      isPreexisting = false,
      alreadyPaidAmount = 0,
      remainingAmount: customRemaining,
      counterparty,
      title,
      principalAmount,
      isEmi = false,
      interestRate = 0,
      interestType = 'none',
      tenureMonths,
      emiAmount: customEmi,
      startDate = new Date(),
      dueDate,
      billingDay,
      walletId,
      linkInitialTransaction = false,
      notes = '',
    } = req.body;

    if (!type || !['borrowed', 'lent'].includes(type)) {
      return res.status(400).json({ message: "Type must be either 'borrowed' or 'lent'" });
    }

    if (!counterparty || typeof counterparty !== 'string' || !counterparty.trim()) {
      return res.status(400).json({ message: 'Counterparty name is required' });
    }

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ message: 'Title or description is required' });
    }

    const principal = Number(principalAmount);
    if (isNaN(principal) || principal <= 0) {
      return res.status(400).json({ message: 'Principal amount must be a positive number' });
    }

    // Determine categoryType and repaymentType
    const validCategories = ['gold_loan', 'personal', 'emi', 'credit_card', 'business', 'other'];
    const validRepayments = ['emi', 'interest_only', 'flexible'];

    let finalRepaymentType;
    if (req.body.repaymentType && validRepayments.includes(req.body.repaymentType)) {
      finalRepaymentType = req.body.repaymentType;
    } else if (categoryType === 'gold_loan') {
      finalRepaymentType = 'interest_only';
    } else if (isEmi) {
      finalRepaymentType = 'emi';
    } else {
      finalRepaymentType = 'flexible';
    }

    let finalCategoryType = validCategories.includes(categoryType)
      ? categoryType
      : (finalRepaymentType === 'interest_only' ? 'gold_loan' : (isEmi ? 'emi' : 'personal'));

    const hasTenure = tenureMonths !== undefined && tenureMonths !== null && parseInt(tenureMonths, 10) > 0;
    const tenure = hasTenure ? parseInt(tenureMonths, 10) : 1;
    const rate = Math.max(0, Number(interestRate) || 0);
    const iType = isEmi ? (interestType || 'none') : 'none';
    const hasCustomEmi = customEmi !== undefined && customEmi !== null && Number(customEmi) > 0;
    const emiVal = hasCustomEmi ? round2(customEmi) : 0;

    let calculatedEmi = 0;
    let totalPayable = principal;

    if (finalRepaymentType === 'interest_only') {
      // Scenario C: Gold Loan / Interest-Only Loan
      // emiAmount represents monthly interest due
      if (hasCustomEmi) {
        calculatedEmi = emiVal;
      } else if (rate > 0) {
        calculatedEmi = round2((principal * (rate / 100)) / 12);
      } else {
        calculatedEmi = 0;
      }
      totalPayable = principal;
    } else if (hasCustomEmi) {
      // Scenario B: Unknown Interest Rate % with direct emiAmount
      calculatedEmi = emiVal;
      if (hasTenure) {
        totalPayable = round2(calculatedEmi * tenure);
      } else {
        totalPayable = principal;
      }
    } else if (isEmi) {
      if (iType === 'reducing_balance' && rate > 0) {
        calculatedEmi = calculateReducingEmi(principal, rate, tenure);
        totalPayable = round2(calculatedEmi * tenure);
      } else if (iType === 'flat' && rate > 0) {
        const totalInterest = principal * (rate / 100) * (tenure / 12);
        totalPayable = round2(principal + totalInterest);
        calculatedEmi = round2(totalPayable / tenure);
      } else {
        calculatedEmi = round2(principal / tenure);
        totalPayable = principal;
      }
    }

    // Scenario A: Pre-existing loan initialization
    let finalAlreadyPaid = 0;
    let finalTotalPaid = 0;
    let finalRemaining = totalPayable;

    if (Boolean(isPreexisting)) {
      const hasAlreadyPaid =
        alreadyPaidAmount !== undefined &&
        alreadyPaidAmount !== null &&
        !isNaN(Number(alreadyPaidAmount)) &&
        Number(alreadyPaidAmount) > 0;
      const hasCustomRemaining =
        customRemaining !== undefined &&
        customRemaining !== null &&
        !isNaN(Number(customRemaining));

      if (hasAlreadyPaid) {
        finalAlreadyPaid = round2(alreadyPaidAmount);
        finalTotalPaid = finalAlreadyPaid;
        if (hasCustomRemaining) {
          finalRemaining = Math.max(0, round2(customRemaining));
        } else {
          finalRemaining = Math.max(0, round2(totalPayable - finalAlreadyPaid));
        }
      } else if (hasCustomRemaining) {
        finalRemaining = Math.max(0, round2(customRemaining));
        finalAlreadyPaid = Math.max(0, round2(totalPayable - finalRemaining));
        finalTotalPaid = finalAlreadyPaid;
      }
    }

    const initialInstallments = (calculatedEmi > 0 && finalTotalPaid > 0) ? Math.floor(finalTotalPaid / calculatedEmi) : 0;
    const initialStatus = finalRemaining <= 0.01 ? 'settled' : 'active';

    // Scenario D: Due Date determination (supports null or monthly alert from billingDay)
    const start = new Date(startDate);
    let finalDueDate = null;

    if (dueDate !== undefined && dueDate !== null && dueDate !== '' && dueDate !== 'null') {
      finalDueDate = new Date(dueDate);
    } else if (dueDate === null || dueDate === 'null' || dueDate === '') {
      if (billingDay) {
        finalDueDate = advanceDateByMonths(start, 1, parseInt(billingDay, 10));
      } else {
        finalDueDate = null;
      }
    } else {
      // dueDate is omitted/undefined
      if (billingDay) {
        finalDueDate = advanceDateByMonths(start, 1, parseInt(billingDay, 10));
      } else if (finalRepaymentType === 'flexible' || finalRepaymentType === 'interest_only' || finalCategoryType === 'gold_loan') {
        finalDueDate = null;
      } else if (isEmi) {
        finalDueDate = advanceDateByMonths(start, 1, start.getDate());
      } else {
        finalDueDate = advanceDateByMonths(start, 1, start.getDate());
      }
    }

    // Validate optional wallet
    let walletDoc = null;
    if (walletId) {
      if (!mongoose.Types.ObjectId.isValid(walletId)) {
        return res.status(400).json({ message: 'Invalid wallet ID format' });
      }
      walletDoc = await Wallet.findOne({ _id: walletId, user: req.user });
      if (!walletDoc) {
        return res.status(404).json({ message: 'Selected wallet not found or unauthorized' });
      }
      if (walletDoc.isArchived) {
        return res.status(400).json({ message: 'Cannot link debt to an archived wallet' });
      }
    }

    const newDebt = new Debt({
      user: req.user,
      type,
      categoryType: finalCategoryType,
      repaymentType: finalRepaymentType,
      isPreexisting: Boolean(isPreexisting),
      alreadyPaidAmount: round2(finalAlreadyPaid),
      counterparty: counterparty.trim(),
      title: title.trim(),
      principalAmount: round2(principal),
      isEmi: Boolean(isEmi),
      interestRate: round2(rate),
      interestType: iType,
      tenureMonths: hasTenure ? tenure : 1,
      emiAmount: round2(calculatedEmi),
      totalPayable: round2(totalPayable),
      totalPaid: round2(finalTotalPaid),
      remainingAmount: round2(finalRemaining),
      installmentsPaid: initialInstallments,
      startDate: start,
      dueDate: finalDueDate,
      billingDay: billingDay ? parseInt(billingDay, 10) : (finalDueDate ? finalDueDate.getDate() : undefined),
      status: initialStatus,
      wallet: walletDoc ? walletDoc._id : undefined,
      notes: notes ? notes.trim() : '',
    });

    const savedDebt = await newDebt.save();

    // Bidirectional Wallet Ledger Sync:
    // If user opts to link the initial loan disbursement to a wallet:
    // - Borrowed: Money received into wallet -> Income Transaction
    // - Lent: Money handed out from wallet -> Expense Transaction
    // Disabled when isPreexisting is true (cannot disburse an old loan today)
    const shouldLinkInitial = Boolean(linkInitialTransaction) && !Boolean(isPreexisting);
    if (shouldLinkInitial && walletDoc) {
      const isBorrow = type === 'borrowed';
      const txCategory = isBorrow ? 'Loan / Borrowed' : 'Loan Given';
      const txDesc = isBorrow
        ? `Disbursement for loan: ${savedDebt.title} from ${savedDebt.counterparty}`
        : `Lent funds: ${savedDebt.title} to ${savedDebt.counterparty}`;

      await Transaction.create({
        user: req.user,
        wallet: walletDoc._id,
        type: isBorrow ? 'income' : 'expense',
        category: txCategory,
        amount: round2(principal),
        date: start,
        description: txDesc,
      });
    }

    await savedDebt.populate('wallet', 'name currency isArchived');
    res.status(201).json(savedDebt);
  } catch (err) {
    console.error('Error creating debt:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 6. POST /api/debts/:id/payments
// Record manual payment + atomic wallet ledger synchronization
// ─────────────────────────────────────────────────────────────
router.post('/:id/payments', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid debt ID format' });
    }

    const {
      amount,
      paymentDate = new Date(),
      walletId,
      paymentType = 'regular_emi',
      notes = '',
      idempotencyKey,
    } = req.body;

    const cleanIdempotencyKey =
      typeof idempotencyKey === 'string' && idempotencyKey.trim()
        ? idempotencyKey.trim()
        : undefined;

    const rawPayAmount = Number(amount);
    const payAmount = round2(rawPayAmount);
    if (isNaN(rawPayAmount) || rawPayAmount <= 0 || payAmount <= 0) {
      return res.status(400).json({ message: 'Payment amount must be greater than 0' });
    }

    return await withDebtLock(req.params.id, async () => {
      // Idempotency check upfront to prevent duplicate payment submissions
      if (cleanIdempotencyKey) {
        const existingPayment = await DebtPayment.findOne({
          user: req.user,
          idempotencyKey: cleanIdempotencyKey,
        }).populate('wallet', 'name currency');

        if (existingPayment) {
          const currentDebt = await Debt.findOne({ _id: req.params.id, user: req.user })
            .populate('wallet', 'name currency isArchived');
          return res.status(200).json({
            message: 'Payment already recorded (idempotent)',
            payment: existingPayment,
            debt: currentDebt,
          });
        }
      }

      const debt = await Debt.findOne({ _id: req.params.id, user: req.user });
      if (!debt) {
        return res.status(404).json({ message: 'Debt record not found or unauthorized' });
      }

      if (debt.status === 'settled') {
        return res.status(400).json({ message: 'This debt is already settled in full' });
      }

      // Determine if this is an interest-only payment
      const effectivePaymentType =
        paymentType === 'regular_emi' && debt.repaymentType === 'interest_only'
          ? 'interest_only'
          : paymentType;
      const isInterestOnly = effectivePaymentType === 'interest_only';

      if (!isInterestOnly && payAmount > round2(debt.remainingAmount + 0.05)) {
        return res.status(400).json({
          message: `Payment amount (${payAmount}) cannot exceed remaining balance (${debt.remainingAmount})`,
        });
      }

      // Determine target wallet (either explicit in request or fallback to debt's default wallet)
      const targetWalletId = walletId || debt.wallet;
      let walletDoc = null;

      if (targetWalletId) {
        if (!mongoose.Types.ObjectId.isValid(targetWalletId)) {
          return res.status(400).json({ message: 'Invalid wallet ID format' });
        }
        walletDoc = await Wallet.findOne({ _id: targetWalletId, user: req.user });
        if (!walletDoc) {
          return res.status(404).json({ message: 'Selected wallet not found or unauthorized' });
        }
        if (walletDoc.isArchived) {
          return res.status(400).json({ message: 'Cannot record payment against an archived wallet' });
        }
      }

      // Step 1: Claim idempotency slot by inserting DebtPayment FIRST (without Transaction yet).
      // If a concurrent duplicate slips through, unique index on (user, idempotencyKey) raises 11000.
      const payment = new DebtPayment({
        debt: debt._id,
        user: req.user,
        amount: payAmount,
        paymentDate: new Date(paymentDate),
        principalComponent: isInterestOnly ? 0 : payAmount,
        interestComponent: isInterestOnly ? payAmount : 0,
        wallet: walletDoc ? walletDoc._id : undefined,
        paymentType: effectivePaymentType,
        notes: notes ? String(notes).trim() : '',
        ...(cleanIdempotencyKey ? { idempotencyKey: cleanIdempotencyKey } : {}),
      });

      let savedPayment;
      try {
        savedPayment = await payment.save();
      } catch (saveErr) {
        if (saveErr && saveErr.code === 11000 && cleanIdempotencyKey) {
          const existingPayment = await DebtPayment.findOne({
            user: req.user,
            idempotencyKey: cleanIdempotencyKey,
          }).populate('wallet', 'name currency');
          const currentDebt = await Debt.findOne({ _id: req.params.id, user: req.user })
            .populate('wallet', 'name currency isArchived');
          return res.status(200).json({
            message: 'Payment already recorded (idempotent)',
            payment: existingPayment,
            debt: currentDebt,
          });
        }
        throw saveErr;
      }

      // Step 2: Atomically update Debt BEFORE creating any wallet Transaction.
      const debtFilter = {
        _id: debt._id,
        user: req.user,
        status: { $ne: 'settled' },
        ...(isInterestOnly
          ? {}
          : { remainingAmount: { $gte: Math.max(0.01, round2(payAmount - 0.05)) } }),
      };

      let debtUpdatePipeline;
      if (isInterestOnly) {
        const baseDate = debt.dueDate ? new Date(debt.dueDate) : new Date(paymentDate);
        const bDay = debt.billingDay || baseDate.getDate();
        const nextDueDate = advanceDateByMonths(baseDate, 1, bDay);

        debtUpdatePipeline = [
          {
            $set: {
              totalPaid: {
                $round: [{ $add: [{ $ifNull: ['$totalPaid', 0] }, payAmount] }, 2],
              },
              installmentsPaid: {
                $add: [{ $ifNull: ['$installmentsPaid', 0] }, 1],
              },
              dueDate: nextDueDate,
            },
          },
        ];
      } else {
        let nextEmiDueDate = debt.dueDate || null;
        if (debt.isEmi && debt.status === 'active') {
          if (debt.dueDate) {
            nextEmiDueDate = advanceDateByMonths(debt.dueDate, 1, debt.billingDay);
          } else if (debt.billingDay) {
            nextEmiDueDate = advanceDateByMonths(new Date(paymentDate), 1, debt.billingDay);
          }
        }

        debtUpdatePipeline = [
          {
            $set: {
              totalPaid: {
                $round: [{ $add: [{ $ifNull: ['$totalPaid', 0] }, payAmount] }, 2],
              },
              installmentsPaid: {
                $add: [{ $ifNull: ['$installmentsPaid', 0] }, 1],
              },
              remainingAmount: {
                $let: {
                  vars: {
                    nextRem: {
                      $max: [
                        0,
                        { $round: [{ $subtract: ['$remainingAmount', payAmount] }, 2] },
                      ],
                    },
                  },
                  in: {
                    $cond: [{ $lte: ['$$nextRem', 0.01] }, 0, '$$nextRem'],
                  },
                },
              },
            },
          },
          {
            $set: {
              status: {
                $cond: [{ $lte: ['$remainingAmount', 0.01] }, 'settled', '$status'],
              },
              dueDate: {
                $cond: [
                  {
                    $and: [
                      { $gt: ['$remainingAmount', 0.01] },
                      { $eq: ['$isEmi', true] },
                      { $eq: ['$status', 'active'] },
                    ],
                  },
                  nextEmiDueDate,
                  '$dueDate',
                ],
              },
            },
          },
        ];
      }

      const updatedDebt = await Debt.findOneAndUpdate(debtFilter, debtUpdatePipeline, {
        new: true,
      });

      if (!updatedDebt) {
        // Compensating rollback of the newly inserted DebtPayment before returning error
        await DebtPayment.findByIdAndDelete(savedPayment._id);

        const latestDebt = await Debt.findOne({ _id: debt._id, user: req.user }).lean();
        if (!latestDebt) {
          return res.status(404).json({ message: 'Debt record not found or unauthorized' });
        }
        if (latestDebt.status === 'settled') {
          return res.status(400).json({ message: 'This debt is already settled in full' });
        }
        return res.status(400).json({
          message: `Payment amount (${payAmount}) cannot exceed remaining balance (${latestDebt.remainingAmount})`,
        });
      }

      // Step 3: Only AFTER Debt is atomically updated, create wallet Transaction and link it.
      if (walletDoc) {
        const isBorrow = updatedDebt.type === 'borrowed';
        let txCategory;
        if (isInterestOnly) {
          txCategory = isBorrow ? 'Loan Interest' : 'Interest Received';
        } else if (isBorrow) {
          txCategory = updatedDebt.isEmi ? 'EMI Payment' : 'Debt Repayment';
        } else {
          txCategory = 'Loan Repaid';
        }

        const txType = isBorrow ? 'expense' : 'income';
        const txDesc = isBorrow
          ? (isInterestOnly
              ? `Interest payment for ${updatedDebt.title} (${updatedDebt.counterparty})`
              : `Payment towards ${updatedDebt.title} (${updatedDebt.counterparty})`)
          : (isInterestOnly
              ? `Interest received for ${updatedDebt.title} (${updatedDebt.counterparty})`
              : `Collection from ${updatedDebt.title} (${updatedDebt.counterparty})`);

        const linkedTx = await Transaction.create({
          user: req.user,
          wallet: walletDoc._id,
          type: txType,
          category: txCategory,
          amount: payAmount,
          date: new Date(paymentDate),
          description: txDesc,
        });

        savedPayment.transaction = linkedTx._id;
        await savedPayment.save();
        await savedPayment.populate('wallet', 'name currency');
      }

      await updatedDebt.populate('wallet', 'name currency isArchived');

      return res.status(201).json({
        message: 'Payment recorded successfully',
        payment: savedPayment,
        debt: updatedDebt,
      });
    });
  } catch (err) {
    console.error('Error recording debt payment:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 7. DELETE /api/debts/:id/payments/:paymentId
// Rollback payment + delete linked wallet transaction
// ─────────────────────────────────────────────────────────────
router.delete('/:id/payments/:paymentId', auth, async (req, res) => {
  try {
    const { id, paymentId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(paymentId)) {
      return res.status(400).json({ message: 'Invalid ID format' });
    }

    return await withDebtLock(id, async () => {
      // Atomically claim & delete the payment first so concurrent DELETEs get null -> 404
      const payment = await DebtPayment.findOneAndDelete({
        _id: paymentId,
        debt: id,
        user: req.user,
      });
      if (!payment) {
        return res.status(404).json({ message: 'Payment record not found or unauthorized' });
      }

      // Delete linked transaction in wallet if one was created
      if (payment.transaction) {
        await Transaction.findByIdAndDelete(payment.transaction);
      }

      const isInterestOnly = payment.paymentType === 'interest_only';
      const updatedDebt = await Debt.findOneAndUpdate(
        { _id: id, user: req.user },
        [
          {
            $set: {
              totalPaid: {
                $max: [
                  0,
                  { $round: [{ $subtract: [{ $ifNull: ['$totalPaid', 0] }, payment.amount] }, 2] },
                ],
              },
              remainingAmount: isInterestOnly
                ? '$remainingAmount'
                : { $round: [{ $add: ['$remainingAmount', payment.amount] }, 2] },
              installmentsPaid: {
                $max: [0, { $subtract: [{ $ifNull: ['$installmentsPaid', 1] }, 1] }],
              },
            },
          },
          {
            $set: {
              status: {
                $cond: [
                  { $and: [{ $eq: ['$status', 'settled'] }, { $gt: ['$remainingAmount', 0] }] },
                  'active',
                  '$status',
                ],
              },
            },
          },
        ],
        { new: true }
      );

      if (!updatedDebt) {
        return res.status(404).json({ message: 'Debt record not found or unauthorized' });
      }

      return res.json({
        message: 'Payment reverted successfully and wallet ledger restored',
        debt: updatedDebt,
      });
    });
  } catch (err) {
    console.error('Error deleting debt payment:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 8. PUT /api/debts/:id
// Update debt details
// ─────────────────────────────────────────────────────────────
router.put('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid debt ID format' });
    }

    return await withDebtLock(req.params.id, async () => {
      const debt = await Debt.findOne({ _id: req.params.id, user: req.user });
      if (!debt) {
        return res.status(404).json({ message: 'Debt not found or unauthorized' });
      }

      const {
        title,
        counterparty,
        categoryType,
        repaymentType,
        dueDate,
        billingDay,
        notes,
        walletId,
        status,
      } = req.body;

      if (title && typeof title === 'string') debt.title = title.trim();
      if (counterparty && typeof counterparty === 'string') debt.counterparty = counterparty.trim();
      if (categoryType && ['gold_loan', 'personal', 'emi', 'credit_card', 'business', 'other'].includes(categoryType)) {
        debt.categoryType = categoryType;
      }
      if (repaymentType && ['emi', 'interest_only', 'flexible'].includes(repaymentType)) {
        debt.repaymentType = repaymentType;
      }
      if (dueDate !== undefined) {
        debt.dueDate = dueDate ? new Date(dueDate) : null;
      }
      if (billingDay !== undefined) {
        debt.billingDay = billingDay ? Math.min(31, Math.max(1, parseInt(billingDay, 10))) : undefined;
      }
      if (notes !== undefined) debt.notes = String(notes).trim();
      if (status && ['active', 'settled', 'defaulted', 'cancelled'].includes(status)) {
        debt.status = status;
      }

      if (walletId !== undefined) {
        if (walletId === null || walletId === '') {
          debt.wallet = undefined;
        } else {
          if (!mongoose.Types.ObjectId.isValid(walletId)) {
            return res.status(400).json({ message: 'Invalid wallet ID format' });
          }
          const walletDoc = await Wallet.findOne({ _id: walletId, user: req.user });
          if (!walletDoc) {
            return res.status(404).json({ message: 'Selected wallet not found or unauthorized' });
          }
          debt.wallet = walletDoc._id;
        }
      }

      const updated = await debt.save();
      await updated.populate('wallet', 'name currency isArchived');

      return res.json(updated);
    });
  } catch (err) {
    console.error('Error updating debt:', err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────
// 9. DELETE /api/debts/:id
// Delete debt and associated payments
// ─────────────────────────────────────────────────────────────
router.delete('/:id', auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid debt ID format' });
    }

    return await withDebtLock(req.params.id, async () => {
      // Atomically claim & delete the Debt first inside the per-debt lock
      const debt = await Debt.findOneAndDelete({ _id: req.params.id, user: req.user });
      if (!debt) {
        return res.status(404).json({ message: 'Debt not found or unauthorized' });
      }

      // Fetch payments to clean up any linked wallet transactions
      const payments = await DebtPayment.find({ debt: debt._id, user: req.user });
      const txIds = payments.map((p) => p.transaction).filter(Boolean);

      if (txIds.length > 0) {
        await Transaction.deleteMany({ _id: { $in: txIds } });
      }

      await DebtPayment.deleteMany({ debt: debt._id, user: req.user });

      return res.json({ message: 'Debt and associated payment history removed successfully' });
    });
  } catch (err) {
    console.error('Error deleting debt:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

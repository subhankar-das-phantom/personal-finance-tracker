const mongoose = require('mongoose');

const Schema = mongoose.Schema;

const debtSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Direction of debt: 'borrowed' (I owe money / liability) vs 'lent' (someone owes me / asset/receivable)
    type: {
      type: String,
      enum: ['borrowed', 'lent'],
      required: true,
      index: true,
    },
    // Nature of debt
    categoryType: {
      type: String,
      enum: ['gold_loan', 'personal', 'emi', 'credit_card', 'business', 'other'],
      default: 'personal',
    },
    repaymentType: {
      type: String,
      enum: ['emi', 'interest_only', 'flexible'],
      default: 'emi',
    },
    isPreexisting: {
      type: Boolean,
      default: false,
    },
    alreadyPaidAmount: {
      type: Number,
      default: 0,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    counterparty: {
      type: String,
      required: [true, 'Counterparty (Person, Bank or Lender) is required'],
      trim: true,
      maxlength: [120, 'Counterparty cannot exceed 120 characters'],
    },
    title: {
      type: String,
      required: [true, 'Debt or loan title is required'],
      trim: true,
      maxlength: [150, 'Title cannot exceed 150 characters'],
    },
    principalAmount: {
      type: Number,
      required: [true, 'Principal amount is required'],
      min: [0.01, 'Principal must be greater than 0'],
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    isEmi: {
      type: Boolean,
      default: false,
      index: true,
    },
    interestRate: {
      type: Number,
      default: 0, // Annual percentage e.g. 10.5%
      min: [0, 'Interest rate cannot be negative'],
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    interestType: {
      type: String,
      enum: ['none', 'reducing_balance', 'flat'],
      default: 'none',
    },
    tenureMonths: {
      type: Number,
      default: 1,
      min: [1, 'Tenure must be at least 1 month'],
    },
    emiAmount: {
      type: Number,
      default: 0,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    totalPayable: {
      type: Number,
      required: true,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    // Running denormalized aggregates to guarantee zero N+1 queries on reads
    totalPaid: {
      type: Number,
      default: 0,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    remainingAmount: {
      type: Number,
      required: true,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    installmentsPaid: {
      type: Number,
      default: 0,
    },
    startDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    dueDate: {
      type: Date, // Next due date or final maturity date
      required: false,
      index: true,
    },
    billingDay: {
      type: Number, // Day of month (1-31) for recurring EMI due date
      min: 1,
      max: 31,
    },
    status: {
      type: String,
      enum: ['active', 'settled', 'defaulted', 'cancelled'],
      default: 'active',
      index: true,
    },
    wallet: {
      type: Schema.Types.ObjectId,
      ref: 'Wallet',
      required: false,
    },
    notes: {
      type: String,
      maxlength: [1000, 'Notes cannot exceed 1000 characters'],
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Institutional Compound Indexes for High-Velocity Queries
debtSchema.index({ user: 1, status: 1, dueDate: 1 });
debtSchema.index({ user: 1, type: 1, status: 1 });
debtSchema.index({ user: 1, isEmi: 1, status: 1 });
debtSchema.index({ user: 1, wallet: 1 });
debtSchema.index({ counterparty: 'text', title: 'text' });

const Debt = mongoose.model('Debt', debtSchema);

module.exports = Debt;

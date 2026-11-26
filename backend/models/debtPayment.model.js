const mongoose = require('mongoose');

const Schema = mongoose.Schema;

const debtPaymentSchema = new Schema(
  {
    debt: {
      type: Schema.Types.ObjectId,
      ref: 'Debt',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Payment amount is required'],
      min: [0.01, 'Payment amount must be greater than 0'],
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    principalComponent: {
      type: Number,
      default: 0,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    interestComponent: {
      type: Number,
      default: 0,
      set: (val) => Math.round((Number(val) || 0) * 100) / 100,
    },
    wallet: {
      type: Schema.Types.ObjectId,
      ref: 'Wallet',
      required: false,
    },
    // Reference to auto-generated transaction document for dynamic wallet balance sync
    transaction: {
      type: Schema.Types.ObjectId,
      ref: 'Transaction',
      required: false,
    },
    paymentType: {
      type: String,
      enum: ['regular_emi', 'interest_only', 'partial', 'full_settlement', 'extra_principal'],
      default: 'regular_emi',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    idempotencyKey: {
      type: String,
      trim: true,
      sparse: true,
    },
  },
  {
    timestamps: true,
  }
);

debtPaymentSchema.index({ debt: 1, paymentDate: -1 });
debtPaymentSchema.index({ user: 1, paymentDate: -1 });
debtPaymentSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const DebtPayment = mongoose.model('DebtPayment', debtPaymentSchema);

module.exports = DebtPayment;

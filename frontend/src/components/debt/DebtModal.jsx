import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Building2,
  Calendar,
  Clock,
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Coins,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  Loader,
} from 'lucide-react';
import { useWallet } from '../../context/WalletContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatCurrency } from '../../utils/currency';
import Input from '../common/Input';

export const DebtModal = ({ isOpen, onClose, debt = null, onSave }) => {
  const { activeWallets } = useWallet();
  const { currency } = useCurrency();

  const [formData, setFormData] = useState({
    type: 'borrowed', // 'borrowed' | 'lent'
    repaymentType: 'emi', // 'emi' | 'interest_only' | 'flexible'
    categoryType: 'emi',
    counterparty: '',
    title: '',
    principalAmount: '',
    // Pre-existing ongoing loan
    isPreexisting: false,
    remainingAmount: '',
    alreadyPaidAmount: '',
    // Monthly payments
    emiAmount: '',
    billingDay: '5',
    tenureMonths: '12',
    isTenureUnknown: false,
    // End date
    hasNoEndDate: false,
    startDate: new Date().toISOString().split('T')[0],
    dueDate: '',
    // Optional rate calculation (Advanced)
    showAdvancedRate: false,
    interestRate: '',
    interestType: 'reducing_balance', // 'reducing_balance' | 'flat'
    // Wallet
    walletId: '',
    linkInitialTransaction: false,
    notes: '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);
  const prevDebtIdRef = useRef(null);

  useEffect(() => {
    const isOpening = isOpen && !wasOpenRef.current;
    const currentDebtId = debt?._id || null;
    const debtChanged = currentDebtId !== prevDebtIdRef.current;

    if (isOpen && (isOpening || debtChanged)) {
      if (debt) {
        const repType =
          debt.repaymentType ||
          (debt.categoryType === 'gold_loan'
            ? 'interest_only'
            : debt.isEmi
            ? 'emi'
            : 'flexible');

        setFormData({
          type: debt.type || 'borrowed',
          repaymentType: repType,
          categoryType:
            debt.categoryType ||
            (repType === 'interest_only' ? 'gold_loan' : repType === 'emi' ? 'emi' : 'personal'),
          counterparty: debt.counterparty || '',
          title: debt.title || '',
          principalAmount: debt.principalAmount ? String(debt.principalAmount) : '',
          isPreexisting: Boolean(debt.isPreexisting),
          remainingAmount: debt.remainingAmount ? String(debt.remainingAmount) : '',
          alreadyPaidAmount: debt.alreadyPaidAmount ? String(debt.alreadyPaidAmount) : '',
          emiAmount: debt.emiAmount ? String(debt.emiAmount) : '',
          billingDay: debt.billingDay ? String(debt.billingDay) : '5',
          tenureMonths: debt.tenureMonths ? String(debt.tenureMonths) : '12',
          isTenureUnknown: !debt.tenureMonths || debt.tenureMonths === 0,
          hasNoEndDate: !debt.dueDate,
          startDate: debt.startDate
            ? new Date(debt.startDate).toISOString().split('T')[0]
            : new Date().toISOString().split('T')[0],
          dueDate: debt.dueDate ? new Date(debt.dueDate).toISOString().split('T')[0] : '',
          showAdvancedRate: Boolean(debt.interestRate && debt.interestRate > 0),
          interestRate: debt.interestRate ? String(debt.interestRate) : '',
          interestType: debt.interestType || 'reducing_balance',
          walletId: debt.wallet?._id || debt.wallet || '',
          linkInitialTransaction: false,
          notes: debt.notes || '',
        });
      } else {
        setFormData({
          type: 'borrowed',
          repaymentType: 'emi',
          categoryType: 'emi',
          counterparty: '',
          title: '',
          principalAmount: '',
          isPreexisting: false,
          remainingAmount: '',
          alreadyPaidAmount: '',
          emiAmount: '',
          billingDay: '5',
          tenureMonths: '12',
          isTenureUnknown: false,
          hasNoEndDate: false,
          startDate: new Date().toISOString().split('T')[0],
          dueDate: '',
          showAdvancedRate: false,
          interestRate: '',
          interestType: 'reducing_balance',
          walletId: activeWallets[0]?._id || '',
          linkInitialTransaction: false,
          notes: '',
        });
      }
      setErrors({});
    }

    wasOpenRef.current = isOpen;
    prevDebtIdRef.current = currentDebtId;
  }, [isOpen, debt, activeWallets]);

  // Populate default wallet if activeWallets resolves asynchronously after modal opens
  useEffect(() => {
    if (isOpen && !debt && activeWallets.length > 0) {
      setFormData((prev) => {
        if (prev.walletId) return prev;
        return { ...prev, walletId: activeWallets[0]._id };
      });
    }
  }, [isOpen, debt, activeWallets]);

  // Close on Escape unless submitting
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const handleChange = (field, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };

      // Keep categoryType aligned with repaymentType
      if (field === 'repaymentType') {
        if (value === 'interest_only') {
          updated.categoryType = 'gold_loan';
          updated.hasNoEndDate = true;
        } else if (value === 'emi') {
          updated.categoryType = 'emi';
          updated.hasNoEndDate = false;
        } else {
          updated.categoryType = 'personal';
          updated.hasNoEndDate = true;
        }
      }

      // If user inputs remaining amount on pre-existing loan, auto-calculate already paid
      if (field === 'remainingAmount') {
        const p = parseFloat(updated.principalAmount) || 0;
        const rem = parseFloat(value) || 0;
        if (p > 0 && rem >= 0 && rem <= p) {
          updated.alreadyPaidAmount = String(Math.round((p - rem) * 100) / 100);
        }
      }

      // If user inputs already paid, auto-calculate remaining amount
      if (field === 'alreadyPaidAmount') {
        const p = parseFloat(updated.principalAmount) || 0;
        const paid = parseFloat(value) || 0;
        if (p > 0 && paid >= 0 && paid <= p) {
          updated.remainingAmount = String(Math.round((p - paid) * 100) / 100);
        }
      }

      return updated;
    });

    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  // Optional rate-based auto calculation
  const calculatedEmiFromRate = useMemo(() => {
    const principal = parseFloat(formData.principalAmount) || 0;
    const rate = parseFloat(formData.interestRate) || 0;
    const tenure = Math.max(1, parseInt(formData.tenureMonths, 10) || 1);

    if (principal <= 0 || rate <= 0) return 0;

    if (formData.repaymentType === 'interest_only') {
      return Math.round(((principal * (rate / 100)) / 12) * 100) / 100;
    }

    if (formData.interestType === 'reducing_balance') {
      const monthlyRate = rate / 12 / 100;
      const emi =
        (principal * monthlyRate * Math.pow(1 + monthlyRate, tenure)) /
        (Math.pow(1 + monthlyRate, tenure) - 1);
      return Math.round(emi * 100) / 100;
    }

    const totalInterest = principal * (rate / 100) * (tenure / 12);
    return Math.round(((principal + totalInterest) / tenure) * 100) / 100;
  }, [
    formData.principalAmount,
    formData.interestRate,
    formData.tenureMonths,
    formData.repaymentType,
    formData.interestType,
  ]);

  const applyCalculatedEmi = () => {
    if (calculatedEmiFromRate > 0) {
      handleChange('emiAmount', String(calculatedEmiFromRate));
    }
  };

  const validate = () => {
    const errs = {};
    if (!formData.counterparty.trim()) {
      errs.counterparty = 'Enter a person or lender name';
    }
    if (!formData.title.trim()) {
      errs.title = 'Enter a short title';
    }
    const p = parseFloat(formData.principalAmount);
    if (isNaN(p) || p <= 0) {
      errs.principalAmount = 'Enter a valid loan amount';
    }

    if (formData.repaymentType === 'emi') {
      const emi = parseFloat(formData.emiAmount);
      if (isNaN(emi) || emi <= 0) {
        errs.emiAmount = 'Enter monthly EMI amount';
      }
    } else if (formData.repaymentType === 'interest_only') {
      const emi = parseFloat(formData.emiAmount);
      if (isNaN(emi) || emi <= 0) {
        errs.emiAmount = 'Enter monthly interest amount';
      }
    }

    if (formData.isPreexisting) {
      const rem = parseFloat(formData.remainingAmount);
      if (isNaN(rem) || rem < 0 || rem > p) {
        errs.remainingAmount = `Remaining balance must be between 0 and ${p}`;
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const principal = parseFloat(formData.principalAmount);
      const emi = parseFloat(formData.emiAmount) || 0;
      const tenure = formData.isTenureUnknown ? 0 : parseInt(formData.tenureMonths, 10) || 1;
      const rate = parseFloat(formData.interestRate) || 0;

      const payload = {
        type: formData.type,
        repaymentType: formData.repaymentType,
        categoryType: formData.categoryType,
        counterparty: formData.counterparty.trim(),
        title: formData.title.trim(),
        principalAmount: principal,
        isEmi: formData.repaymentType === 'emi' || formData.repaymentType === 'interest_only',
        emiAmount: emi,
        billingDay: parseInt(formData.billingDay, 10) || 5,
        tenureMonths: tenure,
        interestRate: rate,
        interestType: rate > 0 ? formData.interestType : 'none',
        startDate: formData.startDate,
        dueDate: formData.hasNoEndDate || !formData.dueDate ? null : formData.dueDate,
        isPreexisting: formData.isPreexisting,
        alreadyPaidAmount: formData.isPreexisting ? parseFloat(formData.alreadyPaidAmount) || 0 : 0,
        remainingAmount:
          formData.isPreexisting && formData.remainingAmount
            ? parseFloat(formData.remainingAmount)
            : undefined,
        walletId: formData.walletId || undefined,
        linkInitialTransaction: formData.isPreexisting ? false : formData.linkInitialTransaction,
        notes: formData.notes.trim(),
      };

      await onSave(payload);
      onClose();
    } catch (err) {
      setErrors({ form: err.response?.data?.message || err.message || 'Failed to save loan' });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/70"
      />

      {/* Modal Window */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="debt-modal-title"
        className="relative w-full max-w-xl bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl shadow-xl z-10 max-h-[90vh] flex flex-col overflow-hidden p-0"
      >
        {/* Pinned Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-white/[0.06] shrink-0">
          <h2
            id="debt-modal-title"
            className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white tracking-tight"
          >
            {debt ? 'Edit Loan' : 'Add Loan / EMI'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4 pointer-events-none" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
            {errors.form && (
              <div
                role="alert"
                className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errors.form}</span>
              </div>
            )}

            {/* Direction */}
            <div>
              <span
                id="debt-direction-label"
                className="block text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5"
              >
                Direction
              </span>
              <div role="group" aria-labelledby="debt-direction-label" className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleChange('type', 'borrowed')}
                  className={`min-h-[38px] px-3 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                    formData.type === 'borrowed'
                      ? 'border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400 ring-1 ring-rose-500/30'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <ArrowDownLeft className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">I Borrowed</div>
                    <div className="text-[11px] opacity-75 leading-tight">I owe</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleChange('type', 'lent')}
                  className={`min-h-[38px] px-3 py-2 rounded-xl border text-left flex items-center gap-2 transition-colors cursor-pointer ${
                    formData.type === 'lent'
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/30'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight">I Lent</div>
                    <div className="text-[11px] opacity-75 leading-tight">Owed to me</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Repayment Style */}
            <div>
              <span
                id="debt-repayment-label"
                className="block text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5"
              >
                Repayment
              </span>
              <div role="group" aria-labelledby="debt-repayment-label" className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleChange('repaymentType', 'emi')}
                  className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    formData.repaymentType === 'emi'
                      ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/30'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span className="truncate">Monthly EMI</span>
                  </div>
                  <div className="text-[10px] opacity-75 mt-0.5 truncate">Fixed monthly</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleChange('repaymentType', 'interest_only')}
                  className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    formData.repaymentType === 'interest_only'
                      ? 'border-amber-500 bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Coins className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span className="truncate">Gold Loan</span>
                  </div>
                  <div className="text-[10px] opacity-75 mt-0.5 truncate">Interest only</div>
                </button>

                <button
                  type="button"
                  onClick={() => handleChange('repaymentType', 'flexible')}
                  className={`min-h-[38px] px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    formData.repaymentType === 'flexible'
                      ? 'border-purple-500 bg-purple-500/10 text-purple-600 dark:text-purple-400 ring-1 ring-purple-500/30'
                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <History className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                    <span className="truncate">Pay Anytime</span>
                  </div>
                  <div className="text-[10px] opacity-75 mt-0.5 truncate">Flexible</div>
                </button>
              </div>
            </div>

            {/* Basic Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="With (Person / Bank)"
                placeholder="e.g. HDFC Bank, Muthoot"
                icon={Building2}
                value={formData.counterparty}
                onChange={(e) => handleChange('counterparty', e.target.value)}
                error={errors.counterparty}
              />
              <Input
                label="Title"
                placeholder="e.g. iPhone EMI, Gold Loan"
                value={formData.title}
                onChange={(e) => handleChange('title', e.target.value)}
                error={errors.title}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Principal"
                type="number"
                step="0.01"
                placeholder="0.00"
                value={formData.principalAmount}
                onChange={(e) => handleChange('principalAmount', e.target.value)}
                error={errors.principalAmount}
              />
              <Input
                label="Start Date"
                type="date"
                icon={Calendar}
                value={formData.startDate}
                onChange={(e) => handleChange('startDate', e.target.value)}
              />
            </div>

            {/* Pre-existing Toggle */}
            <div className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#151c2a]/70">
              <label htmlFor="debt-preexisting" className="flex items-center gap-2.5 cursor-pointer">
                <input
                  id="debt-preexisting"
                  type="checkbox"
                  checked={formData.isPreexisting}
                  onChange={(e) => handleChange('isPreexisting', e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Already started before today?
                </span>
              </label>

              {formData.isPreexisting && (
                <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 dark:border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Current Remaining Balance"
                    type="number"
                    step="0.01"
                    placeholder="e.g. 35000"
                    value={formData.remainingAmount}
                    onChange={(e) => handleChange('remainingAmount', e.target.value)}
                    error={errors.remainingAmount}
                  />
                  <Input
                    label="Already Paid Before Today"
                    type="number"
                    step="0.01"
                    placeholder="e.g. 15000"
                    value={formData.alreadyPaidAmount}
                    onChange={(e) => handleChange('alreadyPaidAmount', e.target.value)}
                  />
                </div>
              )}
            </div>

            {/* Case A: Monthly EMI Details */}
            {formData.repaymentType === 'emi' && (
              <div className="p-3 rounded-xl border border-blue-500/20 bg-blue-50/40 dark:bg-[#131b2c] space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400">
                  <Clock className="w-3.5 h-3.5" />
                  <span>EMI Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="debt-emi-amount"
                      className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1"
                    >
                      Monthly EMI Amount *
                    </label>
                    <input
                      id="debt-emi-amount"
                      type="number"
                      step="0.01"
                      placeholder="e.g. 4500"
                      value={formData.emiAmount}
                      onChange={(e) => handleChange('emiAmount', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs font-mono font-bold focus:border-blue-500 focus:outline-none"
                    />
                    {errors.emiAmount && (
                      <p role="alert" className="text-[10px] text-rose-500 mt-1">
                        {errors.emiAmount}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="debt-tenure-months"
                      className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1"
                    >
                      Total Months
                    </label>
                    <input
                      id="debt-tenure-months"
                      type="number"
                      min="1"
                      disabled={formData.isTenureUnknown}
                      placeholder="e.g. 12"
                      value={formData.isTenureUnknown ? '' : formData.tenureMonths}
                      onChange={(e) => handleChange('tenureMonths', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none disabled:opacity-50"
                    />
                    <label htmlFor="debt-tenure-unknown" className="flex items-center gap-1.5 mt-1 cursor-pointer">
                      <input
                        id="debt-tenure-unknown"
                        type="checkbox"
                        checked={formData.isTenureUnknown}
                        onChange={(e) => handleChange('isTenureUnknown', e.target.checked)}
                        className="rounded text-blue-600"
                      />
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Unknown tenure
                      </span>
                    </label>
                  </div>

                  <div>
                    <label
                      htmlFor="debt-emi-billing-day"
                      className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1"
                    >
                      Due day (1–31)
                    </label>
                    <input
                      id="debt-emi-billing-day"
                      type="number"
                      min="1"
                      max="31"
                      placeholder="5"
                      value={formData.billingDay}
                      onChange={(e) => handleChange('billingDay', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Collapsible Interest Rate % */}
                <div>
                  <button
                    type="button"
                    onClick={() => handleChange('showAdvancedRate', !formData.showAdvancedRate)}
                    className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <span>
                      {formData.showAdvancedRate
                        ? 'Hide exact interest rate'
                        : '+ Know exact interest rate %?'}
                    </span>
                    {formData.showAdvancedRate ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {formData.showAdvancedRate && (
                    <div className="mt-2 p-2.5 rounded-xl bg-white dark:bg-[#0b0e17] border border-slate-200 dark:border-white/10 space-y-2">
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label
                            htmlFor="debt-interest-rate"
                            className="block text-[10px] font-mono uppercase text-slate-400 mb-1"
                          >
                            Annual Rate %
                          </label>
                          <input
                            id="debt-interest-rate"
                            type="number"
                            step="0.1"
                            placeholder="e.g. 10.5"
                            value={formData.interestRate}
                            onChange={(e) => handleChange('interestRate', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#151c2a] text-xs"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="debt-interest-type"
                            className="block text-[10px] font-mono uppercase text-slate-400 mb-1"
                          >
                            Interest Method
                          </label>
                          <select
                            id="debt-interest-type"
                            value={formData.interestType}
                            onChange={(e) => handleChange('interestType', e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#151c2a] text-xs"
                          >
                            <option value="reducing_balance">Reducing Balance</option>
                            <option value="flat">Flat Rate</option>
                          </select>
                        </div>
                      </div>

                      {calculatedEmiFromRate > 0 && (
                        <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-100 dark:border-white/5">
                          <span>
                            Calculated EMI:{' '}
                            <strong>{formatCurrency(calculatedEmiFromRate, currency)}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={applyCalculatedEmi}
                            className="h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Use this EMI
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Case B: Gold Loan / Interest-Only Details */}
            {formData.repaymentType === 'interest_only' && (
              <div className="p-3 rounded-xl border border-amber-500/20 bg-amber-50/40 dark:bg-[#1d1911] space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                  <Coins className="w-3.5 h-3.5" />
                  <span>Gold Loan Details</span>
                </div>

                <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>Payments cover monthly interest only; principal stays until closed.</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="debt-gold-interest"
                      className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1"
                    >
                      Monthly Interest Amount *
                    </label>
                    <input
                      id="debt-gold-interest"
                      type="number"
                      step="0.01"
                      placeholder="e.g. 850"
                      value={formData.emiAmount}
                      onChange={(e) => handleChange('emiAmount', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs font-mono font-bold focus:border-amber-500 focus:outline-none"
                    />
                    {errors.emiAmount && (
                      <p role="alert" className="text-[10px] text-rose-500 mt-1">
                        {errors.emiAmount}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="debt-gold-billing-day"
                      className="block text-[11px] font-bold text-slate-700 dark:text-zinc-300 mb-1"
                    >
                      Due day (1–31)
                    </label>
                    <input
                      id="debt-gold-billing-day"
                      type="number"
                      min="1"
                      max="31"
                      placeholder="10"
                      value={formData.billingDay}
                      onChange={(e) => handleChange('billingDay', e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <label htmlFor="debt-gold-no-end" className="flex items-center gap-2 cursor-pointer">
                  <input
                    id="debt-gold-no-end"
                    type="checkbox"
                    checked={formData.hasNoEndDate}
                    onChange={(e) => handleChange('hasNoEndDate', e.target.checked)}
                    className="rounded text-amber-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-zinc-300">
                    No fixed end date
                  </span>
                </label>

                {!formData.hasNoEndDate && (
                  <Input
                    label="End Date"
                    type="date"
                    value={formData.dueDate}
                    onChange={(e) => handleChange('dueDate', e.target.value)}
                  />
                )}
              </div>
            )}

            {/* Case C: Pay Anytime / Flexible */}
            {formData.repaymentType === 'flexible' && (
              <div className="p-3 rounded-xl border border-purple-500/20 bg-purple-50/40 dark:bg-[#1a1324] space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400">
                  <History className="w-3.5 h-3.5" />
                  <span>Flexible Schedule</span>
                </div>

                <label htmlFor="debt-flex-no-end" className="flex items-center gap-2 cursor-pointer">
                  <input
                    id="debt-flex-no-end"
                    type="checkbox"
                    checked={formData.hasNoEndDate}
                    onChange={(e) => handleChange('hasNoEndDate', e.target.checked)}
                    className="rounded text-purple-600"
                  />
                  <span className="text-xs text-slate-700 dark:text-zinc-300">
                    No fixed due date
                  </span>
                </label>

                {!formData.hasNoEndDate && (
                  <Input
                    label="Due Date"
                    type="date"
                    value={formData.dueDate}
                    onChange={(e) => handleChange('dueDate', e.target.value)}
                  />
                )}
              </div>
            )}

            {/* Wallet (Optional) */}
            <div>
              <label
                htmlFor="debt-wallet-id"
                className="block text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-1.5"
              >
                Wallet (Optional)
              </label>
              <select
                id="debt-wallet-id"
                value={formData.walletId}
                onChange={(e) => handleChange('walletId', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none"
              >
                <option value="">Not linked to any wallet</option>
                {activeWallets.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.name} ({formatCurrency(w.balance, currency)})
                  </option>
                ))}
              </select>
            </div>

            {/* Initial cash disbursement option (ONLY if fresh new loan, NOT pre-existing) */}
            {!debt && !formData.isPreexisting && formData.walletId && (
              <label
                htmlFor="debt-link-initial"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#151c2a]/50 cursor-pointer"
              >
                <input
                  id="debt-link-initial"
                  type="checkbox"
                  checked={formData.linkInitialTransaction}
                  onChange={(e) => handleChange('linkInitialTransaction', e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {formData.type === 'borrowed'
                    ? 'Deposit into wallet today'
                    : 'Deduct from wallet today'}
                </span>
              </label>
            )}

            {/* Notes */}
            <div>
              <label
                htmlFor="debt-notes"
                className="block text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider mb-1"
              >
                Notes
              </label>
              <textarea
                id="debt-notes"
                rows="2"
                placeholder="Receipt # or terms (optional)"
                value={formData.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none placeholder-slate-400 resize-none"
              />
            </div>
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-100 dark:border-white/[0.06] bg-slate-50/70 dark:bg-[#0d111a] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-9 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              {isSubmitting ? (
                <>
                  <Loader className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{debt ? 'Save Changes' : 'Save Loan'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DebtModal;

import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Calendar,
  AlertCircle,
  Receipt,
  Sparkles,
  Coins,
  Info,
} from 'lucide-react';
import { useWallet } from '../../context/WalletContext';
import { useCurrency } from '../../context/CurrencyContext';
import { formatCurrency } from '../../utils/currency';
import Input from '../common/Input';
import Button from '../common/Button';

export const RepaymentModal = ({ isOpen, onClose, debt, onPaymentRecorded }) => {
  const { activeWallets } = useWallet();
  const { currency } = useCurrency();

  const isGoldLoan =
    debt?.repaymentType === 'interest_only' || debt?.categoryType === 'gold_loan';

  const [paymentMode, setPaymentMode] = useState('interest'); // 'interest' | 'principal' (for gold loan)
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [walletId, setWalletId] = useState('');
  const [paymentType, setPaymentType] = useState('regular_emi');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);
  const idempotencyKeyRef = useRef('');
  const wasOpenRef = useRef(false);
  const prevDebtIdRef = useRef(null);

  useEffect(() => {
    const isOpening = isOpen && !wasOpenRef.current;
    const currentDebtId = debt?._id || null;
    const debtChanged = currentDebtId !== prevDebtIdRef.current;

    if (isOpen && debt && (isOpening || debtChanged)) {
      idempotencyKeyRef.current = `pay-${debt._id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (isGoldLoan) {
        setPaymentMode('interest');
        setPaymentType('interest_only');
        setAmount(debt.emiAmount ? String(debt.emiAmount) : '');
      } else if (debt.isEmi) {
        setPaymentType('regular_emi');
        const suggested =
          debt.emiAmount > 0
            ? Math.min(debt.emiAmount, debt.remainingAmount)
            : debt.remainingAmount;
        setAmount(suggested ? String(suggested) : '');
      } else {
        setPaymentType('partial');
        setAmount(debt.remainingAmount ? String(debt.remainingAmount) : '');
      }

      setWalletId(debt.wallet?._id || debt.wallet || (activeWallets[0]?._id || ''));
      setPaymentDate(new Date().toISOString().split('T')[0]);
      setNotes('');
      setError('');
    }

    wasOpenRef.current = isOpen;
    prevDebtIdRef.current = currentDebtId;
  }, [isOpen, debt, isGoldLoan, activeWallets]);

  // Close on Escape unless submitting
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmittingRef.current) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // When switching payment mode in gold loan
  const handleGoldLoanModeSwitch = (mode) => {
    setPaymentMode(mode);
    if (mode === 'interest') {
      setPaymentType('interest_only');
      setAmount(debt.emiAmount ? String(debt.emiAmount) : '');
    } else {
      setPaymentType('full_settlement');
      setAmount(debt.remainingAmount ? String(debt.remainingAmount) : '');
    }
    setError('');
  };

  if (!isOpen || !debt) return null;

  const isBorrow = debt.type === 'borrowed';
  const selectedWallet = activeWallets.find((w) => w._id === walletId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    const payNum = parseFloat(amount);
    if (isNaN(payNum) || payNum <= 0) {
      setError('Please enter a valid payment amount greater than 0');
      return;
    }

    // For principal payments, validate not exceeding remaining balance
    if (paymentType !== 'interest_only' && payNum > debt.remainingAmount + 0.05) {
      setError(
        `Amount cannot exceed remaining balance (${formatCurrency(debt.remainingAmount, currency)})`
      );
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setError('');

    try {
      await onPaymentRecorded(debt._id, {
        amount: payNum,
        paymentDate,
        walletId: walletId || undefined,
        paymentType,
        notes,
        idempotencyKey: idempotencyKeyRef.current,
      });
      idempotencyKeyRef.current = `pay-${debt._id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to record payment');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/70"
      />

      {/* Modal Window */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="repayment-modal-title"
        className="relative w-full max-w-md bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl shadow-xl p-4 sm:p-5 z-10 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.06] mb-3.5">
          <div className="min-w-0">
            <h2
              id="repayment-modal-title"
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Receipt className="w-4 h-4 text-blue-500 shrink-0" />
              <span>
                {isGoldLoan
                  ? 'Pay Gold Loan'
                  : debt.isEmi
                  ? 'Record Monthly EMI'
                  : 'Record Repayment'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
              {debt.title} • {debt.counterparty}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4 pointer-events-none" />
          </button>
        </div>

        {/* Outstanding Balance Banner */}
        <div className="mb-3.5 p-3 rounded-xl bg-slate-50 dark:bg-[#151c2a] border border-slate-200/80 dark:border-white/[0.06] flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase text-slate-400 dark:text-zinc-400">
              {isGoldLoan ? 'Principal Loan Amount' : 'Remaining Balance'}
            </span>
            <div className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {formatCurrency(debt.remainingAmount, currency)}
            </div>
          </div>
          {debt.emiAmount > 0 && (
            <div className="text-right">
              <span className="text-[10px] font-mono uppercase text-slate-400 dark:text-zinc-400">
                {isGoldLoan ? 'Monthly Interest' : 'Monthly EMI'}
              </span>
              <div
                className={`text-xs font-mono font-semibold tabular-nums ${
                  isGoldLoan
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-blue-600 dark:text-blue-400'
                }`}
              >
                {formatCurrency(debt.emiAmount, currency)}
              </div>
            </div>
          )}
        </div>

        {/* Gold Loan Mode Selector */}
        {isGoldLoan && (
          <div className="mb-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0c101a] border border-slate-200/70 dark:border-white/5">
            <button
              type="button"
              onClick={() => handleGoldLoanModeSwitch('interest')}
              className={`min-h-[36px] h-9 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                paymentMode === 'interest'
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Monthly Interest</span>
            </button>

            <button
              type="button"
              onClick={() => handleGoldLoanModeSwitch('principal')}
              className={`min-h-[36px] h-9 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                paymentMode === 'principal'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              <span>Pay Principal</span>
            </button>
          </div>
        )}

        {/* Helper Banner */}
        {isGoldLoan && paymentMode === 'interest' && (
          <div className="mb-3 p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Advances next due date by 1 month; principal remains unchanged.
            </span>
          </div>
        )}
        {isGoldLoan && paymentMode === 'principal' && (
          <div className="mb-3 p-2.5 rounded-lg bg-blue-500/10 border border-blue-500/20 text-xs text-blue-800 dark:text-blue-300 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>Reduces your principal loan balance directly.</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Amount */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="repayment-amount"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider"
              >
                Payment Amount
              </label>
              {!isGoldLoan && (
                <button
                  type="button"
                  onClick={() => setAmount(String(debt.remainingAmount))}
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  Pay Full Balance
                </button>
              )}
            </div>
            <Input
              id="repayment-amount"
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              required
            />
          </div>

          {/* Date & Payment Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              id="repayment-date"
              label="Payment Date"
              type="date"
              icon={Calendar}
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              required
            />

            <div>
              <label
                htmlFor="repayment-type"
                className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5"
              >
                Payment Type
              </label>
              <select
                id="repayment-type"
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none"
              >
                {isGoldLoan ? (
                  <>
                    <option value="interest_only">Monthly Interest Only</option>
                    <option value="extra_principal">Principal Prepayment</option>
                    <option value="full_settlement">Full Settlement</option>
                  </>
                ) : debt.isEmi ? (
                  <>
                    <option value="regular_emi">Regular Monthly EMI</option>
                    <option value="partial">Custom Partial Payment</option>
                    <option value="extra_principal">Extra Principal Prepayment</option>
                    <option value="full_settlement">Full Loan Settlement</option>
                  </>
                ) : (
                  <>
                    <option value="partial">Partial Repayment</option>
                    <option value="full_settlement">Full Settlement</option>
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Wallet Selection */}
          <div>
            <label
              htmlFor="repayment-wallet"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1.5"
            >
              Wallet
            </label>
            <select
              id="repayment-wallet"
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none"
            >
              <option value="">Not linked to any wallet</option>
              {activeWallets.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.name} ({formatCurrency(w.balance, currency)})
                </option>
              ))}
            </select>

            {selectedWallet ? (
              <p className="text-[11px] text-blue-600 dark:text-blue-400 mt-1 flex items-center gap-1">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>
                  {isBorrow
                    ? `Deducts ${formatCurrency(amount || 0, currency)} from "${selectedWallet.name}"`
                    : `Deposits ${formatCurrency(amount || 0, currency)} into "${selectedWallet.name}"`}
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1">
                Tracks repayment record only; no wallet modified.
              </p>
            )}
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="repayment-notes"
              className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 uppercase tracking-wider mb-1"
            >
              Note (Optional)
            </label>
            <input
              id="repayment-notes"
              type="text"
              placeholder="e.g. UPI ref, Bank ref"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white text-xs focus:border-blue-500 focus:outline-none placeholder-slate-400"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-white/[0.06]">
            <Button
              variant="outline"
              size="sm"
              className="!min-h-0 h-9 px-3.5 whitespace-nowrap"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="!min-h-0 h-9 px-4 whitespace-nowrap"
              isLoading={isSubmitting}
            >
              Confirm Payment
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RepaymentModal;

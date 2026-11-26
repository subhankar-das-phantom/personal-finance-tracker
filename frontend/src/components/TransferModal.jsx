import React, { useState, useEffect, useRef } from 'react';
import { motion as Motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ArrowLeftRight,
  ArrowRight,
  ArrowDown,
  Wallet,
  AlertCircle,
  CheckCircle2,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { useWallet } from '../context/WalletContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';

const TransferModal = ({ isOpen, onClose }) => {
  const { activeWallets, activeWalletId, createTransfer } = useWallet();
  const { currency } = useCurrency();

  const [fromWalletId, setFromWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const wasOpenRef = useRef(false);

  // Reset form fields only when modal is first opened
  useEffect(() => {
    const isOpening = isOpen && !wasOpenRef.current;
    if (isOpening) {
      setError('');
      setSuccess('');
      setAmount('');
      setDescription('');
      setDate(new Date().toISOString().split('T')[0]);
      setFromWalletId('');
      setToWalletId('');
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Populate default source/destination wallets once activeWallets is available
  useEffect(() => {
    if (!isOpen || activeWallets.length === 0) return;

    const preferredFrom =
      activeWalletId &&
      activeWalletId !== 'all' &&
      activeWallets.some((w) => w._id === activeWalletId)
        ? activeWalletId
        : activeWallets[0]._id;

    const resolvedFrom = fromWalletId || preferredFrom;
    if (!fromWalletId) {
      setFromWalletId(resolvedFrom);
    }

    if (!toWalletId || toWalletId === resolvedFrom) {
      const dest = activeWallets.find((w) => w._id !== resolvedFrom);
      if (dest?._id && dest._id !== toWalletId) {
        setToWalletId(dest._id);
      }
    }
  }, [isOpen, activeWallets, activeWalletId, fromWalletId, toWalletId]);

  useEffect(() => {
    if (!isOpen) return;
    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, isSubmitting]);

  const fromWallet = activeWallets.find((w) => w._id === fromWalletId);
  const toWallet = activeWallets.find((w) => w._id === toWalletId);

  const numAmount = parseFloat(amount) || 0;
  const isOverdraft = fromWallet && numAmount > 0 && fromWallet.balance < numAmount;

  const locale = currency?.locale || 'en-IN';
  const defaultCode = currency?.code || 'INR';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!fromWalletId || !toWalletId) {
      setError('Please select both source and destination wallets');
      return;
    }

    if (fromWalletId === toWalletId) {
      setError('Source and destination wallets must be different');
      return;
    }

    if (numAmount <= 0) {
      setError('Transfer amount must be greater than 0');
      return;
    }

    // Client idempotency key to prevent accidental duplicate submission
    const idempotencyKey = `transfer_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    try {
      setIsSubmitting(true);
      await createTransfer({
        fromWalletId,
        toWalletId,
        amount: numAmount,
        date: date ? new Date(date) : new Date(),
        description: description.trim(),
        idempotencyKey,
      });

      setSuccess(
        `Transferred ${formatCurrency(numAmount, locale, fromWallet?.currency || defaultCode)} from ${fromWallet?.name} to ${toWallet?.name}.`
      );
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to complete transfer');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop */}
          <Motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="fixed inset-0 bg-black/70"
            onClick={() => {
              if (!isSubmitting) onClose();
            }}
          />
          {/* Centering Wrapper */}
          <div className="min-h-full flex items-center justify-center p-4 sm:p-6 relative pointer-events-none">
            <Motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="transfer-modal-title"
              initial={{ opacity: 0, scale: 0.97, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="relative w-full max-w-lg bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/10 overflow-hidden pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="px-6 py-4 sm:py-5 border-b border-slate-200 dark:border-white/[0.06] flex items-center justify-between bg-slate-50/80 dark:bg-[#161c2b]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/10 dark:bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-cyan-400 shrink-0">
                    <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3
                      id="transfer-modal-title"
                      className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
                    >
                      Transfer Funds
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                      Move money between your personal wallets
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="w-8 h-8 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-50"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4 pointer-events-none" aria-hidden="true" />
                </button>
              </div>

              {/* Feedback Messages */}
              {error && (
                <div
                  role="alert"
                  className="mx-6 mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs sm:text-sm flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div
                  role="status"
                  className="mx-6 mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{success}</span>
                </div>
              )}

              {/* Form Body */}
              {activeWallets.length < 2 ? (
                <div className="p-8 text-center">
                  <Wallet className="w-10 h-10 mx-auto text-slate-400 dark:text-zinc-500 mb-3" aria-hidden="true" />
                  <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mb-1">
                    At least two active wallets required
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mb-5">
                    Create another wallet in Manage Wallets before transferring funds.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-9 px-4 rounded-xl bg-blue-600 text-white text-xs font-semibold hover:bg-blue-500 transition-colors inline-flex items-center justify-center cursor-pointer whitespace-nowrap"
                  >
                    Close
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  <div className="p-5 sm:p-6 space-y-4">
                    {/* Source -> Destination Selection */}
                    <div className="flex flex-col sm:grid sm:grid-cols-11 items-center gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#0b0e17] border border-slate-200/80 dark:border-white/[0.07]">
                      {/* Source Column */}
                      <div className="w-full sm:col-span-5">
                        <label
                          htmlFor="transfer-from-wallet"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5"
                        >
                          From Wallet
                        </label>
                        <select
                          id="transfer-from-wallet"
                          value={fromWalletId}
                          onChange={(e) => setFromWalletId(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141e] text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                        >
                          {activeWallets.map((w) => (
                            <option key={w._id} value={w._id} disabled={w._id === toWalletId}>
                              {w.name} ({formatCurrency(w.balance, locale, w.currency || defaultCode)})
                            </option>
                          ))}
                        </select>
                        {fromWallet && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 truncate">
                            Available:{' '}
                            <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                              {formatCurrency(fromWallet.balance, locale, fromWallet.currency || defaultCode)}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Arrow Indicator */}
                      <div className="w-full sm:col-span-1 flex justify-center py-0.5 sm:py-0">
                        <div className="w-7 h-7 rounded-full bg-slate-200/70 dark:bg-[#161c2b] border border-slate-300/60 dark:border-white/10 flex items-center justify-center text-blue-600 dark:text-cyan-400">
                          <ArrowRight className="w-3.5 h-3.5 hidden sm:block" aria-hidden="true" />
                          <ArrowDown className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
                        </div>
                      </div>

                      {/* Destination Column */}
                      <div className="w-full sm:col-span-5">
                        <label
                          htmlFor="transfer-to-wallet"
                          className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5"
                        >
                          To Wallet
                        </label>
                        <select
                          id="transfer-to-wallet"
                          value={toWalletId}
                          onChange={(e) => setToWalletId(e.target.value)}
                          className="w-full px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#10141e] text-slate-900 dark:text-white outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                        >
                          {activeWallets.map((w) => (
                            <option key={w._id} value={w._id} disabled={w._id === fromWalletId}>
                              {w.name} ({formatCurrency(w.balance, locale, w.currency || defaultCode)})
                            </option>
                          ))}
                        </select>
                        {toWallet && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 truncate">
                            Current:{' '}
                            <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                              {formatCurrency(toWallet.balance, locale, toWallet.currency || defaultCode)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Overdraft Warning Banner */}
                    {isOverdraft && (
                      <div
                        role="status"
                        className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <span>
                          Transfer amount ({formatCurrency(numAmount, locale, fromWallet?.currency || defaultCode)}) exceeds the available balance in{' '}
                          <strong>{fromWallet?.name}</strong>. The balance will become negative.
                        </span>
                      </div>
                    )}

                    {/* Amount & Date */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="transfer-amount"
                          className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
                        >
                          Transfer Amount
                        </label>
                        <div className="relative">
                          <input
                            id="transfer-amount"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            placeholder="0.00"
                            className="w-full pl-3.5 pr-12 py-2.5 text-sm font-mono tabular-nums font-semibold rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                          />
                          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono font-semibold text-slate-400 dark:text-zinc-500">
                            {fromWallet?.currency || defaultCode}
                          </div>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="transfer-date"
                          className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
                        >
                          Transfer Date
                        </label>
                        <div className="relative">
                          <input
                            id="transfer-date"
                            type="date"
                            required
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            onClick={(e) => {
                              try {
                                e.target.showPicker?.();
                              } catch {
                                // Ignore unsupported showPicker environments
                              }
                            }}
                            className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white dark:[color-scheme:dark] cursor-pointer focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                          />
                          <Calendar className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        </div>
                      </div>
                    </div>

                    {/* Optional Description */}
                    <div>
                      <label
                        htmlFor="transfer-description"
                        className="block text-xs font-semibold text-slate-600 dark:text-zinc-300 mb-1.5 uppercase tracking-wider"
                      >
                        Memo (Optional)
                      </label>
                      <input
                        id="transfer-description"
                        type="text"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="e.g. Travel fund allocation, ATM withdrawal"
                        maxLength={500}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0b0e17] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    {/* Projected Balances Summary */}
                    {numAmount > 0 && fromWallet && toWallet && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0b0e17] border border-slate-200/80 dark:border-white/[0.07] text-xs space-y-1.5">
                        <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                          <span>{fromWallet.name} after transfer</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrency(fromWallet.balance - numAmount, locale, fromWallet.currency || defaultCode)}
                          </span>
                        </div>
                        <div className="flex justify-between text-slate-600 dark:text-zinc-300">
                          <span>{toWallet.name} after transfer</span>
                          <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(toWallet.balance + numAmount, locale, toWallet.currency || defaultCode)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-500 pt-1.5 border-t border-slate-200/70 dark:border-white/[0.06]">
                          Internal transfers do not affect net balance, income, or expenses.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Form Actions */}
                  <div className="px-5 py-4 sm:px-6 bg-slate-50/60 dark:bg-[#161c2b]/60 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={isSubmitting}
                      className="h-9 px-3.5 text-xs font-semibold rounded-xl text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors flex items-center justify-center cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || !fromWalletId || !toWalletId || numAmount <= 0}
                      className="h-9 px-4 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isSubmitting ? 'Transferring...' : 'Confirm Transfer'}</span>
                    </button>
                  </div>
                </form>
              )}
            </Motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default TransferModal;

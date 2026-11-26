import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Receipt,
  CheckCircle2,
  Clock,
  Trash2,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import debtService from '../../services/debtService';
import { formatCurrency } from '../../utils/currency';
import { useCurrency } from '../../context/CurrencyContext';
import { useWallet } from '../../context/WalletContext';

export const AmortizationScheduleModal = ({
  isOpen,
  onClose,
  debt,
  onPaymentDeleted,
}) => {
  const { currency } = useCurrency();
  const { refreshAllFinancialData } = useWallet();

  const [activeTab, setActiveTab] = useState('schedule'); // 'schedule' | 'history'
  const [scheduleData, setScheduleData] = useState(null);
  const [debtDetails, setDebtDetails] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmingPaymentId, setConfirmingPaymentId] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isDeleting, onClose]);

  const loadData = useCallback(async () => {
    if (!debt) return;
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError('');
    setConfirmingPaymentId(null);
    setDeleteError('');
    try {
      const [scheduleRes, detailsRes] = await Promise.all([
        debt.isEmi ? debtService.getSchedule(debt._id) : Promise.resolve(null),
        debtService.getDebtById(debt._id),
      ]);
      if (requestId !== requestIdRef.current) return;
      setScheduleData(scheduleRes);
      setDebtDetails(detailsRes);
      const isGold =
        debt.repaymentType === 'interest_only' || debt.categoryType === 'gold_loan';
      if (!debt.isEmi || isGold) {
        setActiveTab('history');
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(err.response?.data?.message || 'Failed to load details');
    } finally {
      if (requestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [debt]);

  useEffect(() => {
    if (isOpen && debt) {
      loadData();
    }
    return () => {
      requestIdRef.current += 1;
    };
  }, [isOpen, debt, loadData]);

  if (!isOpen || !debt) return null;

  const handleConfirmDeletePayment = async (paymentId) => {
    setDeleteError('');
    setIsDeleting(true);
    try {
      await debtService.deletePayment(debt._id, paymentId);
      setConfirmingPaymentId(null);
      refreshAllFinancialData();
      if (onPaymentDeleted) onPaymentDeleted();
      await loadData();
    } catch (err) {
      setDeleteError(err.response?.data?.message || err.message || 'Failed to delete payment');
    } finally {
      setIsDeleting(false);
    }
  };

  const payments = debtDetails?.payments || [];
  const schedule = scheduleData?.schedule || [];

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
        aria-labelledby="schedule-modal-title"
        className="relative w-full max-w-3xl bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.08] rounded-2xl shadow-xl p-4 sm:p-5 z-10 my-6 max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/[0.06] shrink-0">
          <div className="min-w-0">
            <h2
              id="schedule-modal-title"
              className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2"
            >
              <Receipt className="w-4 h-4 text-blue-500 shrink-0" />
              <span className="truncate">{debt.title}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
              With <strong className="text-slate-700 dark:text-zinc-200">{debt.counterparty}</strong> • Total Payable:{' '}
              {formatCurrency(debt.totalPayable, currency)}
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

        {/* Tab Selector */}
        <div className="flex items-center gap-2 pt-3 shrink-0">
          {debt.isEmi &&
            debt.repaymentType !== 'interest_only' &&
            debt.categoryType !== 'gold_loan' && (
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className={`min-h-[36px] h-9 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  activeTab === 'schedule'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                Payment Schedule ({schedule.length} Months)
              </button>
            )}

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-[36px] h-9 px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-400 hover:bg-slate-200 dark:hover:bg-white/10'
            }`}
          >
            Payment History ({payments.length} Payments)
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto mt-3 custom-scrollbar">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-400 font-mono animate-pulse">
              Loading payment schedule & history...
            </div>
          ) : error ? (
            <div
              role="alert"
              className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : activeTab === 'schedule' ? (
            <>
              {/* ── Mobile Card List ── */}
              <div className="sm:hidden space-y-2.5">
                {schedule.map((row) => (
                  <div
                    key={row.installmentNumber}
                    className={`p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.06] text-xs space-y-2 ${
                      row.isPaid
                        ? 'bg-emerald-500/5 dark:bg-emerald-500/5'
                        : 'bg-slate-50/60 dark:bg-[#151c2a]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          #{row.installmentNumber}
                        </span>
                        <span className="font-mono text-slate-500 dark:text-zinc-400 truncate">
                          {new Date(row.dueDate).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                      {row.isPaid ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>Paid</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-zinc-400 shrink-0">
                          <Clock className="w-2.5 h-2.5" />
                          <span>Pending</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.05] font-mono tabular-nums">
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 dark:text-zinc-500 block">
                          Installment
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {formatCurrency(row.installmentAmount, currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 dark:text-zinc-500 block">
                          Remaining Bal
                        </span>
                        <span className="font-semibold text-slate-700 dark:text-zinc-200">
                          {formatCurrency(row.closingBalance, currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 dark:text-zinc-500 block">
                          Principal
                        </span>
                        <span className="text-slate-600 dark:text-zinc-400">
                          {formatCurrency(row.principalComponent, currency)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-slate-400 dark:text-zinc-500 block">
                          Interest
                        </span>
                        <span className="text-slate-500 dark:text-zinc-500">
                          {formatCurrency(row.interestComponent, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* ── Desktop Schedule Table ── */}
              <div className="hidden sm:block border border-slate-200/80 dark:border-white/[0.06] rounded-xl overflow-hidden overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-[#161c2b] text-[10px] font-mono uppercase text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.06]">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3">Installment</th>
                      <th className="py-2.5 px-3">Principal</th>
                      <th className="py-2.5 px-3">Interest</th>
                      <th className="py-2.5 px-3">Remaining Bal</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.04]">
                    {schedule.map((row) => (
                      <tr
                        key={row.installmentNumber}
                        className={`transition-colors ${
                          row.isPaid
                            ? 'bg-emerald-500/5 dark:bg-emerald-500/5 text-slate-700 dark:text-zinc-300'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono font-bold">
                          {row.installmentNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {new Date(row.dueDate).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                          {formatCurrency(row.installmentAmount, currency)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-zinc-400">
                          {formatCurrency(row.principalComponent, currency)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-zinc-500">
                          {formatCurrency(row.interestComponent, currency)}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {formatCurrency(row.closingBalance, currency)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {row.isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                              <CheckCircle2 className="w-2.5 h-2.5" />
                              <span>Paid</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-zinc-400">
                              <Clock className="w-2.5 h-2.5" />
                              <span>Pending</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : /* ── Payment History ── */
          payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400 font-mono">
              No payments recorded yet.
            </div>
          ) : (
            <div className="space-y-2">
              {deleteError && (
                <div
                  role="alert"
                  className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{deleteError}</span>
                </div>
              )}

              {payments.map((p) => (
                <div
                  key={p._id}
                  className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.06] bg-slate-50/50 dark:bg-[#151c2a]/50 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-extrabold font-mono tabular-nums text-slate-900 dark:text-white text-sm">
                      {formatCurrency(p.amount, currency)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-2 mt-0.5">
                      <span className="font-mono">
                        {new Date(p.paymentDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      {p.wallet && (
                        <span className="flex items-center gap-1 text-blue-500">
                          <Wallet className="w-3 h-3" />
                          <span>{p.wallet.name}</span>
                        </span>
                      )}
                      {p.notes && (
                        <span className="italic truncate max-w-xs">"{p.notes}"</span>
                      )}
                    </div>
                  </div>

                  {confirmingPaymentId === p._id ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400 mr-1">
                        Revert &amp; restore wallet?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmingPaymentId(null)}
                        disabled={isDeleting}
                        className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmDeletePayment(p._id)}
                        disabled={isDeleting}
                        className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isDeleting ? 'Reverting...' : 'Revert'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError('');
                        setConfirmingPaymentId(p._id);
                      }}
                      disabled={isDeleting}
                      className="w-9 h-9 rounded-lg text-rose-500/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                      title="Revert Payment & Restore Wallet Balance"
                      aria-label="Revert Payment"
                    >
                      <Trash2 className="w-4 h-4 pointer-events-none" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-xs font-mono text-slate-400 shrink-0">
          <span>
            Total Paid:{' '}
            <strong className="text-slate-700 dark:text-zinc-200">
              {formatCurrency(debt.totalPaid, currency)}
            </strong>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-300 font-semibold cursor-pointer inline-flex items-center justify-center whitespace-nowrap"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default AmortizationScheduleModal;

import React from 'react';
import {
  Calendar,
  Wallet,
  Clock,
  CheckCircle2,
  AlertCircle,
  Coins,
  History,
  PlusCircle,
  Receipt,
  Edit2,
  Trash2,
} from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import { useCurrency } from '../../context/CurrencyContext';

export const DebtCard = ({
  debt,
  onRecordPayment,
  onViewSchedule,
  onEdit,
  onDelete,
  isConfirmingDelete = false,
  isDeleting = false,
  onConfirmDelete,
  onCancelDelete,
}) => {
  const { currency } = useCurrency();

  const isBorrow = debt.type === 'borrowed';
  const isSettled = debt.status === 'settled';
  const isGoldLoan =
    debt.repaymentType === 'interest_only' || debt.categoryType === 'gold_loan';
  const isFlexible = debt.repaymentType === 'flexible';
  const isOverdue =
    !isSettled &&
    debt.dueDate &&
    new Date(debt.dueDate) < new Date() &&
    debt.remainingAmount > 0;

  // Percentage paid calculation
  const totalPayable = Math.max(0.01, debt.totalPayable || debt.principalAmount || 1);
  const totalPaid = debt.totalPaid || 0;
  const progressPercent = Math.min(100, Math.round((totalPaid / totalPayable) * 100));

  const formattedDueDate = debt.dueDate
    ? new Date(debt.dueDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : isGoldLoan || isFlexible
    ? 'Open-ended (No fixed end)'
    : 'No date';

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 transition-colors duration-200 bg-white dark:bg-[#10141e] shadow-xs flex flex-col justify-between ${
        isSettled
          ? 'border-emerald-500/20 opacity-85'
          : isOverdue
          ? 'border-rose-500/40'
          : isGoldLoan
          ? 'border-amber-500/30 hover:border-amber-500/50'
          : 'border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15'
      }`}
    >
      <div>
        {/* ── Top Header Row ── */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0 flex-1">
            {/* Direction Pill + Badges */}
            <div className="flex items-center gap-1.5 flex-wrap mb-2">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-[10px] font-bold uppercase tracking-wider border ${
                  isBorrow
                    ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                }`}
              >
                {isBorrow ? 'I Owe' : 'Owed to Me'}
              </span>

              {isGoldLoan ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                  <Coins className="w-2.5 h-2.5 shrink-0" />
                  <span>Gold Loan (Interest-Only)</span>
                </span>
              ) : debt.isEmi ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  <Clock className="w-2.5 h-2.5 shrink-0" />
                  <span>EMI {debt.tenureMonths > 0 ? `(${debt.tenureMonths}m)` : ''}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                  <History className="w-2.5 h-2.5 shrink-0" />
                  <span>Pay Anytime</span>
                </span>
              )}

              {debt.isPreexisting && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-zinc-300 border border-slate-200 dark:border-white/10">
                  <span>Ongoing (Started Earlier)</span>
                </span>
              )}

              {isSettled ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="w-2.5 h-2.5 shrink-0" />
                  <span>Settled</span>
                </span>
              ) : isOverdue ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20">
                  <AlertCircle className="w-2.5 h-2.5 shrink-0" />
                  <span>Overdue</span>
                </span>
              ) : null}
            </div>

            <h3 className="font-extrabold text-base text-slate-900 dark:text-white truncate">
              {debt.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
              With: <span className="font-semibold text-slate-700 dark:text-zinc-200">{debt.counterparty}</span>
            </p>
          </div>

          {/* Action icons (Edit / Delete) */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(debt)}
              className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center"
              title="Edit loan details"
              aria-label="Edit loan details"
            >
              <Edit2 className="w-3.5 h-3.5 pointer-events-none" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(debt)}
              className="w-9 h-9 rounded-xl text-rose-500/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer flex items-center justify-center"
              title="Delete loan"
              aria-label="Delete loan"
            >
              <Trash2 className="w-3.5 h-3.5 pointer-events-none" />
            </button>
          </div>
        </div>

        {/* ── Balances & Progress ── */}
        <div className="my-3 p-3.5 rounded-xl bg-slate-50 dark:bg-[#151c2a] border border-slate-200/80 dark:border-white/[0.05]">
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div className="min-w-0">
              <span className="text-[10px] font-mono uppercase text-slate-400 dark:text-zinc-400 block">
                {isGoldLoan ? 'Principal Owed' : 'Remaining Balance'}
              </span>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums tracking-tight text-slate-900 dark:text-white truncate">
                {formatCurrency(debt.remainingAmount, currency)}
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] font-mono uppercase text-slate-400 dark:text-zinc-400 block">
                {isGoldLoan ? 'Original Loan' : 'Total Payable'}
              </span>
              <div className="text-xs font-mono font-semibold tabular-nums text-slate-600 dark:text-zinc-300">
                {formatCurrency(isGoldLoan ? debt.principalAmount : debt.totalPayable, currency)}
              </div>
            </div>
          </div>

          {/* Progress Bar (For EMI & Flexible loans) */}
          {!isGoldLoan && (
            <div className="w-full bg-slate-200 dark:bg-white/10 rounded-full h-2 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isSettled
                    ? 'bg-emerald-500'
                    : isBorrow
                    ? 'bg-blue-600'
                    : 'bg-emerald-500'
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 mt-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400">
            <span>{isGoldLoan ? 'Monthly Interest' : `${progressPercent}% Repaid`}</span>
            <span className="truncate">
              {isGoldLoan
                ? `${formatCurrency(debt.emiAmount || 0, currency)} / month`
                : `${formatCurrency(debt.totalPaid, currency)} paid`}
            </span>
          </div>
        </div>

        {/* ── Details Grid (Installments & Due Date) ── */}
        <div className="grid grid-cols-2 gap-3 text-xs py-2.5 border-t border-slate-100 dark:border-white/[0.06]">
          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-mono block mb-0.5">
              {isGoldLoan ? 'Interest Paid' : debt.isEmi ? 'Monthly EMI' : 'Principal'}
            </span>
            <span className="font-semibold font-mono tabular-nums text-slate-700 dark:text-zinc-200 truncate block">
              {isGoldLoan
                ? formatCurrency(debt.totalPaid || 0, currency)
                : debt.isEmi
                ? formatCurrency(debt.emiAmount, currency)
                : formatCurrency(debt.principalAmount, currency)}
            </span>
          </div>

          <div className="min-w-0">
            <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-mono block mb-0.5">
              {isSettled
                ? 'Settled Date'
                : isGoldLoan
                ? 'Next Interest Due'
                : debt.isEmi
                ? 'Next EMI Date'
                : 'Target Due Date'}
            </span>
            <span
              className={`font-semibold font-mono tabular-nums flex items-center gap-1 ${
                isOverdue
                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                  : 'text-slate-700 dark:text-zinc-200'
              }`}
            >
              <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{formattedDueDate}</span>
            </span>
          </div>

          {debt.wallet && (
            <div className="col-span-2 pt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              <Wallet className="w-3 h-3 text-blue-500 shrink-0" />
              <span className="truncate">
                Linked Wallet: <strong className="text-slate-700 dark:text-zinc-200">{debt.wallet.name}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Action Buttons / Inline Delete Confirmation ── */}
      {isConfirmingDelete ? (
        <div className="mt-3 pt-3 border-t border-rose-500/20 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-rose-600 dark:text-rose-400 truncate">
            Delete loan &amp; history?
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onCancelDelete}
              disabled={isDeleting}
              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirmDelete?.(debt)}
              disabled={isDeleting}
              className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center gap-2">
          {!isSettled && (
            <button
              type="button"
              onClick={() => onRecordPayment(debt)}
              className={`flex-1 min-h-[36px] h-9 px-3 rounded-xl text-xs font-semibold text-white shadow-xs active:scale-[0.98] transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                isGoldLoan
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-blue-600 hover:bg-blue-500'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {isGoldLoan ? 'Pay Monthly Interest' : debt.isEmi ? 'Pay EMI' : 'Record Payment'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onViewSchedule(debt)}
            className={`px-3 min-h-[36px] h-9 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
              isSettled ? 'flex-1' : ''
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">Payment History</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default DebtCard;

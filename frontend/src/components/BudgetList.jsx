import React, { useState } from 'react';
import { Edit2, Trash2, Target, Calendar, AlertCircle } from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const BudgetList = ({ goals = [], onEdit, onDelete }) => {
  const { currency } = useCurrency();
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const getMonthStatus = (month, year) => {
    const now = new Date();
    const goalDate = new Date(year, month);
    const currentDate = new Date(now.getFullYear(), now.getMonth());

    if (goalDate < currentDate) {
      return { label: 'Past', badge: 'text-slate-600 dark:text-zinc-400 bg-slate-500/10 border-slate-500/20' };
    }
    if (goalDate.getTime() === currentDate.getTime()) {
      return { label: 'Current', badge: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20' };
    }
    return { label: 'Upcoming', badge: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20' };
  };

  if (goals.length === 0) {
    return (
      <div className="text-center py-8">
        <AlertCircle className="h-10 w-10 text-slate-400 mx-auto mb-2 opacity-60" />
        <p className="text-slate-700 dark:text-zinc-300 text-sm font-semibold">No budgets configured</p>
        <p className="text-slate-500 dark:text-zinc-400 text-xs mt-1">Add monthly limits to track spending</p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
      {goals.map((goal) => {
        const status = getMonthStatus(goal.month, goal.year);
        const isConfirming = confirmDeleteId === goal._id;

        return (
          <div
            key={goal._id}
            className="py-3.5 px-2 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-[#151c2a] border border-slate-200 dark:border-white/[0.07] flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <Target className="w-4 h-4" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                    {goal.category}
                  </h4>
                  <span className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${status.badge}`}>
                    {status.label}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 mt-1 text-xs text-slate-500 dark:text-zinc-400">
                  <Calendar className="w-3 h-3 text-slate-400 dark:text-zinc-500 shrink-0" />
                  <span>{MONTHS[goal.month]} {goal.year}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              <div className="text-right">
                <div className="font-mono font-extrabold tabular-nums text-sm sm:text-base text-slate-900 dark:text-white">
                  {formatCurrency(goal.amount, currency.locale, currency.code)}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-semibold">
                  Monthly Limit
                </div>
              </div>

              <div className="flex items-center gap-1 border-l border-slate-200 dark:border-white/[0.06] pl-2 sm:pl-3">
                {isConfirming ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(goal._id);
                        setConfirmDeleteId(null);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(goal)}
                      aria-label={`Edit ${goal.category} budget`}
                      title="Edit budget"
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(goal._id)}
                      aria-label={`Delete ${goal.category} budget`}
                      title="Delete budget"
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-rose-500/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default BudgetList;

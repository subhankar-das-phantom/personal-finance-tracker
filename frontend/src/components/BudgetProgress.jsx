import React, { useMemo, useState } from 'react';
import {
  Target,
  Clock,
  Edit2,
  Trash2,
  Calendar,
  Plus,
  ChevronDown,
} from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const BudgetProgress = ({ progress, goals = [], onEdit, onDelete, onAdd }) => {
  const { currency } = useCurrency();
  const [selectedPeriod, setSelectedPeriod] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const currentDay = now.getDate();
  const daysRemaining = daysInMonth - currentDay;
  const monthProgress = (currentDay / daysInMonth) * 100;

  const progressList = useMemo(
    () => progress?.budgetProgress || [],
    [progress]
  );

  // Merge all goals with live current-month progress metrics
  const unifiedItems = useMemo(() => {
    const progressById = new Map();
    const progressByKey = new Map();

    progressList.forEach((p) => {
      if (p._id) progressById.set(p._id, p);
      if (p.category !== undefined) {
        progressByKey.set(`${p.year}-${p.month}-${p.category.toLowerCase().trim()}`, p);
      }
    });

    if (goals.length > 0) {
      return goals
        .map((goal) => {
          const matched =
            progressById.get(goal._id) ||
            progressByKey.get(`${goal.year}-${goal.month}-${goal.category.toLowerCase().trim()}`);
          const isCurrentMonth = goal.month === currentMonth && goal.year === currentYear;

          return {
            _id: goal._id,
            category: goal.category,
            amount: goal.amount,
            month: goal.month,
            year: goal.year,
            goal,
            isCurrentMonth,
            hasLiveProgress: Boolean(matched),
            budgetAmount: matched?.budgetAmount ?? goal.amount,
            actualSpent: matched?.actualSpent ?? 0,
            remaining: matched?.remaining ?? goal.amount,
            percentageUsed: matched?.percentageUsed ?? 0,
            transactionCount: matched?.transactionCount ?? 0,
          };
        })
        .sort((a, b) => {
          if (a.isCurrentMonth && !b.isCurrentMonth) return -1;
          if (!a.isCurrentMonth && b.isCurrentMonth) return 1;
          if (a.year !== b.year) return b.year - a.year;
          if (a.month !== b.month) return b.month - a.month;
          return a.category.localeCompare(b.category);
        });
    }

    return progressList.map((p) => ({
      _id: p._id || `${p.year}-${p.month}-${p.category}`,
      category: p.category,
      amount: p.budgetAmount,
      month: p.month ?? currentMonth,
      year: p.year ?? currentYear,
      goal: {
        _id: p._id,
        category: p.category,
        amount: p.budgetAmount,
        month: p.month ?? currentMonth,
        year: p.year ?? currentYear,
      },
      isCurrentMonth: (p.month ?? currentMonth) === currentMonth && (p.year ?? currentYear) === currentYear,
      hasLiveProgress: true,
      budgetAmount: p.budgetAmount,
      actualSpent: p.actualSpent,
      remaining: p.remaining,
      percentageUsed: p.percentageUsed,
      transactionCount: p.transactionCount || 0,
    }));
  }, [goals, progressList, currentMonth, currentYear]);

  const periodOptions = useMemo(() => {
    const seen = new Map();
    unifiedItems.forEach((item) => {
      const key = `${item.year}-${item.month}`;
      if (!seen.has(key)) {
        seen.set(key, {
          key,
          year: item.year,
          month: item.month,
          label: `${MONTHS[item.month]} ${item.year}`,
          isCurrent: item.month === currentMonth && item.year === currentYear,
        });
      }
    });

    return Array.from(seen.values()).sort((a, b) => {
      if (a.isCurrent && !b.isCurrent) return -1;
      if (!a.isCurrent && b.isCurrent) return 1;
      if (a.year !== b.year) return b.year - a.year;
      return b.month - a.month;
    });
  }, [unifiedItems, currentMonth, currentYear]);

  const filteredItems = useMemo(() => {
    if (selectedPeriod === 'all') return unifiedItems;
    return unifiedItems.filter((item) => `${item.year}-${item.month}` === selectedPeriod);
  }, [unifiedItems, selectedPeriod]);

  const getSpendingPace = (item) => {
    const expectedSpending = (item.budgetAmount * monthProgress) / 100;
    const difference = item.actualSpent - expectedSpending;
    const percentDiff = expectedSpending > 0 ? (difference / expectedSpending) * 100 : 0;

    if (Math.abs(percentDiff) < 10) {
      return {
        message: 'On Pace',
        color: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
      };
    }
    if (difference > 0) {
      return {
        message: `${Math.abs(percentDiff).toFixed(0)}% over pace`,
        color: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
      };
    }
    return {
      message: `${Math.abs(percentDiff).toFixed(0)}% under pace`,
      color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
    };
  };

  const getCycleBadge = (month, year) => {
    const targetDate = new Date(year, month);
    const currentDate = new Date(currentYear, currentMonth);
    if (targetDate < currentDate) {
      return {
        label: 'Past',
        color: 'text-slate-600 dark:text-zinc-400 bg-slate-500/10 border-slate-500/20',
      };
    }
    if (targetDate.getTime() === currentDate.getTime()) {
      return {
        label: 'Current',
        color: 'text-blue-600 dark:text-blue-400 bg-blue-500/10 border-blue-500/20',
      };
    }
    return {
      label: 'Upcoming',
      color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
    };
  };

  const handleConfirmDelete = async (goalId) => {
    if (!onDelete) return;
    setDeletingId(goalId);
    try {
      await onDelete(goalId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const showMonthTimeline =
    selectedPeriod === 'all' || selectedPeriod === `${currentYear}-${currentMonth}`;

  return (
    <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
      {/* Unified Section Header */}
      <div className="px-4 py-4 sm:px-6 sm:py-5 border-b border-slate-100 dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
              Budgets
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
              {filteredItems.length} {filteredItems.length === 1 ? 'category' : 'categories'} tracked
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#151c2a] border border-slate-200 dark:border-white/[0.07] text-xs font-mono tabular-nums text-slate-600 dark:text-zinc-300">
            <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span>{daysRemaining}d left</span>
          </div>

          {periodOptions.length > 0 && (
            <div className="relative inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#151c2a] px-2.5 py-1.5 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
              <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 mr-1.5 shrink-0" />
              <select
                aria-label="Filter budgets by month"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-700 dark:text-zinc-200 focus:outline-none appearance-none pr-4 cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white">
                  All Months
                </option>
                {periodOptions.map((opt) => (
                  <option
                    key={opt.key}
                    value={opt.key}
                    className="bg-white dark:bg-[#10141e] text-slate-900 dark:text-white"
                  >
                    {opt.label}{opt.isCurrent ? ' (Current)' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 pointer-events-none -ml-3" />
            </div>
          )}

          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-500/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Budget</span>
            </button>
          )}
        </div>
      </div>

      {/* Month Progression Strip (flat, no nested card) */}
      {showMonthTimeline && (
        <div className="px-4 py-3.5 sm:px-6 border-b border-slate-100 dark:border-white/[0.06] bg-slate-50/60 dark:bg-white/[0.015]">
          <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
            <span className="font-medium text-slate-600 dark:text-zinc-400">
              {MONTHS[currentMonth]} {currentYear} Timeline
            </span>
            <span className="font-mono tabular-nums text-slate-600 dark:text-zinc-300">
              Day {currentDay} of {daysInMonth} ({monthProgress.toFixed(0)}%)
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-[#161c2b] rounded-full h-1.5 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-500"
              style={{ width: `${monthProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Unified Budget Rows */}
      {filteredItems.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-[#151c2a] border border-slate-200 dark:border-white/[0.07] flex items-center justify-center text-slate-400 dark:text-zinc-400 mx-auto mb-3">
            <Target className="h-6 w-6" />
          </div>
          <p className="text-slate-900 dark:text-white text-base font-bold">
            No budgets yet
          </p>
          <p className="text-slate-500 dark:text-zinc-400 text-xs sm:text-sm mt-1 max-w-sm mx-auto">
            Add a Monthly Limit for Dining, Shopping, or Bills to track spending pace and stay on target.
          </p>
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="mt-4 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Budget</span>
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
          {filteredItems.map((item) => {
            const pace = item.hasLiveProgress ? getSpendingPace(item) : null;
            const cycleBadge = getCycleBadge(item.month, item.year);
            const percentCapped = Math.min(item.percentageUsed, 100);
            const isOver = item.percentageUsed >= 100;
            const isWarning = item.percentageUsed >= 80 && !isOver;
            const isConfirming = confirmDeleteId === item._id;
            const isDeleting = deletingId === item._id;

            return (
              <div
                key={item._id}
                className="px-4 py-4 sm:px-6 sm:py-4.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
              >
                {/* Row Top: Category + Badges + Amounts + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-2.5">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        !item.hasLiveProgress
                          ? 'bg-slate-400 dark:bg-zinc-500'
                          : isOver
                          ? 'bg-rose-500'
                          : isWarning
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                      }`}
                    />
                    <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                      {item.category}
                    </span>

                    {pace ? (
                      <span
                        className={`inline-flex items-center text-[11px] font-mono font-semibold tabular-nums px-2 py-0.5 rounded border ${pace.color}`}
                      >
                        {pace.message}
                      </span>
                    ) : (
                      <span
                        className={`inline-flex items-center text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${cycleBadge.color}`}
                      >
                        {cycleBadge.label}
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      <Calendar className="w-3 h-3 shrink-0" />
                      <span>{MONTHS[item.month]} {item.year}</span>
                    </span>
                  </div>

                  {/* Right Side: Spent / Monthly Limit + Edit/Delete */}
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right font-mono tabular-nums">
                      {item.hasLiveProgress ? (
                        <>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {formatCurrency(item.actualSpent, currency.locale, currency.code)}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-zinc-400 ml-1">
                            / {formatCurrency(item.budgetAmount, currency.locale, currency.code)}
                          </span>
                        </>
                      ) : (
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[11px] font-sans uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                            Monthly Limit
                          </span>
                          <span className="font-bold text-sm text-slate-900 dark:text-white">
                            {formatCurrency(item.budgetAmount, currency.locale, currency.code)}
                          </span>
                        </div>
                      )}
                    </div>

                    {(onEdit || onDelete) && (
                      <div className="flex items-center gap-1 pl-2 border-l border-slate-200 dark:border-white/[0.07]">
                        {isConfirming ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(item._id)}
                              className="h-8 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              {isDeleting ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            {onEdit && (
                              <button
                                type="button"
                                onClick={() => onEdit(item.goal)}
                                aria-label={`Edit ${item.category} budget`}
                                title="Edit budget"
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10 transition-colors cursor-pointer"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {onDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item._id)}
                                aria-label={`Delete ${item.category} budget`}
                                title="Delete budget"
                                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-rose-500/80 dark:text-rose-400/80 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress Bar & Sub-metrics */}
                {item.hasLiveProgress ? (
                  <>
                    <div className="w-full bg-slate-200 dark:bg-[#161c2b] rounded-full h-2 overflow-hidden mb-2">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isOver
                            ? 'bg-rose-500'
                            : isWarning
                            ? 'bg-amber-500'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${percentCapped}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-zinc-400">
                      <span>
                        {item.remaining >= 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {formatCurrency(item.remaining, currency.locale, currency.code)} left
                          </span>
                        ) : (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            -{formatCurrency(Math.abs(item.remaining), currency.locale, currency.code)} over
                          </span>
                        )}
                      </span>
                      <span>
                        {item.percentageUsed.toFixed(0)}% used ({item.transactionCount} {item.transactionCount === 1 ? 'txn' : 'txns'})
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Scheduled Monthly Limit for {MONTHS[item.month]} {item.year}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default BudgetProgress;

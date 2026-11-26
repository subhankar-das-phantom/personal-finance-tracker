import React from 'react';
import {
  TrendingDown,
  TrendingUp,
  Clock,
  AlertTriangle,
  ShieldCheck,
} from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import { useCurrency } from '../../context/CurrencyContext';

export const DebtSummaryCards = ({ summary, isLoading = false }) => {
  const { currency } = useCurrency();

  if (isLoading && !summary) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 sm:h-28 rounded-2xl bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] p-3.5 sm:p-5 animate-pulse"
          />
        ))}
      </div>
    );
  }

  const borrowed = summary?.borrowed || { totalRemaining: 0, activeCount: 0, totalPaid: 0 };
  const lent = summary?.lent || { totalRemaining: 0, activeCount: 0, totalPaid: 0 };
  const monthlyEmi = summary?.monthlyEmiCommitment || 0;
  const activeEmiCount = summary?.activeEmiCount || 0;
  const totalOverdue = summary?.totalOverdue || 0;
  const overdueCount = summary?.overdueCount || 0;
  const netBalance = summary?.netBalance || 0; // lent - borrowed

  const cards = [
    {
      title: 'Total Debt Owed',
      subtitle: 'Money you owe (Liabilities)',
      amount: borrowed.totalRemaining,
      badge: `${borrowed.activeCount} active`,
      badgeVariant: 'danger',
      icon: TrendingDown,
      color: 'rose',
      meta: `Paid off: ${formatCurrency(borrowed.totalPaid, currency)}`,
    },
    {
      title: 'Money Owed to You',
      subtitle: 'Money you lent (Receivables)',
      amount: lent.totalRemaining,
      badge: `${lent.activeCount} active`,
      badgeVariant: 'success',
      icon: TrendingUp,
      color: 'emerald',
      meta: `Recovered: ${formatCurrency(lent.totalPaid, currency)}`,
    },
    {
      title: 'Monthly EMI Due',
      subtitle: 'Active monthly installments',
      amount: monthlyEmi,
      badge: `${activeEmiCount} active EMIs`,
      badgeVariant: 'info',
      icon: Clock,
      color: 'blue',
      meta: 'Due across active loans',
    },
    {
      title: overdueCount > 0 ? 'Overdue Debts' : 'Net Loan Balance',
      subtitle: overdueCount > 0 ? 'Immediate action required' : "What you're owed minus what you owe",
      amount: overdueCount > 0 ? totalOverdue : netBalance,
      badge: overdueCount > 0 ? `${overdueCount} overdue` : netBalance >= 0 ? 'Net Positive' : 'Net Negative',
      badgeVariant: overdueCount > 0 ? 'danger' : netBalance >= 0 ? 'success' : 'warning',
      icon: overdueCount > 0 ? AlertTriangle : ShieldCheck,
      color: overdueCount > 0 ? 'amber' : netBalance >= 0 ? 'emerald' : 'cyan',
      meta: overdueCount > 0 ? 'Past scheduled due date' : 'Lent minus borrowed',
    },
  ];

  const colorStyles = {
    rose: {
      bg: 'bg-rose-500/10 dark:bg-rose-500/15 text-rose-500 border-rose-500/25',
      badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
    },
    emerald: {
      bg: 'bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-500 border-emerald-500/25',
      badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
    },
    blue: {
      bg: 'bg-blue-500/10 dark:bg-blue-500/15 text-blue-500 border-blue-500/25',
      badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
    },
    amber: {
      bg: 'bg-amber-500/10 dark:bg-amber-500/15 text-amber-500 border-amber-500/25',
      badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
    },
    cyan: {
      bg: 'bg-cyan-500/10 dark:bg-cyan-500/15 text-cyan-500 border-cyan-500/25',
      badge: 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border-cyan-500/20',
    },
  };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((card) => {
        const Icon = card.icon;
        const style = colorStyles[card.color] || colorStyles.blue;

        return (
          <div
            key={card.title}
            className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-3.5 sm:p-5 shadow-xs hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-200 flex flex-col justify-between min-w-0"
          >
            <div className="min-w-0">
              {/* Top row: Label + Icon */}
              <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-2">
                <span className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 tracking-tight truncate">
                  {card.title}
                </span>
                <div
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg sm:rounded-xl border flex items-center justify-center shrink-0 ${style.bg}`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>

              {/* Main KPI Amount */}
              <div className="text-base sm:text-xl lg:text-2xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white tracking-tight truncate">
                {formatCurrency(card.amount, currency)}
              </div>
            </div>

            {/* Subtitle & Badge */}
            <div className="flex items-center justify-between gap-1.5 mt-2.5 sm:mt-3 pt-2 sm:pt-2.5 border-t border-slate-100 dark:border-white/[0.05] text-[10px] sm:text-[11px] min-w-0">
              <span className="text-slate-400 dark:text-zinc-500 truncate font-mono tabular-nums">
                {card.meta}
              </span>
              <span
                className={`px-1.5 sm:px-2 py-0.5 rounded-md font-mono text-[9px] sm:text-[10px] font-semibold border shrink-0 ${style.badge}`}
              >
                {card.badge}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default DebtSummaryCards;

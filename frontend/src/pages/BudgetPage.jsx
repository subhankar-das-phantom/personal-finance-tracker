import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useApi } from '../hooks/useApi';
import {
  Plus,
  AlertCircle,
  Coins,
  Calendar,
  PieChart,
  ArrowUp,
  RefreshCw,
  TrendingDown,
  ShieldCheck,
} from 'lucide-react';
import BudgetForm from '../components/BudgetForm';
import BudgetProgress from '../components/BudgetProgress';
import api from '../services/api';
import { AuthContext } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatCurrency } from '../utils/currency';

const MotionDiv = motion.div;

const BudgetPage = () => {
  const { token } = useContext(AuthContext);
  const { currency } = useCurrency();
  const navigate = useNavigate();

  useEffect(() => {
    if (!token) {
      navigate('/login');
    }
  }, [token, navigate]);

  const {
    data: budgetGoalsRaw,
    error: goalsError,
    isLoading: isGoalsLoading,
    mutate: mutateGoals,
    isValidating: isGoalsValidating,
  } = useApi(token ? '/budget' : null);

  const {
    data: budgetProgressRaw,
    error: progressError,
    isLoading: isProgressLoading,
    mutate: mutateProgress,
    isValidating: isProgressValidating,
  } = useApi(token ? '/budget/progress' : null, { refreshInterval: 30000 });

  const budgetGoals = budgetGoalsRaw || [];
  const budgetProgress = budgetProgressRaw || null;
  const isLoading = isGoalsLoading || isProgressLoading;
  const isRefreshing = isGoalsValidating || isProgressValidating;
  const fetchError = goalsError || progressError;

  const [showForm, setShowForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  // Lock body scroll & close on Escape when budget modal is open
  useEffect(() => {
    if (!showForm) return;

    const orig = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowForm(false);
        setEditingGoal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = orig;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showForm]);

  if (!token) {
    return null;
  }

  const refreshData = () => {
    mutateGoals();
    mutateProgress();
  };

  const handleSubmit = async (budgetData) => {
    try {
      if (editingGoal) {
        await api.put(`/budget/${editingGoal._id}`, budgetData);
        setSuccessMessage('Budget updated successfully!');
      } else {
        await api.post('/budget', budgetData);
        setSuccessMessage('Budget created successfully!');
      }

      refreshData();

      setShowForm(false);
      setEditingGoal(null);

      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      console.error('Error saving budget:', err);
      setActionError(err.response?.data?.message || 'Failed to save budget');
      setTimeout(() => setActionError(null), 5000);
      throw err;
    }
  };

  const handleEdit = (goal) => {
    setEditingGoal(goal);
    setShowForm(true);
  };

  const handleDelete = async (goalId) => {
    try {
      await api.delete(`/budget/${goalId}`);
      setSuccessMessage('Budget deleted successfully!');
      refreshData();
      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      console.error('Error deleting budget:', err);
      setActionError(err.response?.data?.message || 'Failed to delete budget');
      setTimeout(() => setActionError(null), 5000);
    }
  };

  const handleOpenAdd = () => {
    setEditingGoal(null);
    setShowForm(true);
  };

  const stats = budgetProgress?.summary || {
    totalBudget: 0,
    totalSpent: 0,
    totalRemaining: 0,
    overallPercentageUsed: 0,
    categoriesCount: 0,
  };

  const formattedRemaining =
    stats.totalRemaining < 0
      ? `-${formatCurrency(Math.abs(stats.totalRemaining), currency.locale, currency.code)}`
      : formatCurrency(stats.totalRemaining, currency.locale, currency.code);

  // Fiscal Quarter and Date formatting
  const today = new Date();
  const formattedDate = today.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const currentMonth = today.toLocaleString('default', { month: 'long', year: 'numeric' });
  const currentMonthIdx = today.getMonth();
  const currentYear = today.getFullYear();
  const fiscalQuarter =
    currentMonthIdx >= 3 && currentMonthIdx <= 5
      ? 'Q1'
      : currentMonthIdx >= 6 && currentMonthIdx <= 8
      ? 'Q2'
      : currentMonthIdx >= 9 && currentMonthIdx <= 11
      ? 'Q3'
      : 'Q4';
  const fyYear =
    currentMonthIdx >= 3
      ? `${currentYear}-${(currentYear + 1).toString().slice(-2)}`
      : `${currentYear - 1}-${currentYear.toString().slice(-2)}`;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#080b11] pt-16 md:pt-6 pb-20 px-4 sm:px-6 lg:px-8 font-sans antialiased text-slate-900 dark:text-slate-100">
      <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8">
        {/* Top Header */}
        <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] rounded-2xl p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Budgets
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium tabular-nums text-slate-600 dark:text-zinc-300">
                  <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                  <span>{formattedDate} • {fiscalQuarter} FY{fyYear}</span>
                </span>
                <span className="text-slate-300 dark:text-zinc-700 hidden sm:inline">•</span>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                  Monthly Limits and spending pace for {currentMonth}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={refreshData}
                disabled={isRefreshing}
                className="min-h-[36px] min-w-[36px] h-9 w-9 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#151c2a] hover:bg-slate-200 dark:hover:bg-[#1c2538] text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title="Refresh budgets"
                aria-label="Refresh budgets"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-500' : ''}`} />
              </button>

              <button
                type="button"
                onClick={handleOpenAdd}
                className="flex-1 sm:flex-initial min-h-[36px] h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm transition-colors duration-150 active:scale-[0.98] cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                <span>Add Budget</span>
              </button>
            </div>
          </div>
        </div>

        {/* Success / Error Alerts */}
        <AnimatePresence>
          {successMessage && (
            <MotionDiv
              role="status"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400 text-xs sm:text-sm font-medium"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{successMessage}</span>
            </MotionDiv>
          )}

          {actionError && (
            <MotionDiv
              role="alert"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-center gap-2.5 text-rose-700 dark:text-rose-400 text-xs sm:text-sm font-medium"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{actionError}</span>
            </MotionDiv>
          )}
        </AnimatePresence>

        {isLoading ? (
          <div className="space-y-6 sm:space-y-8 animate-pulse" aria-busy="true" aria-label="Loading budgets">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {[...Array(4)].map((_, i) => (
                <div
                  key={i}
                  className="h-28 sm:h-32 bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] p-4 flex flex-col justify-between"
                >
                  <div className="h-3 w-24 rounded bg-slate-200 dark:bg-white/10" />
                  <div className="h-6 w-28 rounded bg-slate-200 dark:bg-white/10" />
                  <div className="h-2.5 w-20 rounded bg-slate-100 dark:bg-white/[0.06]" />
                </div>
              ))}
            </div>
            <div className="bg-white dark:bg-[#10141e] rounded-2xl border border-slate-200/80 dark:border-white/[0.07] overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between">
                <div className="h-5 w-32 rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-8 w-28 rounded-lg bg-slate-100 dark:bg-white/[0.06]" />
              </div>
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="px-6 py-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="h-4 w-36 rounded bg-slate-200 dark:bg-white/10" />
                      <div className="h-4 w-24 rounded bg-slate-200 dark:bg-white/10" />
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-white/[0.06]" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : fetchError && !budgetProgress && budgetGoals.length === 0 ? (
          <div
            role="alert"
            className="bg-white dark:bg-[#10141e] border border-rose-500/30 rounded-2xl p-8 text-center"
          >
            <div className="w-12 h-12 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-600 dark:text-rose-400 mx-auto mb-3">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Unable to load budgets
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-md mx-auto">
              {fetchError.response?.data?.message || fetchError.message || 'Something went wrong while fetching your budgets.'}
            </p>
            <button
              type="button"
              onClick={refreshData}
              className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6 sm:space-y-8">
            {/* 4-Card Metric Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* Card 1: Total Budget */}
              <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-200 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2 sm:mb-3">
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
                      Total Allocated
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="font-mono font-bold tabular-nums text-base sm:text-xl lg:text-2xl tracking-tight text-slate-900 dark:text-white truncate">
                    {formatCurrency(stats.totalBudget, currency.locale, currency.code)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-slate-100 dark:border-white/[0.04]">
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    Total Monthly Limit
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md border font-mono bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 shrink-0">
                    Limit
                  </span>
                </div>
              </div>

              {/* Card 2: Total Spent */}
              <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-200 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2 sm:mb-3">
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
                      Actual Outflow
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                      <TrendingDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="font-mono font-bold tabular-nums text-base sm:text-xl lg:text-2xl tracking-tight text-slate-900 dark:text-white truncate">
                    {formatCurrency(stats.totalSpent, currency.locale, currency.code)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-slate-100 dark:border-white/[0.04]">
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                    {stats.overallPercentageUsed.toFixed(1)}% consumed
                  </span>
                  <span
                    className={`text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md border font-mono shrink-0 ${
                      stats.totalSpent > stats.totalBudget
                        ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                        : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                    }`}
                  >
                    {stats.totalSpent > stats.totalBudget ? 'Exceeded' : 'On Track'}
                  </span>
                </div>
              </div>

              {/* Card 3: Remaining */}
              <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-200 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2 sm:mb-3">
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
                      Remaining Budget
                    </span>
                    <div
                      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center shrink-0 ${
                        stats.totalRemaining < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div
                    className={`font-mono font-bold tabular-nums text-base sm:text-xl lg:text-2xl tracking-tight truncate ${
                      stats.totalRemaining < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {formattedRemaining}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-slate-100 dark:border-white/[0.04]">
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    {stats.totalRemaining >= 0 ? 'Available surplus' : 'Exceeded budget'}
                  </span>
                  <span
                    className={`text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md border font-mono shrink-0 ${
                      stats.totalRemaining >= 0
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                    }`}
                  >
                    {stats.totalRemaining >= 0 ? 'Surplus' : 'Deficit'}
                  </span>
                </div>
              </div>

              {/* Card 4: Categories */}
              <div className="bg-white dark:bg-[#10141e] border border-slate-200/80 dark:border-white/[0.07] hover:border-slate-300 dark:hover:border-white/15 transition-colors duration-200 rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-1.5 mb-2 sm:mb-3">
                    <span className="text-[10px] sm:text-xs font-semibold text-slate-500 dark:text-zinc-400 uppercase tracking-wider truncate">
                      Monitored Categories
                    </span>
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-slate-100 dark:bg-[#161c2b] border border-slate-200 dark:border-white/5 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <PieChart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </div>
                  </div>
                  <div className="font-mono font-bold tabular-nums text-base sm:text-xl lg:text-2xl tracking-tight text-slate-900 dark:text-white truncate">
                    {stats.categoriesCount}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1.5 mt-2.5 pt-2.5 sm:mt-3 sm:pt-3 border-t border-slate-100 dark:border-white/[0.04]">
                  <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                    Active monthly budgets
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-semibold px-1.5 py-0.5 rounded-md border font-mono tabular-nums bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20 shrink-0">
                    {stats.categoriesCount} Set
                  </span>
                </div>
              </div>
            </div>

            {/* Unified Budget View */}
            <BudgetProgress
              progress={budgetProgress}
              goals={budgetGoals}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onAdd={handleOpenAdd}
            />
          </div>
        )}
      </div>

      {/* Modal Dialog for Budget Form */}
      <AnimatePresence>
        {showForm && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="budget-modal-title"
            className="fixed inset-0 z-50 overflow-y-auto"
          >
            {/* Backdrop */}
            <MotionDiv
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="fixed inset-0 bg-black/70"
              onClick={() => {
                setShowForm(false);
                setEditingGoal(null);
              }}
            />
            {/* Centering Wrapper */}
            <div className="min-h-full flex items-center justify-center p-4 sm:p-6 relative pointer-events-none">
              <MotionDiv
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="w-full max-w-md pointer-events-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <BudgetForm
                  onClose={() => {
                    setShowForm(false);
                    setEditingGoal(null);
                  }}
                  onSubmit={handleSubmit}
                  goal={editingGoal}
                />
              </MotionDiv>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default BudgetPage;
